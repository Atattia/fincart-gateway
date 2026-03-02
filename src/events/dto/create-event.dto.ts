export class CreateEventDto {
  eventId: string;
  shipmentId: string;
  type: string;
  payload: Record<string, unknown>;
}
