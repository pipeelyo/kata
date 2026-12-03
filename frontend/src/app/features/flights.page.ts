import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FlightSummary, Occupancy } from '@repo/contracts';
import { firstValueFrom } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { ConnectionState, RealtimeService } from '../core/realtime.service';
import { applyFlightEvent } from '../state/apply-event';
import { ConnectionBadge } from '../ui/connection-badge';
import { CITY, duration, money, STATUS } from '../ui/format';
import { Icon } from '../ui/icon';

@Component({
  imports: [FormsModule, RouterLink, DatePipe, ConnectionBadge, Icon],
  host: { class: 'flights-page' },
  template: `
    <section class="card">
      <div class="head">
        <div>
          <h1>Encuentra tu próximo vuelo</h1>
          <p class="muted">Horarios, tarifas y estados se actualizan sin recargar la página.</p>
        </div>
        <app-connection-badge [state]="connection()" />
      </div>
      <form class="search" (ngSubmit)="search()">
        <label class="field">
          Origen
          <select name="origin" required [(ngModel)]="origin">
            @for (code of airports; track code) {
              <option [value]="code">{{ cities[code] }} ({{ code }})</option>
            }
          </select>
        </label>
        <label class="field">
          Destino
          <select name="destination" required [(ngModel)]="destination">
            @for (code of airports; track code) {
              <option [value]="code">{{ cities[code] }} ({{ code }})</option>
            }
          </select>
        </label>
        <label class="field">
          Fecha (UTC) <input name="date" type="date" required [(ngModel)]="date" />
        </label>
        <button class="btn" type="submit">Buscar vuelos</button>
      </form>
    </section>

    @if (error()) {
      <div class="notice error" role="alert">
        <span>{{ error() }}</span>
        <button class="btn alt" type="button" (click)="search()">Reintentar</button>
      </div>
    }

    <div
      class="trips"
      role="region"
      aria-label="Vuelos disponibles"
      tabindex="0"
      aria-live="polite"
    >
      @if (loading()) {
        <span class="sr-only">Cargando vuelos</span>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
      } @else {
        @for (f of flights(); track f.id) {
          @let closed = f.status === 'CANCELLED' || f.status === 'SOLD_OUT';
          @let open = expanded() === f.id;
          <article class="trip {{ f.status }}" [class.open]="open">
            <button
              type="button"
              class="trip-main"
              [attr.aria-expanded]="open"
              [attr.aria-controls]="'acciones-' + f.id"
              (click)="expanded.set(open ? '' : f.id)"
            >
              <span class="route num">
                <span
                  ><b>{{ f.departsAt | date: 'HH:mm' }}</b
                  >{{ f.origin }} · {{ cities[f.origin] }}</span
                >
                <span class="path">
                  <span
                    ><span class="direct">Directo</span> |
                    {{ duration(f.departsAt, f.arrivesAt) }}</span
                  >
                  <span class="line"><app-icon name="plane" /></span>
                  <span>
                    Vuelo {{ f.code }}
                    <span class="badge {{ f.status }}">
                      <span aria-hidden="true">{{ status[f.status].icon }}</span>
                      {{ status[f.status].label }}
                    </span>
                  </span>
                </span>
                <span
                  ><b>{{ f.arrivesAt | date: 'HH:mm' }}</b
                  >{{ f.destination }} · {{ cities[f.destination] }}</span
                >
              </span>
              <span class="fare num">
                @if (closed) {
                  <b>{{ status[f.status].label }}</b>
                } @else {
                  @if (available()[f.id]; as n) {
                    <span class="seats-left">
                      {{ n === 1 ? 'Queda 1 silla' : 'Quedan ' + n + ' sillas' }}
                    </span>
                  } @else if (available()[f.id] === 0) {
                    <span class="seats-left">No quedan sillas libres</span>
                  }
                  <span>Desde</span>
                  <b>{{ money(f.price, f.currency) }}</b>
                }
              </span>
            </button>
            <div class="trip-actions" [id]="'acciones-' + f.id" [attr.inert]="open ? null : ''">
              <div>
                @if (closed) {
                  <button class="btn" type="button" disabled>No disponible</button>
                } @else {
                  <a class="btn" [routerLink]="['/flights', f.id]" [state]="{ flight: f }">
                    <app-icon name="seat" /> Elegir vuelo
                  </a>
                }
                <a
                  class="btn alt"
                  [routerLink]="['/flights', f.id, 'occupancy']"
                  [state]="{ flight: f }"
                >
                  <app-icon name="chart" /> Ocupación
                </a>
              </div>
            </div>
          </article>
        } @empty {
          <p class="card muted">
            {{ searched() ? 'No hay vuelos para esa búsqueda.' : 'Elige origen, destino y fecha.' }}
          </p>
        }
      }
    </div>
  `,
})
export class FlightsPage implements OnDestroy {
  private readonly http = inject(HttpClient);
  protected readonly status = STATUS;
  protected readonly cities = CITY;
  protected readonly airports = Object.keys(CITY);
  protected readonly money = money;
  protected readonly duration = duration;
  protected origin = 'BOG';
  protected destination = 'MDE';
  protected date = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  protected readonly flights = signal<FlightSummary[]>([]);
  protected readonly available = signal<Record<string, number>>({});
  /** Tarjeta con las acciones desplegadas. */
  protected readonly expanded = signal('');
  protected readonly searched = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly connection = signal<ConnectionState>('reconnecting');

  private readonly sub = inject(RealtimeService).connect(null, {
    event: (e) => {
      this.flights.update((f) => applyFlightEvent(f, e));
      // Se vuelve a pedir el conteo (como el dashboard): un evento repetido no lo desvía.
      if (e.type !== 'FlightStatusChanged' && this.flights().some((f) => f.id === e.flightId)) {
        void this.count(e.flightId);
      }
    },
    resync: () => {
      if (this.searched()) void this.fetch();
    },
    state: (s) => this.connection.set(s),
  });

  // Al entrar ya se ven los vuelos de la búsqueda por defecto (BOG → MDE, mañana).
  constructor() {
    void this.search();
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  async search(): Promise<void> {
    this.loading.set(true);
    await this.fetch();
    this.loading.set(false);
  }

  /** Sin esqueletos: es el refresco de fondo. */
  private async fetch(): Promise<void> {
    const params = new HttpParams({
      fromObject: { origin: this.origin, destination: this.destination, date: this.date },
    });
    try {
      this.flights.set(
        await firstValueFrom(this.http.get<FlightSummary[]>(apiUrl('/flights'), { params })),
      );
      this.searched.set(true);
      this.error.set('');
      for (const f of this.flights()) void this.count(f.id);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  /** Dato complementario: si falla, la tarjeta se muestra sin él. */
  private async count(id: string): Promise<void> {
    try {
      const url = apiUrl(`/flights/${id}/occupancy`);
      const { available } = await firstValueFrom(this.http.get<Occupancy>(url));
      this.available.update((all) => ({ ...all, [id]: available }));
    } catch {
      this.available.update(({ [id]: _, ...rest }) => rest);
    }
  }
}
