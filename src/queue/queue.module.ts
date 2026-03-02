import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EventProcessor } from './processors/event.processor';
import { RoutingModule } from '../routing/routing.module';
import { EVENT_QUEUE } from './queue.constants';

@Module({
  imports: [
    BullModule.registerQueue({ name: EVENT_QUEUE }),
    RoutingModule,
  ],
  providers: [EventProcessor],
})
export class QueueModule {}
