import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ShipmentDocument = Shipment & Document;

@Schema({ collection: 'shipments' })
export class Shipment {
  @Prop({ required: true, unique: true })
  shipmentId: string;

  @Prop({ required: true })
  orderId: string;

  @Prop({ default: 'pending' })
  status: string;
}

export const ShipmentSchema = SchemaFactory.createForClass(Shipment);
