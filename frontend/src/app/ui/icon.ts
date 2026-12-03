import { Component, input } from '@angular/core';

const PATHS = {
  plane: 'M22 12l-1.5-1.5H15L11 3H9l2 7.5H6L4 8H2.5L4 12l-1.5 4H4l2-2.5h5L9 21h2l4-7.5h5.500z',
  seat: 'M7 4v9a3 3 0 003 3h7M7 13h8a2 2 0 012 2v5M10 20h7',
  chart: 'M5 20V10m7 10V4m7 16v-7',
  card: 'M3 6h18v12H3zM3 10h18M7 15h4',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
  back: 'M19 12H5m6-6l-6 6 6 6',
  next: 'M5 12h14m-6-6l6 6-6 6',
};

/** Íconos de adorno: el botón o el texto que los acompaña es quien nombra la acción. */
@Component({
  selector: 'app-icon',
  host: { 'aria-hidden': 'true', class: 'icon' },
  template: `<svg viewBox="0 0 24 24" [class.solid]="name() === 'plane'">
    <path [attr.d]="paths[name()]" />
  </svg>`,
})
export class Icon {
  readonly name = input.required<keyof typeof PATHS>();
  protected readonly paths = PATHS;
}
