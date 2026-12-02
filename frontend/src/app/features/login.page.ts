import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { errorMessage } from '../core/api';
import { SessionStore } from '../core/session';

@Component({
  imports: [FormsModule],
  template: `
    <section class="card narrow">
      <div class="tabs" role="group" aria-label="Modo de acceso">
        <button type="button" [attr.aria-pressed]="!registering()" (click)="setMode(false)">
          Iniciar sesión
        </button>
        <button type="button" [attr.aria-pressed]="registering()" (click)="setMode(true)">
          Crear cuenta
        </button>
      </div>
      <h2 style="color: var(--primary)">
        {{ registering() ? 'Crea tu cuenta' : 'Ingresa a tu cuenta' }}
      </h2>
      <p class="muted">Consulta vuelos en tiempo real y reserva tu asiento.</p>
      @if (pending()) {
        <div class="notice info" role="status">
          <span>
            <strong>Revisa tu correo.</strong> Confirma la cuenta con el enlace que enviamos y luego
            inicia sesión.
          </span>
        </div>
      }
      @if (error()) {
        <div class="notice error" role="alert">
          <span
            ><strong>{{
              registering() ? 'No pudimos crear tu cuenta.' : 'No pudimos iniciar tu sesión.'
            }}</strong>
            {{ error() }}</span
          >
        </div>
      }
      <form class="stack" #form="ngForm" (ngSubmit)="submit(form.valid ?? false)">
        @if (registering()) {
          <label class="field">
            Nombre completo
            <input name="name" autocomplete="name" required maxlength="80" [(ngModel)]="name" />
          </label>
        }
        <label class="field">
          Correo electrónico
          <input
            name="email"
            type="email"
            autocomplete="username"
            required
            email
            [(ngModel)]="email"
          />
        </label>
        <label class="field">
          Contraseña
          <input
            name="password"
            [attr.autocomplete]="registering() ? 'new-password' : 'current-password'"
            required
            [attr.maxlength]="registering() ? 72 : 256"
            [attr.aria-describedby]="registering() ? 'password-rule' : null"
            [type]="visible() ? 'text' : 'password'"
            [(ngModel)]="password"
          />
        </label>
        @if (registering()) {
          <small id="password-rule" class="muted">
            Mínimo 8 caracteres, una mayúscula y un número.
          </small>
        }
        <button class="btn link" type="button" (click)="visible.set(!visible())">
          {{ visible() ? 'Ocultar contraseña' : 'Mostrar contraseña' }}
        </button>
        <button class="btn" type="submit" [disabled]="busy()">
          {{ registering() ? 'Registrarme y continuar' : 'Iniciar sesión' }}
        </button>
      </form>
    </section>
  `,
})
export class LoginPage {
  private readonly session = inject(SessionStore);
  protected name = '';
  protected email = '';
  protected password = '';
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly visible = signal(false);
  protected readonly registering = signal(false);
  protected readonly pending = signal(false);

  protected setMode(registering: boolean): void {
    this.registering.set(registering);
    this.error.set('');
    this.pending.set(false);
  }

  async submit(valid = true): Promise<void> {
    this.error.set('');
    this.pending.set(false);
    // La API valida igual; aquí solo se evita un viaje con un mensaje poco claro.
    if (this.registering() && !(valid && strong(this.password) && this.name.trim())) {
      this.error.set('Completa nombre, un correo válido y una contraseña que cumpla la regla.');
      return;
    }
    this.busy.set(true);
    try {
      if (!this.registering()) await this.session.login(this.email, this.password);
      else if (!(await this.session.register(this.name.trim(), this.email, this.password))) {
        this.setMode(false);
        this.pending.set(true);
      }
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}

const strong = (password: string) => /^(?=.*[A-Z])(?=.*\d).{8,}$/.test(password);
