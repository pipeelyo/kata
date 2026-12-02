import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { SessionStore } from './core/session';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header class="topbar">
      <a class="brand" routerLink="/"><i aria-hidden="true">✈</i> Portal de Vuelos</a>
      @if (session.user(); as user) {
        <a class="btn link" routerLink="/">Buscar vuelos</a>
        @if (session.isAdmin()) {
          <a class="btn link" routerLink="/admin">Administrar vuelos</a>
        }
        <span class="grow"></span>
        <span class="muted">{{ user.email }}</span>
        <button class="btn alt" type="button" (click)="session.logout()">Salir</button>
      } @else {
        <span class="grow"></span>
        <span class="muted">Prototipo técnico · Reservas en tiempo real</span>
      }
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {
  protected readonly session = inject(SessionStore);
}
