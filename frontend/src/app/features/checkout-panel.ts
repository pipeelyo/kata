import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BookingRequest, PaymentToken, Seat } from '@repo/contracts';
import { Icon } from '../ui/icon';

/** HU3: pago ficticio. Los datos de tarjeta son de adorno: ni se editan ni salen del navegador. */
@Component({
  selector: 'app-checkout-panel',
  imports: [FormsModule, Icon],
  template: `
    <section class="card">
      <div class="pay-head">
        <h1>Pago</h1>
        <fieldset class="segmented">
          <legend class="sr-only">Resultado del pago simulado</legend>
          <label>
            <input type="radio" name="token" value="tok_ok" [(ngModel)]="token" /> Aprobado
          </label>
          <label>
            <input type="radio" name="token" value="tok_declined" [(ngModel)]="token" /> Rechazado
          </label>
        </fieldset>
      </div>
      <p class="muted">
        Pago simulado: no se realiza ningún cobro ni se guardan datos financieros.
      </p>
      <form class="pay-form" (ngSubmit)="submit()">
        @for (seat of seats(); track seat.id) {
          <label class="field wide">
            Nombre del pasajero · asiento {{ seat.label }}
            <input
              [name]="'passenger-' + seat.label"
              required
              minlength="2"
              maxlength="80"
              [(ngModel)]="names[seat.id]"
            />
          </label>
        }
        <label class="field">
          Número de tarjeta
          <span class="with-icon">
            <app-icon name="card" />
            <input value="4111 1111 1111 1111" readonly />
          </span>
        </label>
        <label class="field">Vence <input value="12/30" readonly /></label>
        <label class="field">CVV <input value="123" readonly /></label>
        <button class="btn big wide" type="submit" [disabled]="busy() || !complete()">
          <app-icon name="lock" /> Confirmar reserva
        </button>
      </form>
    </section>
  `,
})
export class CheckoutPanel {
  readonly seats = input.required<Seat[]>();
  readonly busy = input(false);
  readonly pay = output<BookingRequest>();
  protected names: Record<string, string> = {};
  protected token: PaymentToken = 'tok_ok';

  protected complete(): boolean {
    return this.seats().every((s) => (this.names[s.id]?.trim().length ?? 0) >= 2);
  }

  protected submit(): void {
    this.pay.emit({
      passengers: this.seats().map((s) => ({
        seatId: s.id,
        passengerName: this.names[s.id]!.trim(),
      })),
      paymentToken: this.token,
    });
  }
}
