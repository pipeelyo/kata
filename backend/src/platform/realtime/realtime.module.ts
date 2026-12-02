import { Module } from '@nestjs/common';
import { RealtimeController } from './realtime.controller.js';
import { RealtimeHub } from './realtime.hub.js';

@Module({ controllers: [RealtimeController], providers: [RealtimeHub] })
export class RealtimeModule {}
