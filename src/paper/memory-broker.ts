import { PaperExecutionError } from "../errors.js";
import type { PaperBroker, PaperFill, PaperOrder } from "../interfaces/execution.js";

/**
 * Paper fills require an explicit fill price from the caller.
 * The broker never invents a last-trade or mid.
 */
export class MemoryPaperBroker implements PaperBroker {
  readonly fills: PaperFill[] = [];

  async submit(order: PaperOrder): Promise<PaperFill> {
    if (order.quantity <= 0) {
      throw new PaperExecutionError("paper quantity must be positive");
    }
    if (order.fillPrice === undefined || !(order.fillPrice > 0)) {
      throw new PaperExecutionError("paper broker does not invent a fill price — supply fillPrice");
    }
    const fill: PaperFill = {
      order,
      fillPrice: order.fillPrice,
      filledAt: new Date(),
      slippage: 0,
      commission: 0,
    };
    this.fills.push(fill);
    return fill;
  }
}
