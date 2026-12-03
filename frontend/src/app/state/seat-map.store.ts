import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { BookingRequest, Hold, Purchase, Seat } from '@repo/contracts';
import { firstValueFrom, Subscription } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { ConnectionState, RealtimeService } from '../core/realtime.service';
import { applySeatEvent } from './apply-event';
import { Attempt, nextAttempt } from './idempotency';

/** El mismo tope que hace cumplir la API. */
export const MAX_SEATS = 6;

/** Facade: el componente pide datos y acciones a un solo punto (REST + eventos). */
@Injectable()
export class SeatMapStore implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly realtime = inject(RealtimeService);
  private sub?: Subscription;
  private flightId = '';
  /** Clave de idempotencia: se reutiliza al reintentar el MISMO pedido. */
  private attempt: Attempt = { body: '', key: '' };

  readonly seats = signal<Seat[]>([]);
  readonly connection = signal<ConnectionState>('reconnecting');
  readonly message = signal('');
  readonly purchase = signal<Purchase | null>(null);
  readonly busy = signal(false);
  /** La confirmación falló y perdí algún asiento (vencido o tomado). */
  readonly conflict = signal(false);
  readonly mine = computed(() => this.seats().filter((s) => s.heldByMe));

  open(flightId: string): void {
    this.flightId = flightId;
    void this.load();
    this.sub = this.realtime.connect(flightId, {
      event: (e) => {
        const before = this.mine();
        this.seats.update((s) => applySeatEvent(s, e));
        const lost = before.find((b) => !this.mine().some((s) => s.id === b.id));
        if (lost && !this.busy() && !this.purchase()) {
          this.message.set(`Tu bloqueo del asiento ${lost.label} venció o fue liberado.`);
        } else if (e.type !== 'FlightStatusChanged') {
          const label = this.seats().find((s) => s.id === e.seatId)?.label;
          if (e.type === 'SeatHeld') this.message.set(`Asiento ${label} bloqueado temporalmente.`);
          if (e.type === 'SeatReleased') this.message.set(`Asiento ${label} disponible.`);
          if (e.type === 'SeatBooked') this.message.set(`Asiento ${label} reservado.`);
        } else this.message.set(`El vuelo cambió de estado: ${e.status}`);
      },
      resync: () => void this.load(),
      state: (s) => this.connection.set(s),
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  async load(): Promise<void> {
    try {
      this.seats.set(
        await firstValueFrom(this.http.get<Seat[]>(apiUrl(`/flights/${this.flightId}/seats`))),
      );
    } catch (e) {
      this.message.set(errorMessage(e));
    }
  }

  /** Pulsar un asiento libre lo suma; pulsar uno propio lo libera. */
  async select(seat: Seat): Promise<void> {
    if (this.busy()) return;
    if (seat.heldByMe) return this.release(seat.id);
    if (seat.status !== 'AVAILABLE') return;
    if (this.mine().length >= MAX_SEATS) {
      this.message.set(`Puedes elegir hasta ${MAX_SEATS} asientos.`);
      return;
    }
    this.conflict.set(false);
    await this.run(async () => {
      const hold = await firstValueFrom(this.http.post<Hold>(apiUrl(`/seats/${seat.id}/hold`), {}));
      this.purchase.set(null);
      this.patch(seat.id, { status: 'HELD', heldByMe: true, heldUntil: hold.heldUntil });
      this.message.set(`Asiento ${seat.label} bloqueado para ti por 5 minutos.`);
    });
  }

  async release(seatId: string): Promise<void> {
    await this.run(async () => {
      await firstValueFrom(this.http.delete(apiUrl(`/seats/${seatId}/hold`)));
      // Se refleja ya: así su evento no se anuncia como un bloqueo perdido.
      this.patch(seatId, { status: 'AVAILABLE', heldByMe: false, heldUntil: null });
      await this.load();
    });
  }

  async confirm(request: BookingRequest): Promise<void> {
    this.attempt = nextAttempt(this.attempt, JSON.stringify(request), () => crypto.randomUUID());
    this.conflict.set(false);
    await this.run(async () => {
      this.purchase.set(
        await firstValueFrom(
          this.http.post<Purchase>(apiUrl('/bookings'), request, {
            headers: { 'Idempotency-Key': this.attempt.key },
          }),
        ),
      );
      this.message.set('Reserva confirmada.');
      await this.load();
    });
    if (!this.purchase() && this.mine().length < request.passengers.length) this.conflict.set(true);
  }

  private patch(seatId: string, change: Partial<Seat>): void {
    this.seats.update((list) => list.map((s) => (s.id === seatId ? { ...s, ...change } : s)));
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await work();
    } catch (e) {
      this.message.set(errorMessage(e));
      await this.load();
    } finally {
      this.busy.set(false);
    }
  }
}
