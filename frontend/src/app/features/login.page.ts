import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { SessionStore } from '../core/session';

@Component({
  imports: [FormsModule],
  template: `
    <h1>Iniciar sesión</h1>
    <form class="row" (ngSubmit)="submit()">
      <label>Correo <input name="email" type="email" required [(ngModel)]="email" /></label>
      <label>
        Contraseña <input name="password" type="password" required [(ngModel)]="password" />
      </label>
      <button class="btn" type="submit">Entrar</button>
    </form>
    <p class="error" role="alert">{{ error() }}</p>
  `,
})
export class LoginPage {
  private readonly session = inject(SessionStore);
  protected email = '';
  protected password = '';
  protected readonly error = signal('');

  async submit(): Promise<void> {
    this.error.set('');
    try {
      await this.session.login(this.email, this.password);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }
}
