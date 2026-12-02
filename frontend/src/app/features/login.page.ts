import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { SessionStore } from '../core/session';

@Component({
  imports: [FormsModule],
  template: `
    <section class="card narrow">
      <h2 style="color: var(--primary)">Ingresa a tu cuenta</h2>
      <p class="muted">Consulta vuelos en tiempo real y reserva tu asiento.</p>
      @if (error()) {
        <div class="notice error" role="alert">
          <span><strong>No pudimos iniciar tu sesión.</strong> {{ error() }}</span>
        </div>
      }
      <form class="stack" (ngSubmit)="submit()">
        <label class="field">
          Correo electrónico
          <input name="email" type="email" autocomplete="username" required [(ngModel)]="email" />
        </label>
        <label class="field">
          Contraseña
          <input
            name="password"
            autocomplete="current-password"
            required
            [type]="visible() ? 'text' : 'password'"
            [(ngModel)]="password"
          />
        </label>
        <button class="btn link" type="button" (click)="visible.set(!visible())">
          {{ visible() ? 'Ocultar contraseña' : 'Mostrar contraseña' }}
        </button>
        <button class="btn" type="submit" [disabled]="busy()">Iniciar sesión</button>
      </form>
    </section>
  `,
})
export class LoginPage {
  private readonly session = inject(SessionStore);
  protected email = '';
  protected password = '';
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly visible = signal(false);

  async submit(): Promise<void> {
    this.error.set('');
    this.busy.set(true);
    try {
      await this.session.login(this.email, this.password);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
