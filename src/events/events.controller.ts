import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { HmacGuard } from './guards/hmac.guard';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @HttpCode(202)
  @UseGuards(HmacGuard)
  async ingest(@Body() dto: CreateEventDto) {
    await this.eventsService.enqueue(dto);
    return { status: 'accepted', eventId: dto.eventId };
  }
}
