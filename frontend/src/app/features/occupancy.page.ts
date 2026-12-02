import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Occupancy } from '@repo/contracts';
import { firstValueFrom, Subscription } from 'rxjs';
import { apiUrl, errorMessage } from '../core/api';
import { CONNECTION_LABEL, ConnectionState, RealtimeService } from '../core/realtime.service';

@Component({
  imports: [DatePipe, RouterLink],
  template: `
    <h1>Ocupación del vuelo</h1>
    <p>
      <span class="pill" [class.live]="connection() === 'live'">{{ labels[connection()] }}</span>
      <a [routerLink]="['/flights', id()]">Ver asientos</a>
    </p>
    <p class="error" role="alert">{{ error() }}</p>
    @if (data(); as d) {
      <div class="counts" aria-live="polite">
        <div class="card">
          <b>{{ d.available }}</b>Disponibles
        </div>
        <div class="card">
          <b>{{ d.held }}</b>Bloqueados
        </div>
        <div class="card">
          <b>{{ d.booked }}</b>Ocupados
        </div>
      </div>
      <div class="bar" aria-hidden="true">
        <div [style.flex]="d.booked" style="background: var(--red)"></div>
        <div [style.flex]="d.held" style="background: var(--orange)"></div>
        <div [style.flex]="d.available"></div>
      </div>
      <p>Última actualización: {{ updated() | date: 'mediumTime' }}</p>
    }
  `,
})
export class OccupancyPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  private readonly http = inject(HttpClient);
  private readonly realtime = inject(RealtimeService);
  private sub?: Subscription;
  protected readonly labels = CONNECTION_LABEL;
  protected readonly data = signal<Occupancy | null>(null);
  protected readonly updated = signal(new Date());
  protected readonly error = signal('');
  protected readonly connection = signal<ConnectionState>('reconnecting');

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
