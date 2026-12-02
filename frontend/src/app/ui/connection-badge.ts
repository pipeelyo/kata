import { Component, input } from '@angular/core';
import { CONNECTION_LABEL, ConnectionState } from '../core/realtime.service';

/** El estado no depende solo del color: ícono y texto. */
@Component({
  selector: 'app-connection-badge',
  template: `<span class="badge {{ state() }}" role="status">
    <span aria-hidden="true">{{ icon[state()] }}</span> {{ labels[state()] }}
  </span>`,
})
export class ConnectionBadge {
  readonly state = input.required<ConnectionState>();
  protected readonly labels = CONNECTION_LABEL;
  protected readonly icon: Record<ConnectionState, string> = {
    live: '●',
    reconnecting: '↻',
    polling: '⏱',
  };
}
