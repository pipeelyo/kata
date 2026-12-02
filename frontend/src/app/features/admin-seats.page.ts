import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlightSummary, Seat } from '@repo/contracts';
import { firstValueFrom, Observable, Subscription } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { ConnectionState, RealtimeService } from '../core/realtime.service';
import { applySeatEvent } from '../state/apply-event';
import { ConnectionBadge } from '../ui/connection-badge';
import { seatRows } from '../ui/format';

const SEAT = {
  AVAILABLE: { icon: '', label: 'libre', action: 'Marcar esperando pago' },
  HELD: { icon: '◷', label: 'esperando pago', action: 'Liberar' },
  BOOKED: { icon: '🔒', label: 'vendida', action: 'Una venta no se puede anular' },
};

/** Solo ADMIN: marca una silla libre como esperando pago o la libera. */
@Component({
  imports: [DatePipe, RouterLink, ConnectionBadge],
  template: `
    <div class="head">
      <a class="btn link" routerLink="/admin">← Volver a administrar</a>
      @if (flight; as f) {
        <strong>{{ f.code }} · {{ f.origin }} → {{ f.destination }}</strong>
      }
      <app-connection-badge [state]="connection()" />
    </div>
    @if (error()) {
      <div class="notice error" role="alert">{{ error() }}</div>
    }
    <p class="sr-only" role="status" aria-live="polite">{{ message() }}</p>

    <div class="columns">
      <section class="card">
        <h1>Sillas del vuelo</h1>
        <p>Pulsa una silla libre para dejarla esperando pago, o una que espera para liberarla.</p>
        <p class="muted num">
          {{ count('AVAILABLE') }} libres · {{ held().length }} esperando pago ·
          {{ count('BOOKED') }} vendidas
        </p>
        <ul class="legend">
          <li><span class="seat" aria-hidden="true"></span> Libre</li>
          <li><span class="seat HELD" aria-hidden="true">◷</span> Esperando pago</li>
          <li><span class="seat BOOKED" aria-hidden="true">🔒</span> Vendida</li>
        </ul>
        <div class="cabin">
          @for (row of rows(); track row.number) {
            <div class="cabin-row">
              @for (s of row.seats; track s.id; let i = $index) {
                @if (i === 3) {
                  <span class="muted" aria-hidden="true">{{ row.number }}</span>
                }
                <button
                  type="button"
                  class="seat {{ s.status }}"
                  [attr.aria-label]="'Asiento ' + s.label + ', ' + info[s.status].label"
                  [title]="info[s.status].action"
                  [disabled]="busy() || s.status === 'BOOKED'"
                  (click)="toggle(s)"
                >
                  <span aria-hidden="true">{{ info[s.status].icon }} {{ s.label }}</span>
                </button>
              }
            </div>
          }
        </div>
      </section>

      <aside class="card" aria-label="Sillas esperando pago">
        <h2>Esperando pago</h2>
        @for (s of held(); track s.id) {
          <div class="notice warn">
            <span>
              <strong>{{ s.label }}</strong> · vence a las {{ s.heldUntil | date: 'HH:mm:ss' }}
            </span>
            <button class="btn alt" type="button" [disabled]="busy()" (click)="release(s)">
              Liberar {{ s.label }}
            </button>
          </div>
        } @empty {
          <p class="muted">Ninguna silla está esperando pago.</p>
        }
        <p class="muted">Una venta confirmada es permanente: no se puede anular.</p>
      </aside>
    </div>
  `,
})
export class AdminSeatsPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  private readonly http = inject(HttpClient);
  private readonly realtime = inject(RealtimeService);
  private sub?: Subscription;
  protected readonly flight = (history.state as { flight?: FlightSummary }).flight;
  protected readonly info = SEAT;
  protected readonly seats = signal<Seat[]>([]);
  protected readonly rows = computed(() => seatRows(this.seats()));
  protected readonly held = computed(() => this.seats().filter((s) => s.status === 'HELD'));
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');
  protected readonly connection = signal<ConnectionState>('reconnecting');

  ngOnInit(): void {
    void this.load();
    this.sub = this.realtime.connect(this.id(), {
      event: (e) => this.seats.update((s) => applySeatEvent(s, e)),
      resync: () => void this.load(),
      state: (s) => this.connection.set(s),
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  protected count(status: Seat['status']): number {
    return this.seats().filter((s) => s.status === status).length;
  }

  protected toggle(seat: Seat): Promise<void> {
    return seat.status === 'HELD' ? this.release(seat) : this.hold(seat);
  }

  protected release(seat: Seat): Promise<void> {
    const url = apiUrl(`/seats/${seat.id}/admin-hold`);
    return this.change(this.http.delete(url), `Asiento ${seat.label} liberado.`);
  }

  private hold(seat: Seat): Promise<void> {
    const url = apiUrl(`/seats/${seat.id}/admin-hold`);
    return this.change(this.http.post(url, {}), `Asiento ${seat.label} esperando pago.`);
  }

  private async change(request: Observable<unknown>, done: string): Promise<void> {
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(request);
      this.message.set(done);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
    await this.load();
    this.busy.set(false);
  }

  private async load(): Promise<void> {
    try {
      this.seats.set(
        await firstValueFrom(this.http.get<Seat[]>(apiUrl(`/flights/${this.id()}/seats`))),
      );
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
