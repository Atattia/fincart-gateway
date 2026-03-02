import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RoutingService } from '../../routing/routing.service';
import { EVENT_QUEUE } from '../queue.constants';
import { CreateEventDto } from '../../events/dto/create-event.dto';

@Processor(EVENT_QUEUE, { concurrency: 5 })
export class EventProcessor extends WorkerHost {
  private readonly logger = new Logger(EventProcessor.name);

  constructor(private readonly routingService: RoutingService) {
    super();
  }

  async process(job: Job<CreateEventDto>): Promise<void> {
    this.logger.log(
      `[JOB ${job.id}] attempt=${job.attemptsMade + 1} eventId=${job.data.eventId}`,
    );
    // Throw propagates to BullMQ → triggers exponential backoff retry
    await this.routingService.processEvent(job.data);
  }
}
