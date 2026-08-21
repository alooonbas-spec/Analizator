export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogRecord {
  level: LogLevel;
  message: string;
  timestamp: Date;
  context?: Record<string, unknown>;
}

export interface Logger {
  debug(message: string, context?: Record<string, unknown>): void;
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, context?: Record<string, unknown>): void;
  records(): readonly LogRecord[];
}

export class MemoryLogger implements Logger {
  private readonly items: LogRecord[] = [];

  constructor(private readonly minLevel: LogLevel = "info") {}

  debug(message: string, context?: Record<string, unknown>): void {
    this.push("debug", message, context);
  }

  info(message: string, context?: Record<string, unknown>): void {
    this.push("info", message, context);
  }

  warn(message: string, context?: Record<string, unknown>): void {
    this.push("warn", message, context);
  }

  error(message: string, context?: Record<string, unknown>): void {
    this.push("error", message, context);
  }

  records(): readonly LogRecord[] {
    return this.items;
  }

  private push(level: LogLevel, message: string, context?: Record<string, unknown>): void {
    if (rank(level) < rank(this.minLevel)) {
      return;
    }
    this.items.push({ level, message, timestamp: new Date(), context });
  }
}

function rank(level: LogLevel): number {
  switch (level) {
    case "debug":
      return 0;
    case "info":
      return 1;
    case "warn":
      return 2;
    case "error":
      return 3;
    default: {
      const _exhaustive: never = level;
      return _exhaustive;
    }
  }
}
