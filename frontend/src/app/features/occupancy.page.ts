import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FlightSummary, Occupancy } from '@repo/contracts';
import { firstValueFrom, Subscription } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { ConnectionState, RealtimeService } from '../core/realtime.service';
import { ConnectionBadge } from '../ui/connection-badge';

@Component({
  imports: [DatePipe, RouterLink, ConnectionBadge],
  template: `
    <div class="head">
      <div>
        <h1>Dashboard de ocupación</h1>
        <p class="muted">
          @if (flight; as f) {
            {{ f.code }} · {{ f.origin }} → {{ f.destination }} ({{ f.departsAt | date: 'HH:mm' }}).
          }
          Asientos disponibles, bloqueados y ocupados en tiempo real.
        </p>
      </div>
      <div class="actions">
        <app-connection-badge [state]="connection()" />
        <span class="muted num">Última actualización: {{ updated() | date: 'HH:mm:ss' }}</span>
        <a class="btn alt" [routerLink]="['/flights', id()]" [state]="{ flight }">Ver asientos</a>
      </div>
    </div>
    @if (error()) {
      <div class="notice error" role="alert">{{ error() }}</div>
    }
    @if (data(); as d) {
      <div class="counts num" aria-live="polite">
        <div class="card">
          Disponibles
          @for (v of [d.available]; track v) {
            <b>{{ v }}</b>
          }
          Asientos libres
        </div>
        <div class="card held">
          Bloqueados
          @for (v of [d.held]; track v) {
            <b>{{ v }}</b>
          }
          Con temporizador activo
        </div>
        <div class="card">
          Ocupados
          @for (v of [d.booked]; track v) {
            <b>{{ v }}</b>
          }
          {{ percent() }} % de ocupación
        </div>
      </div>
      <section class="card">
        <div class="head">
          <h2>Ocupación del vuelo</h2>
          <div class="actions">
            <span><i class="dot" style="background: var(--primary)"></i> Ocupados</span>
            <span><i class="dot" style="background: var(--accent)"></i> Bloqueados</span>
            <span><i class="dot"></i> Disponibles</span>
          </div>
        </div>
        <div
          class="bar"
          role="img"
          [attr.aria-label]="
            d.booked + ' ocupados, ' + d.held + ' bloqueados, ' + d.available + ' disponibles'
          "
        >
          <div [style.flex-grow]="d.booked" style="background: var(--primary)"></div>
          <div [style.flex-grow]="d.held" style="background: var(--accent)"></div>
          <div [style.flex-grow]="d.available"></div>
        </div>
        <p class="muted num">
          {{ d.booked }} ocupados · {{ d.held }} bloqueados · {{ d.available }} disponibles ({{
            total()
          }}
          en total)
        </p>
      </section>
    } @else {
      <div class="skeleton"></div>
    }
  `,
})
export class OccupancyPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  private readonly http = inject(HttpClient);
  private readonly realtime = inject(RealtimeService);
  private sub?: Subscription;
  protected readonly flight = (history.state as { flight?: FlightSummary }).flight;
  protected readonly data = signal<Occupancy | null>(null);
  protected readonly updated = signal(new Date());
  protected readonly error = signal('');
  protected readonly connection = signal<ConnectionState>('reconnecting');
  protected readonly total = computed(() => {
    const d = this.data();
    return d ? d.available + d.held + d.booked : 0;
  });
  protected readonly percent = computed(() =>
    this.total() ? Math.round(((this.data()?.booked ?? 0) / this.total()) * 100) : 0,
  );

  ngOnInit(): void {
    void this.load();
    // Con cada evento se vuelve a pedir el conteo: una consulta barata que no se desvía
    // aunque un evento llegue repetido (la entrega es "al menos una vez").
    this.sub = this.realtime.connect(this.id(), {
      event: () => void this.load(),
      resync: () => void this.load(),
      state: (s) => this.connection.set(s),
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  private async load(): Promise<void> {
    try {
      this.data.set(
        await firstValueFrom(this.http.get<Occupancy>(apiUrl(`/flights/${this.id()}/occupancy`))),
      );
      this.updated.set(new Date());
      this.error.set('');
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
