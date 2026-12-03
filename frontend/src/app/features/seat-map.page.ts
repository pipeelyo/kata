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
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { FlightSummary, PaymentToken, Seat } from '@repo/contracts';
import { SeatMapStore } from '../state/seat-map.store';
import { ConnectionBadge } from '../ui/connection-badge';
import { CITY, money, position, seatRows } from '../ui/format';
import { Icon } from '../ui/icon';
import { CheckoutPanel } from './checkout-panel';

@Component({
  imports: [DatePipe, RouterLink, ConnectionBadge, CheckoutPanel, Icon],
  providers: [SeatMapStore],
  template: `
    <div class="seat-head">
      @if (paying() && store.mine() && !store.booking()) {
        <button class="btn link" type="button" (click)="paying.set(false)">
          <app-icon name="back" /> Volver al mapa
        </button>
      } @else {
        <a class="btn link" routerLink="/"><app-icon name="back" /> Volver a vuelos</a>
      }
      <div class="title">
        @if (flight; as f) {
          <strong>{{ f.origin }} → {{ f.destination }}</strong>
          <span class="muted num">
            Vuelo {{ f.code }} · {{ f.departsAt | date: 'HH:mm' }} –
            {{ f.arrivesAt | date: 'HH:mm' }}
          </span>
        }
      </div>
      <app-connection-badge [state]="store.connection()" />
    </div>
    <p class="sr-only" role="status" aria-live="polite">{{ store.message() }}</p>
    @if (store.message()) {
      <div class="notice warn" aria-hidden="true">{{ store.message() }}</div>
    }

    <div class="layout">
      @if (store.booking(); as b) {
        <section class="ticket" aria-label="Boleto" animate.enter="enter">
          <header>
            <h1>Reserva confirmada</h1>
            <p>El asiento quedó reservado de forma permanente.</p>
          </header>
          <div class="ticket-code">
            <span>Código de reserva</span>
            <span class="code">{{ b.code }}</span>
          </div>
          <div class="ticket-body">
            @if (flight; as f) {
              <ul class="ticket-route num">
                <li>
                  <b>{{ f.origin }}</b>{{ cities[f.origin] }} · {{ f.departsAt | date: 'HH:mm' }}
                </li>
                <li>
                  <b>{{ f.destination }}</b>{{ cities[f.destination] }} ·
                  {{ f.arrivesAt | date: 'HH:mm' }}
                </li>
              </ul>
            }
            <dl class="detail">
              <div>
                <dt>Pasajero</dt>
                <dd>{{ b.passengerName }}</dd>
              </div>
              <div>
                <dt>Asiento</dt>
                <dd>
                  {{ b.seatLabel }} <small>{{ position(b.seatLabel) }}</small>
                </dd>
              </div>
              @if (flight; as f) {
                <div>
                  <dt>Vuelo</dt>
                  <dd>{{ f.code }}</dd>
                </div>
              }
              <div>
                <dt>Total simulado</dt>
                <dd class="num">{{ money(b.amount, b.currency) }}</dd>
              </div>
            </dl>
          </div>
          <footer><a class="btn big" routerLink="/">Buscar otro vuelo</a></footer>
        </section>
      } @else {
        <div class="stage">
          @if (paying() && store.mine()) {
            <app-checkout-panel
              animate.enter="enter"
              animate.leave="leave"
              [busy]="store.busy()"
              (pay)="confirm($event)"
            />
          } @else {
            <section class="card" animate.enter="enter" animate.leave="leave">
              <h1>Elige tu asiento</h1>
              <p class="muted">Cabina 3 + 3. Usa las flechas del teclado y Enter para elegir.</p>
              @if (occupancy(); as o) {
                <div class="occupancy-strip num">
                  <p>
                    <strong>{{ o.percent }} % del vuelo ya está reservado</strong>
                    <span>Quedan {{ o.available }} de {{ o.total }} sillas libres</span>
                  </p>
                  <div
                    class="bar"
                    role="img"
                    [attr.aria-label]="
                      o.booked +
                      ' reservadas, ' +
                      o.held +
                      ' bloqueadas, ' +
                      o.available +
                      ' libres'
                    "
                  >
                    <div [style.flex-grow]="o.booked" style="background: var(--primary)"></div>
                    <div [style.flex-grow]="o.held" style="background: var(--accent)"></div>
                    <div [style.flex-grow]="o.available"></div>
                  </div>
                </div>
              }
              <ul class="legend">
                <li><span class="seat" aria-hidden="true"></span> Libre</li>
                <li><span class="seat mine" aria-hidden="true">✓</span> Bloqueado por mí</li>
                <li>
                  <span class="seat HELD" aria-hidden="true">◷</span> Bloqueado por otra persona
                </li>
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
        </div>

        <aside class="side" aria-label="Resumen del asiento">
          <div class="side-head" [class.split]="paying() && store.mine()">
            <h2>Resumen del asiento</h2>
            @if (paying() && store.mine(); as mine) {
              <button class="btn alt small" type="button" (click)="store.release(mine.id)">
                Liberar asiento
              </button>
            }
          </div>
          @if (store.conflict()) {
            <div class="notice error" role="alert">
              <span>
                <strong>No se pudo confirmar.</strong> El bloqueo venció o el asiento lo tomó otra
                persona.
              </span>
              <button class="btn" type="button" (click)="chooseAgain()">Elegir otro asiento</button>
            </div>
          }
          @if (store.mine(); as mine) {
            <div class="notice timer" [class.warn]="!urgent()" [class.error]="urgent()">
              <strong>Bloqueo temporal activo</strong>
              <b class="num">{{ countdown() }}</b>
            </div>
            <dl class="detail">
              <div>
                <dt>Asiento</dt>
                <dd>
                  {{ mine.label }} <small>{{ position(mine.label) }}</small>
                </dd>
              </div>
              @if (flight; as f) {
                <div>
                  <dt>Total simulado</dt>
                  <dd class="num">{{ money(f.price, f.currency) }}</dd>
                </div>
              }
            </dl>
            @if (!paying()) {
              <button class="btn big" type="button" (click)="paying.set(true)">
                Continuar al pago <app-icon name="next" />
              </button>
              <button class="btn alt small" type="button" (click)="store.release(mine.id)">
                Liberar asiento
              </button>
            }
          } @else {
            <p class="muted">
              Elige un asiento libre: quedará bloqueado para ti durante 5 minutos.
            </p>
            <button class="btn big" disabled>Continuar al pago <app-icon name="next" /></button>
          }
        </aside>
      }
    </div>
  `,
})
export class SeatMapPage implements OnInit, OnDestroy {
  readonly id = input.required<string>();
  protected readonly store = inject(SeatMapStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly money = money;
  protected readonly cities = CITY;
  protected readonly position = position;
  /** Llega desde la búsqueda; al abrir la URL directa no está y se omite. */
  protected readonly flight = (history.state as { flight?: FlightSummary }).flight;
  protected readonly paying = signal(false);
  protected readonly focusedSeat = signal('');
  protected readonly focused = computed(() => this.focusedSeat() || this.store.seats()[0]?.id);

  protected readonly rows = computed(() => seatRows(this.store.seats()));
  /** Sale del mismo mapa en vivo: no pide nada más al servidor. */
  protected readonly occupancy = computed(() => {
    const seats = this.store.seats();
    if (!seats.length) return null;
    const count = (status: Seat['status']) => seats.filter((s) => s.status === status).length;
    const booked = count('BOOKED');
    return {
      total: seats.length,
      booked,
      held: count('HELD'),
      available: count('AVAILABLE'),
      percent: Math.round((booked / seats.length) * 100),
    };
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
