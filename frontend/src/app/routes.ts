import { Routes } from '@angular/router';
import { adminGuard, authGuard, sessionGuard } from './core/session';
import { AdminSeatsPage } from './features/admin-seats.page';
import { AdminPage } from './features/admin.page';
import { FlightsPage } from './features/flights.page';
import { LoginPage } from './features/login.page';
import { OccupancyPage } from './features/occupancy.page';
import { SeatMapPage } from './features/seat-map.page';

export const routes: Routes = [
  { path: 'login', component: LoginPage },
  { path: '', component: FlightsPage, canActivate: [sessionGuard] },
  { path: 'flights/:id', component: SeatMapPage, canActivate: [authGuard] },
  { path: 'flights/:id/occupancy', component: OccupancyPage, canActivate: [sessionGuard] },
  { path: 'admin', component: AdminPage, canActivate: [adminGuard] },
  { path: 'admin/flights/:id', component: AdminSeatsPage, canActivate: [adminGuard] },
  { path: '**', redirectTo: '' },
];
