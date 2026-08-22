import { randomUUID } from "node:crypto";

export interface AuditEvent {
  id: string;
  trailId: string;
  step: string;
  timestamp: Date;
  payload: Record<string, unknown>;
}

export class AuditTrail {
  readonly trailId: string;
  private readonly events: AuditEvent[] = [];

  constructor(trailId = randomUUID()) {
    this.trailId = trailId;
  }

  record(step: string, payload: Record<string, unknown> = {}): AuditEvent {
    const event: AuditEvent = {
      id: randomUUID(),
      trailId: this.trailId,
      step,
      timestamp: new Date(),
      payload,
    };
    this.events.push(event);
    return event;
  }

  all(): readonly AuditEvent[] {
    return this.events;
  }
}
