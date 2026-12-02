import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FlightStatus, FlightSummary } from '@repo/contracts';
import { firstValueFrom } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { CONNECTION_LABEL, ConnectionState, RealtimeService } from '../core/realtime.service';
import { applyFlightEvent } from '../state/apply-event';

export const STATUS_LABEL: Record<FlightStatus, string> = {
  SCHEDULED: 'Programado',
  DELAYED: 'Retrasado',
  CANCELLED: 'Cancelado',
  SOLD_OUT: 'Agotado',
};

@Component({
  imports: [FormsModule, RouterLink, DatePipe, CurrencyPipe],
  template: `
    <h1>Buscar vuelos</h1>
    <form class="row" (ngSubmit)="search()">
      <label>Origen <input name="origin" maxlength="3" required [(ngModel)]="origin" /></label>
      <label>
        Destino <input name="destination" maxlength="3" required [(ngModel)]="destination" />
      </label>
      <label>Fecha (UTC) <input name="date" type="date" required [(ngModel)]="date" /></label>
      <button class="btn" type="submit">Buscar</button>
    </form>
    <p>
      <span class="pill" [class.live]="connection() === 'live'">{{ labels[connection()] }}</span>
    </p>
    <p class="error" role="alert">{{ error() }}</p>
    <div aria-live="polite">
      @for (f of flights(); track f.id) {
        <article class="card flight">
          <div>
            <strong>{{ f.code }} · {{ f.origin }} → {{ f.destination }}</strong>
            <div>{{ f.departsAt | date: 'short' }} — {{ f.arrivesAt | date: 'shortTime' }}</div>
            <span class="pill" [class.warn]="f.status !== 'SCHEDULED'">{{ status[f.status] }}</span>
          </div>
          <strong>{{ f.price | currency: f.currency : 'code' : '1.0-0' }}</strong>
          <div>
            @if (f.status === 'CANCELLED' || f.status === 'SOLD_OUT') {
              <button class="btn" disabled>Elegir vuelo</button>
            } @else {
              <a class="btn" [routerLink]="['/flights', f.id]">Elegir vuelo</a>
            }
            <a class="btn alt" [routerLink]="['/flights', f.id, 'occupancy']">Ocupación</a>
          </div>
        </article>
      } @empty {
        <p>
          {{ searched() ? 'No hay vuelos para esa búsqueda.' : 'Elige origen, destino y fecha.' }}
        </p>
      }
    </div>
  `,
})
export class FlightsPage implements OnDestroy {
  private readonly http = inject(HttpClient);
  protected readonly status = STATUS_LABEL;
  protected readonly labels = CONNECTION_LABEL;
  protected origin = 'BOG';
  protected destination = 'MDE';
  protected date = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  protected readonly flights = signal<FlightSummary[]>([]);
  protected readonly searched = signal(false);
  protected readonly error = signal('');
  protected readonly connection = signal<ConnectionState>('reconnecting');

  private readonly sub = inject(RealtimeService).connect(null, {
    event: (e) => this.flights.update((f) => applyFlightEvent(f, e)),
    resync: () => {
      if (this.searched()) void this.search();
    },
    state: (s) => this.connection.set(s),
  });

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
      this.searched.set(true);
      this.error.set('');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
