import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CreateEventDto } from './dto/create-event.dto';
import { EVENT_QUEUE } from '../queue/queue.constants';

@Injectable()
export class EventsService {
  constructor(@InjectQueue(EVENT_QUEUE) private readonly eventQueue: Queue) {}

  async enqueue(event: CreateEventDto): Promise<void> {
    await this.eventQueue.add('process-event', event, {
      attempts: 5,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
      // Keep failed jobs (acts as DLQ — visible in Bull Board / Redis)
      removeOnFail: false,
    });
  }
}
