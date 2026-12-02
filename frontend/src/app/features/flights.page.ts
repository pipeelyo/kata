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

@Component({
  imports: [FormsModule, RouterLink, DatePipe, ConnectionBadge],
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

    <div aria-live="polite">
      @if (loading()) {
        <span class="sr-only">Cargando vuelos</span>
        <div class="skeleton"></div>
        <div class="skeleton"></div>
      } @else {
        @for (f of flights(); track f.id) {
          <article class="card flight {{ f.status }}">
            <div>
              <strong>Vuelo {{ f.code }}</strong>
              <span class="badge {{ f.status }}">
                <span aria-hidden="true">{{ status[f.status].icon }}</span>
                {{ status[f.status].label }}
              </span>
              <div class="times num">
                <div>
                  <b>{{ f.departsAt | date: 'HH:mm' }}</b>{{ f.origin }} · {{ cities[f.origin] }}
                </div>
                <div class="leg">{{ duration(f.departsAt, f.arrivesAt) }}</div>
                <div>
                  <b>{{ f.arrivesAt | date: 'HH:mm' }}</b>{{ f.destination }} ·
                  {{ cities[f.destination] }}
                </div>
              </div>
            </div>
            <div class="actions">
              @if (f.status === 'CANCELLED' || f.status === 'SOLD_OUT') {
                <button class="btn" disabled>No disponible</button>
              } @else {
                <div class="price num">
                  <small>Tarifa desde</small>{{ money(f.price, f.currency) }}
                  @if (available()[f.id]; as n) {
                    <small>{{ n === 1 ? 'Queda 1 silla' : 'Quedan ' + n + ' sillas' }}</small>
                  } @else if (available()[f.id] === 0) {
                    <small>No quedan sillas libres</small>
                  }
                </div>
                <a class="btn" [routerLink]="['/flights', f.id]" [state]="{ flight: f }">
                  Elegir vuelo
                </a>
              }
              <a
                class="btn alt"
                [routerLink]="['/flights', f.id, 'occupancy']"
                [state]="{ flight: f }"
              >
                Ocupación
              </a>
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
