import {
  StoreUnavailableError,
  completedWrite,
  type SaveAcknowledgement,
  type SaveEnvelope,
} from "@lodya/core";
import { SILENT_RUNTIME_LOGGER, type RuntimeLogger } from "./runtime-logger.js";

export class WriteQueue {
  private tail: Promise<void> = Promise.resolve();
  private readonly highest = new Map<string, number>();
  private accepting = true;
  private depth = 0;

  constructor(private readonly logger: RuntimeLogger = SILENT_RUNTIME_LOGGER) {}

  run<T, R>(
    operation: string,
    aggregate: string,
    envelope: SaveEnvelope<T>,
    command: (record: T) => Promise<R>,
  ): Promise<SaveAcknowledgement<R>> {
    if (!this.accepting) return Promise.reject(new StoreUnavailableError());
    const queuedAt = performance.now();
    this.depth += 1;
    this.logger.debug({
      event: "write_queued",
      operation,
      sequence: envelope.sequence,
      depth: this.depth,
    });
    return this.enqueue(async (): Promise<SaveAcknowledgement<R>> => {
      const started = performance.now();
      const key = JSON.stringify([operation, aggregate, envelope.editSessionId]);
      let outcome = "failed";
      try {
        if (envelope.sequence <= (this.highest.get(key) ?? 0)) {
          outcome = "superseded";
          return { outcome: "superseded", sequence: envelope.sequence };
        }
        this.highest.set(key, envelope.sequence);
        const result = await command(envelope.record);
        outcome =
          typeof result === "object" && result !== null && "outcome" in result
            ? String(result.outcome)
            : "completed";
        return completedWrite(envelope.sequence, result);
      } finally {
        this.depth -= 1;
        this.logger.debug({
          event: "write_finished",
          operation,
          sequence: envelope.sequence,
          depth: this.depth,
          waitMs: started - queuedAt,
          durationMs: performance.now() - started,
          outcome,
        });
      }
    });
  }

  enqueue<T>(command: () => T | Promise<T>): Promise<T> {
    if (!this.accepting) return Promise.reject(new StoreUnavailableError());
    const work = this.tail.then(command);
    this.tail = work.then(
      () => undefined,
      () => undefined,
    );
    return work;
  }

  async close(): Promise<void> {
    this.accepting = false;
    await this.tail;
  }
}
