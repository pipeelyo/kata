import { Component, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { SessionStore } from './core/session';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <header>
      <span class="grow">Reservas de vuelos en tiempo real</span>
      @if (session.user(); as user) {
        <a routerLink="/">Vuelos</a>
        <span>{{ user.email }}</span>
        <button type="button" (click)="session.logout()">Salir</button>
      }
    </header>
    <main><router-outlet /></main>
  `,
})
export class App {
  protected readonly session = inject(SessionStore);
}
