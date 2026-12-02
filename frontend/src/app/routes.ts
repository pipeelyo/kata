import { Routes } from '@angular/router';
import { authGuard } from './core/session';
import { FlightsPage } from './features/flights.page';
import { LoginPage } from './features/login.page';
import { OccupancyPage } from './features/occupancy.page';
import { SeatMapPage } from './features/seat-map.page';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: '', component: FlightsPage, canActivate: [authGuard] },
  { path: 'flights/:id', component: SeatMapPage, canActivate: [authGuard] },
  { path: 'flights/:id/occupancy', component: OccupancyPage, canActivate: [authGuard] },
  { path: '**', redirectTo: '' },
];
