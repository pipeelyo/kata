import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlightSummary, Seat } from '@repo/contracts';
import { firstValueFrom, Subscription } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { ConnectionState, RealtimeService } from '../core/realtime.service';
import { applySeatEvent } from '../state/apply-event';
import { ConnectionBadge } from '../ui/connection-badge';
import { seatRows } from '../ui/format';

const SEAT = {
  AVAILABLE: { icon: '', label: 'libre' },
  HELD: { icon: '◷', label: 'esperando pago' },
  BOOKED: { icon: '🔒', label: 'vendida' },
};

type Action = 'hold' | 'release' | 'sell' | 'unsell';
const ACTIONS: Record<Action, { path: string; remove: boolean; label: string; done: string }> = {
  hold: {
    path: 'admin-hold',
    remove: false,
    label: 'Marcar esperando pago',
    done: 'esperando pago',
  },
  release: { path: 'admin-hold', remove: true, label: 'Liberar', done: 'liberado' },
  sell: { path: 'admin-sale', remove: false, label: 'Marcar vendida', done: 'vendido' },
  unsell: { path: 'admin-sale', remove: true, label: 'Desbloquear', done: 'desbloqueado' },
};
const AVAILABLE_ACTIONS: Record<Seat['status'], Action[]> = {
  AVAILABLE: ['hold', 'sell'],
  HELD: ['release', 'sell'],
  BOOKED: ['unsell'],
};

/** Solo ADMIN: cambia el estado de cada silla desde el mapa. */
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
        <p>Pulsa una silla y elige qué hacer con ella.</p>
        <p class="muted num">
          {{ count('AVAILABLE') }} libres · {{ held().length }} esperando pago ·
          {{ count('BOOKED') }} vendidas
        </p>
        <ul class="legend">
          <li><span class="seat" aria-hidden="true"></span> Libre</li>
          <li><span class="seat HELD" aria-hidden="true">◷</span> Esperando pago</li>
          <li><span class="seat BOOKED" aria-hidden="true">🔒</span> Vendida</li>
        </ul>
        @if (selected(); as s) {
          <div class="notice" role="group" [attr.aria-label]="'Acciones del asiento ' + s.label">
            <span>
              <strong>{{ s.label }}</strong> · {{ info[s.status].label }}
            </span>
            @for (a of options[s.status]; track a) {
              <button class="btn alt" type="button" [disabled]="busy()" (click)="run(a, s)">
                {{ actions[a].label }}
              </button>
            }
          </div>
        }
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
                  [attr.aria-pressed]="s.id === selectedId()"
                  (click)="selectedId.set(s.id)"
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
            <button class="btn alt" type="button" [disabled]="busy()" (click)="run('release', s)">
              Liberar {{ s.label }}
            </button>
          </div>
        } @empty {
          <p class="muted">Ninguna silla está esperando pago.</p>
        }
        <p class="muted">
          La compra de un pasajero es permanente. Solo se desbloquea lo que marcó administración.
        </p>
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
  protected readonly actions = ACTIONS;
  protected readonly options = AVAILABLE_ACTIONS;
  protected readonly selectedId = signal('');
  protected readonly seats = signal<Seat[]>([]);
  protected readonly rows = computed(() => seatRows(this.seats()));
  protected readonly selected = computed(() =>
    this.seats().find((s) => s.id === this.selectedId()),
  );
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

  protected async run(action: Action, seat: Seat): Promise<void> {
    const { path, remove, done } = ACTIONS[action];
    const url = apiUrl(`/seats/${seat.id}/${path}`);
    this.busy.set(true);
    this.error.set('');
    try {
      await firstValueFrom(remove ? this.http.delete(url) : this.http.post(url, {}));
      this.message.set(`Asiento ${seat.label} ${done}.`);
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
