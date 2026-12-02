import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaymentToken } from '@repo/contracts';

/** HU3: pago ficticio. Los datos de tarjeta son de adorno: ni se editan ni salen del navegador. */
@Component({
  selector: 'app-checkout-panel',
  imports: [FormsModule],
  template: `
    <section class="card">
      <h1>Pago simulado</h1>
      <div class="notice info">
        <span>
          <strong>Entorno de prueba.</strong> No se realiza ningún cobro ni se guardan datos
          financieros.
        </span>
      </div>
      <form class="stack" (ngSubmit)="pay.emit({ passengerName: name.trim(), token: token })">
        <label class="field">
          Nombre del pasajero
          <input name="passenger" required minlength="2" maxlength="80" [(ngModel)]="name" />
        </label>
        <label class="field"
          >Tarjeta de prueba <input value="4111 •••• •••• 1111" readonly
        /></label>
        <label class="field">
          Resultado del pago
          <select name="token" [(ngModel)]="token">
            <option value="tok_ok">Aprobado</option>
            <option value="tok_declined">Rechazado</option>
          </select>
        </label>
        <button class="btn" type="submit" [disabled]="busy() || name.trim().length < 2">
          Confirmar reserva simulada
        </button>
        <button class="btn alt" type="button" (click)="back.emit()">Volver al mapa</button>
      </form>
    </section>
  `,
})
export class CheckoutPanel {
  readonly busy = input(false);
  readonly pay = output<{ passengerName: string; token: PaymentToken }>();
  readonly back = output<void>();
  protected name = '';
  protected token: PaymentToken = 'tok_ok';
}
