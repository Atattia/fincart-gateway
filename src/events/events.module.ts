import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { EVENT_QUEUE } from '../queue/queue.constants';

@Module({
  imports: [BullModule.registerQueue({ name: EVENT_QUEUE })],
  controllers: [EventsController],
  providers: [EventsService],
})
export class EventsModule {}
