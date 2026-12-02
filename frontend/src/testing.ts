/** Apoyo de las pruebas de pantallas: HTTP simulado y canal en vivo que se dispara a mano. */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Seat } from '@repo/contracts';
import { Subscription } from 'rxjs';
import { vi } from 'vitest';
import type { ChannelHandlers } from './app/core/realtime-channel';
import { RealtimeService } from './app/core/realtime.service';

export function setup() {
  const channel = {
    handlers: null as unknown as ChannelHandlers,
    sub: new Subscription(),
    connect: vi.fn((_id: string | null, handlers: ChannelHandlers) => {
      channel.handlers = handlers;
      return channel.sub;
    }),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: RealtimeService, useValue: channel },
    ],
  });
  return { channel, http: TestBed.inject(HttpTestingController) };
}

/** Deja correr las promesas pendientes y vuelve a pintar. */
export async function settle(fixture?: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  fixture?.detectChanges();
}

export const text = (fixture: ComponentFixture<unknown>): string =>
  (fixture.nativeElement as HTMLElement).textContent!.replace(/\s+/g, ' ');

export const button = (fixture: ComponentFixture<unknown>, label: string): HTMLButtonElement => {
  const found = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find((b) =>
    b.textContent!.includes(label),
  );
  if (!found) throw new Error(`No hay botón «${label}»`);
  return found;
};

export const seat = (label: string, extra: Partial<Seat> = {}): Seat => ({
  id: `s${label}`,
  label,
  status: 'AVAILABLE',
  heldByMe: false,
  heldUntil: null,
  ...extra,
});
