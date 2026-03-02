import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Shipment, ShipmentDocument } from './schemas/shipment.schema';
import {
  ProcessedEvent,
  ProcessedEventDocument,
} from './schemas/processed-event.schema';
import { CreateEventDto } from '../events/dto/create-event.dto';

@Injectable()
export class RoutingService {
  private readonly logger = new Logger(RoutingService.name);

  constructor(
    @InjectModel(Shipment.name)
    private readonly shipmentModel: Model<ShipmentDocument>,
    @InjectModel(ProcessedEvent.name)
    private readonly processedEventModel: Model<ProcessedEventDocument>,
  ) {}

  async processEvent(event: CreateEventDto): Promise<void> {
    // --- Idempotency check ---
    const alreadyProcessed = await this.processedEventModel.findOne({
      eventId: event.eventId,
    });
    if (alreadyProcessed) {
      this.logger.log(`[SKIP] Event ${event.eventId} already processed`);
      return;
    }

    // --- Fetch shipment ---
    const shipment = await this.shipmentModel.findOne({
      shipmentId: event.shipmentId,
    });
    if (!shipment) {
      throw new Error(
        `Shipment not found: ${event.shipmentId} (eventId: ${event.eventId})`,
      );
    }

    // --- Simulate Routing Service call (2 s) ---
    await this.callRoutingService(event, shipment);

    // --- Mark processed (unique index enforces idempotency at DB level too) ---
    await this.processedEventModel.create({ eventId: event.eventId });
    this.logger.log(`[DONE] Event ${event.eventId} processed`);
  }

  private async callRoutingService(
    event: CreateEventDto,
    shipment: ShipmentDocument,
  ): Promise<void> {
    this.logger.log(
      `[ROUTING] event=${event.eventId} shipment=${shipment.shipmentId} type=${event.type}`,
    );
    // Simulated 2 s latency of an external routing/fulfilment service
    await new Promise<void>((resolve) => setTimeout(resolve, 2000));
    this.logger.log(`[ROUTING] Completed for event ${event.eventId}`);
  }
}
