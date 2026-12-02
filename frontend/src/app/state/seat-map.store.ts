import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { Booking, BookingRequest, Hold, Seat } from '@repo/contracts';
import { firstValueFrom, Subscription } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { ConnectionState, RealtimeService } from '../core/realtime.service';
import { applySeatEvent } from './apply-event';

/** Facade: el componente pide datos y acciones a un solo punto (REST + eventos). */
@Injectable()
export class SeatMapStore implements OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly realtime = inject(RealtimeService);
  private sub?: Subscription;
  private flightId = '';
  /** Clave de idempotencia: se reutiliza al reintentar el MISMO pedido. */
  private attempt = { body: '', key: '' };

  readonly seats = signal<Seat[]>([]);
  readonly connection = signal<ConnectionState>('reconnecting');
  readonly message = signal('');
  readonly booking = signal<Booking | null>(null);
  readonly busy = signal(false);
  readonly mine = computed(() => this.seats().find((s) => s.heldByMe) ?? null);

  open(flightId: string): void {
    this.flightId = flightId;
    void this.load();
    this.sub = this.realtime.connect(flightId, {
      event: (e) => {
        const before = this.mine();
        this.seats.update((s) => applySeatEvent(s, e));
        if (before && !this.mine() && !this.busy() && !this.booking()) {
          this.message.set(`Tu bloqueo del asiento ${before.label} venció.`);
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

  async select(seat: Seat): Promise<void> {
    if (this.busy() || seat.status !== 'AVAILABLE') return;
    await this.run(async () => {
      const previous = this.mine();
      const hold = await firstValueFrom(this.http.post<Hold>(apiUrl(`/seats/${seat.id}/hold`), {}));
      this.booking.set(null);
      this.seats.update((list) =>
        list.map((s) =>
          s.id === seat.id
            ? { ...s, status: 'HELD', heldByMe: true, heldUntil: hold.heldUntil }
            : s,
        ),
      );
      this.message.set(`Asiento ${seat.label} bloqueado para ti por 5 minutos.`);
      // Un solo bloqueo por persona en esta pantalla: se libera el anterior.
      if (previous) await this.release(previous.id);
    });
  }

  async release(seatId: string): Promise<void> {
    await firstValueFrom(this.http.delete(apiUrl(`/seats/${seatId}/hold`))).catch(() => undefined);
    await this.load();
  }

  async confirm(request: BookingRequest): Promise<void> {
    const body = JSON.stringify(request);
    if (this.attempt.body !== body) this.attempt = { body, key: crypto.randomUUID() };
    await this.run(async () => {
      this.booking.set(
        await firstValueFrom(
          this.http.post<Booking>(apiUrl('/bookings'), request, {
            headers: { 'Idempotency-Key': this.attempt.key },
          }),
        ),
      );
      this.message.set('Reserva confirmada.');
      await this.load();
    });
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
