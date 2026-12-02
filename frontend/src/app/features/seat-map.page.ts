import {
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PaymentToken, Seat } from '@repo/contracts';
import { CONNECTION_LABEL } from '../core/realtime.service';
import { SeatMapStore } from '../state/seat-map.store';

@Component({
  imports: [FormsModule, RouterLink],
  providers: [SeatMapStore],
  template: `
    <h1>Mapa de asientos</h1>
    <p>
      <span class="pill" [class.live]="store.connection() === 'live'">
        {{ labels[store.connection()] }}
      </span>
      <a [routerLink]="['/flights', id(), 'occupancy']">Ver ocupación</a>
    </p>
    <p role="status" aria-live="polite">{{ store.message() }}</p>

    <div
      class="cabin"
      role="group"
      aria-label="Asientos. Usa las flechas para moverte."
      (keydown)="move($event)"
    >
      @for (seat of store.seats(); track seat.id; let i = $index) {
        <button
          type="button"
          class="seat {{ seat.status }}"
          [class.mine]="seat.heldByMe"
          [attr.aria-label]="'Asiento ' + seat.label + ', ' + describe(seat)"
          [attr.aria-disabled]="seat.status !== 'AVAILABLE'"
          [tabindex]="i === focused() ? 0 : -1"
          (focus)="focused.set(i)"
          (click)="store.select(seat)"
        >
          {{ seat.label }}<br />{{ icon(seat) }}
        </button>
      }
    </div>
    <p>○ libre · ◷ bloqueado · ★ tuyo · ✕ reservado</p>

    @if (store.booking(); as b) {
      <section class="card" aria-label="Boleto">
        <h2>Boleto {{ b.code }}</h2>
        <p>{{ b.passengerName }} · asiento {{ b.seatLabel }} · {{ b.amount }} {{ b.currency }}</p>
      </section>
    } @else if (store.mine(); as mine) {
      <section class="card">
        <h2>Asiento {{ mine.label }} · {{ countdown() }}</h2>
        <p><strong>Pago simulado:</strong> no se piden datos de tarjeta ni se cobra nada.</p>
        <form class="row" (ngSubmit)="confirm(mine)">
          <label>
            Nombre del pasajero
            <input name="passenger" required minlength="2" maxlength="80" [(ngModel)]="passenger" />
          </label>
          <label>
            Resultado del pago
            <select name="token" [(ngModel)]="token">
              <option value="tok_ok">Aprobado</option>
              <option value="tok_declined">Rechazado</option>
            </select>
          </label>
          <button class="btn" type="submit" [disabled]="store.busy() || passenger.length < 2">
            Confirmar reserva
          </button>
          <button class="btn alt" type="button" (click)="store.release(mine.id)">Liberar</button>
        </form>
      </section>
    }
  `,
})
export class SeatMapPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  protected readonly store = inject(SeatMapStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly labels = CONNECTION_LABEL;
  protected passenger = '';
  protected token: PaymentToken = 'tok_ok';
  protected readonly focused = signal(0);

  private readonly now = signal(Date.now());
  private readonly clock = setInterval(() => this.now.set(Date.now()), 1000);
  protected readonly countdown = computed(() => {
    const until = this.store.mine()?.heldUntil;
    const s = until ? Math.max(0, Math.round((Date.parse(until) - this.now()) / 1000)) : 0;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });

  constructor() {
    // Al llegar a 0:00 se pide el mapa: el servidor ya considera libre el asiento.
    effect(() => {
      if (this.store.mine() && this.countdown() === '0:00') void this.store.load();
    });
  }

  ngOnInit(): void {
    this.store.open(this.id());
  }

  ngOnDestroy(): void {
    clearInterval(this.clock);
  }

  protected icon(s: Seat): string {
    return s.heldByMe ? '★' : { AVAILABLE: '○', HELD: '◷', BOOKED: '✕' }[s.status];
  }

  protected describe(s: Seat): string {
    if (s.heldByMe) return 'bloqueado por ti';
    return { AVAILABLE: 'libre', HELD: 'bloqueado por otra persona', BOOKED: 'reservado' }[
      s.status
    ];
  }

  protected move(e: KeyboardEvent): void {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 }[e.key];
    if (!step) return;
    e.preventDefault();
    const seats = this.host.nativeElement.querySelectorAll<HTMLButtonElement>('.seat');
    seats[this.focused() + step]?.focus();
  }

  protected confirm(seat: Seat): void {
    void this.store.confirm({
      seatId: seat.id,
      passengerName: this.passenger,
      paymentToken: this.token,
    });
  }
}
