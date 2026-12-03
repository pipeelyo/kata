import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaymentToken } from '@repo/contracts';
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
      <form class="pay-form" (ngSubmit)="pay.emit({ passengerName: name.trim(), token: token })">
        <label class="field wide">
          Nombre del pasajero
          <input name="passenger" required minlength="2" maxlength="80" [(ngModel)]="name" />
        </label>
        <label class="field">
          Número de tarjeta
          <span class="with-icon">
            <app-icon name="card" />
            <input value="4111 1111 1111 1111" readonly />
          </span>
        </label>
        <label class="field">Vence <input value="12/30" readonly /></label>
        <label class="field">CVV <input value="123" readonly /></label>
        <button class="btn big wide" type="submit" [disabled]="busy() || name.trim().length < 2">
          <app-icon name="lock" /> Confirmar reserva
        </button>
      </form>
    </section>
  `,
})
export class CheckoutPanel {
  readonly busy = input(false);
  readonly pay = output<{ passengerName: string; token: PaymentToken }>();
  protected name = '';
  protected token: PaymentToken = 'tok_ok';
}
