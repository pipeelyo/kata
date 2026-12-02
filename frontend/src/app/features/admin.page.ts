import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FlightStatus, FlightSummary } from '@repo/contracts';
import { firstValueFrom } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { RealtimeService } from '../core/realtime.service';
import { applyFlightEvent } from '../state/apply-event';
import { CITY, STATUS } from '../ui/format';

/** Solo ADMIN: cambia el estado de un vuelo; los demás lo ven en vivo. */
@Component({
  imports: [FormsModule, DatePipe, RouterLink],
  template: `
    <section class="card">
      <h1>Administrar vuelos</h1>
      <p class="muted">El cambio de estado se ve al instante en las pantallas de los pasajeros.</p>
      <form class="search" (ngSubmit)="search()">
        <label class="field">
          Origen
          <select name="origin" [(ngModel)]="origin">
            @for (code of airports; track code) {
              <option [value]="code">{{ cities[code] }} ({{ code }})</option>
            }
          </select>
        </label>
        <label class="field">
          Destino
          <select name="destination" [(ngModel)]="destination">
            @for (code of airports; track code) {
              <option [value]="code">{{ cities[code] }} ({{ code }})</option>
            }
          </select>
        </label>
        <label class="field">
          Fecha (UTC) <input name="date" type="date" required [(ngModel)]="date" />
        </label>
        <button class="btn" type="submit">Buscar</button>
      </form>
    </section>

    @if (error()) {
      <div class="notice error" role="alert">{{ error() }}</div>
    }
    <p class="sr-only" role="status" aria-live="polite">{{ message() }}</p>

    @for (f of flights(); track f.id) {
      <article class="card flight">
        <div>
          <strong>Vuelo {{ f.code }}</strong>
          <span class="badge {{ f.status }}">
            <span aria-hidden="true">{{ status[f.status].icon }}</span>
            {{ status[f.status].label }}
          </span>
          <p class="muted num">
            {{ f.origin }} → {{ f.destination }} · {{ f.departsAt | date: 'HH:mm' }}
          </p>
        </div>
        <div class="actions" role="group" [attr.aria-label]="'Estado del vuelo ' + f.code">
          @for (s of statuses; track s) {
            <button
              type="button"
              class="btn"
              [class.alt]="f.status !== s"
              [attr.aria-pressed]="f.status === s"
              [disabled]="busy()"
              (click)="change(f, s)"
            >
              {{ status[s].label }}
            </button>
          }
          <a class="btn link" [routerLink]="['/admin/flights', f.id]" [state]="{ flight: f }">
            Ver sillas
          </a>
        </div>
      </article>
    } @empty {
      <p class="card muted">No hay vuelos para esa búsqueda.</p>
    }
  `,
})
export class AdminPage implements OnDestroy {
  private readonly http = inject(HttpClient);
  protected readonly status = STATUS;
  protected readonly statuses = Object.keys(STATUS) as FlightStatus[];
  protected readonly cities = CITY;
  protected readonly airports = Object.keys(CITY);
  protected origin = 'BOG';
  protected destination = 'MDE';
  protected date = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  protected readonly flights = signal<FlightSummary[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly message = signal('');

  private readonly sub = inject(RealtimeService).connect(null, {
    event: (e) => this.flights.update((f) => applyFlightEvent(f, e)),
    resync: () => void this.search(),
    state: () => undefined,
  });

  constructor() {
    void this.search();
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }

  async search(): Promise<void> {
    const params = new HttpParams({
      fromObject: { origin: this.origin, destination: this.destination, date: this.date },
    });
    try {
      this.flights.set(
        await firstValueFrom(this.http.get<FlightSummary[]>(apiUrl('/flights'), { params })),
      );
      this.error.set('');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async change(flight: FlightSummary, status: FlightStatus): Promise<void> {
    if (flight.status === status) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.http.patch(apiUrl(`/flights/${flight.id}/status`), { status }));
      this.flights.update((f) =>
        applyFlightEvent(f, { type: 'FlightStatusChanged', flightId: flight.id, status }),
      );
      this.message.set(`Vuelo ${flight.code}: ${STATUS[status].label}.`);
      this.error.set('');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
