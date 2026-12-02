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
import { RouterLink } from '@angular/router';
import { FlightSummary, PaymentToken, Seat } from '@repo/contracts';
import { SeatMapStore } from '../state/seat-map.store';
import { ConnectionBadge } from '../ui/connection-badge';
import { money, position } from '../ui/format';
import { CheckoutPanel } from './checkout-panel';

const COLUMNS = ['A', 'B', 'C', 'D', 'E', 'F'];

@Component({
  imports: [RouterLink, ConnectionBadge, CheckoutPanel],
  providers: [SeatMapStore],
  template: `
    <div class="head">
      <a class="btn link" routerLink="/">← Volver a vuelos</a>
      @if (flight; as f) {
        <strong>{{ f.code }} · {{ f.origin }} → {{ f.destination }}</strong>
      }
      <app-connection-badge [state]="store.connection()" />
      <a class="btn alt" [routerLink]="['/flights', id(), 'occupancy']" [state]="{ flight }">
        Ver ocupación
      </a>
    </div>
    <p class="sr-only" role="status" aria-live="polite">{{ store.message() }}</p>
    @if (store.message()) {
      <div class="notice warn" aria-hidden="true">{{ store.message() }}</div>
    }

    <div class="columns">
      @if (store.booking(); as b) {
        <section class="card" aria-label="Boleto">
          <h1>Reserva confirmada</h1>
          <p class="muted">Tu código de reserva</p>
          <p class="code">{{ b.code }}</p>
          <dl class="summary">
            <dt>Pasajero</dt>
            <dd>{{ b.passengerName }}</dd>
            <dt>Asiento</dt>
            <dd>{{ b.seatLabel }} ({{ position(b.seatLabel) }})</dd>
            <dt>Total simulado</dt>
            <dd class="num">{{ money(b.amount, b.currency) }}</dd>
          </dl>
          <a class="btn" routerLink="/">Buscar otro vuelo</a>
        </section>
      } @else if (paying() && store.mine()) {
        <app-checkout-panel
          [busy]="store.busy()"
          (pay)="confirm($event)"
          (back)="paying.set(false)"
        />
      } @else {
        <section class="card">
          <h1>Elige tu asiento</h1>
          <p class="muted">Cabina 3 + 3. Usa las flechas del teclado y Enter para elegir.</p>
          <ul class="legend">
            <li><span class="seat" aria-hidden="true"></span> Libre</li>
            <li><span class="seat mine" aria-hidden="true">✓</span> Bloqueado por mí</li>
            <li><span class="seat HELD" aria-hidden="true">◷</span> Bloqueado por otra persona</li>
            <li><span class="seat BOOKED" aria-hidden="true">🔒</span> Reservado</li>
          </ul>
          <div class="cabin" role="group" aria-label="Asientos" (keydown)="move($event)">
            <div class="cabin-row muted" aria-hidden="true">
              <span>A</span><span>B</span><span>C</span><span></span><span>D</span><span>E</span
              ><span>F</span>
            </div>
            @for (row of rows(); track row.number) {
              <div class="cabin-row">
                @for (seat of row.seats; track seat.id; let i = $index) {
                  @if (i === 3) {
                    <span class="muted" aria-hidden="true">{{ row.number }}</span>
                  }
                  <button
                    type="button"
                    class="seat {{ seat.status }}"
                    [class.mine]="seat.heldByMe"
                    [attr.data-seat]="seat.id"
                    [attr.aria-label]="'Asiento ' + seat.label + ', ' + describe(seat)"
                    [attr.aria-disabled]="seat.status !== 'AVAILABLE'"
                    [tabindex]="seat.id === focused() ? 0 : -1"
                    (focus)="focusedSeat.set(seat.id)"
                    (click)="store.select(seat)"
                  >
                    <span aria-hidden="true">{{ icon(seat) }}</span>
                    {{ seat.label }}
                  </button>
                }
              </div>
            }
          </div>
        </section>
      }

      <aside class="card" aria-label="Resumen del asiento">
        <h2>Resumen del asiento</h2>
        @if (store.conflict()) {
          <div class="notice error" role="alert">
            <span>
              <strong>No se pudo confirmar.</strong> El bloqueo venció o el asiento lo tomó otra
              persona.
            </span>
            <button class="btn" type="button" (click)="chooseAgain()">Elegir otro asiento</button>
          </div>
        }
        @if (store.booking()) {
          <p class="muted">El asiento quedó reservado de forma permanente.</p>
        } @else if (store.mine(); as mine) {
          <div class="notice" [class.warn]="!urgent()" [class.error]="urgent()">
            <span><strong>Bloqueo temporal activo</strong></span>
            <span class="timer"
              ><b class="num">{{ countdown() }}</b></span
            >
          </div>
          <dl class="summary">
            <dt>Asiento</dt>
            <dd>{{ mine.label }} ({{ position(mine.label) }})</dd>
            @if (flight; as f) {
              <dt>Total simulado</dt>
              <dd class="num">{{ money(f.price, f.currency) }}</dd>
            }
          </dl>
          @if (!paying()) {
            <button class="btn" type="button" (click)="paying.set(true)">Continuar al pago</button>
          }
          <button class="btn link" type="button" (click)="store.release(mine.id)">
            Liberar asiento
          </button>
        } @else {
          <p class="muted">Elige un asiento libre: quedará bloqueado para ti durante 5 minutos.</p>
          <button class="btn" disabled>Continuar al pago</button>
        }
      </aside>
    </div>
  `,
})
export class SeatMapPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  protected readonly store = inject(SeatMapStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly money = money;
  protected readonly position = position;
  /** Llega desde la búsqueda; al abrir la URL directa no está y se omite. */
  protected readonly flight = (history.state as { flight?: FlightSummary }).flight;
  protected readonly paying = signal(false);
  protected readonly focusedSeat = signal('');
  protected readonly focused = computed(() => this.focusedSeat() || this.store.seats()[0]?.id);

  protected readonly rows = computed(() => {
    const rows = new Map<string, Seat[]>();
    for (const seat of this.store.seats()) {
      const number = seat.label.slice(0, -1);
      rows.set(number, [...(rows.get(number) ?? []), seat]);
    }
    return [...rows]
      .map(([number, seats]) => ({
        number: Number(number),
        seats: seats.sort((a, b) => a.label.localeCompare(b.label)),
      }))
      .sort((a, b) => a.number - b.number);
  });

  private readonly now = signal(Date.now());
  private readonly clock = setInterval(() => this.now.set(Date.now()), 1000);
  private readonly secondsLeft = computed(() => {
    const until = this.store.mine()?.heldUntil;
    return until ? Math.max(0, Math.round((Date.parse(until) - this.now()) / 1000)) : 0;
  });
  protected readonly countdown = computed(() => {
    const s = this.secondsLeft();
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  });
  protected readonly urgent = computed(() => this.secondsLeft() < 30);

  constructor() {
    // Al llegar a 0:00 se pide el mapa: el servidor ya considera libre el asiento.
    effect(() => {
      if (this.store.mine() && this.secondsLeft() === 0) {
        this.paying.set(false);
        this.store.message.set('Tu bloqueo venció. Elige un asiento de nuevo.');
        void this.store.load();
      }
    });
  }

  ngOnInit(): void {
    this.store.open(this.id());
  }

  ngOnDestroy(): void {
    clearInterval(this.clock);
  }

  protected icon(s: Seat): string {
    return s.heldByMe ? '✓' : { AVAILABLE: '', HELD: '◷', BOOKED: '🔒' }[s.status];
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
    const seats = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-seat]')];
    seats[seats.findIndex((s) => s === e.target) + step]?.focus();
  }

  protected chooseAgain(): void {
    this.paying.set(false);
    this.store.conflict.set(false);
    this.store.message.set('');
  }

  protected confirm(payment: { passengerName: string; token: PaymentToken }): void {
    const seat = this.store.mine();
    if (!seat) return;
    void this.store.confirm({
      seatId: seat.id,
      passengerName: payment.passengerName,
      paymentToken: payment.token,
    });
  }
}
