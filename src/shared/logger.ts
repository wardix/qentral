export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogContext {
  [key: string]: unknown;
}

export interface Logger {
  debug(msg: string, context?: LogContext): void;
  info(msg: string, context?: LogContext): void;
  warn(msg: string, context?: LogContext): void;
  error(msg: string, context?: LogContext): void;
  child(defaultContext: LogContext): Logger;
}

function emitLog(level: LogLevel, msg: string, context?: LogContext): void {
  const payload = JSON.stringify({
    level,
    timestamp: new Date().toISOString(),
    msg,
    ...context,
  });

  if (level === "error") {
    console.error(payload);
  } else if (level === "warn") {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}

export function createLogger(defaultContext: LogContext = {}): Logger {
  return {
    debug(msg, context) {
      emitLog("debug", msg, { ...defaultContext, ...context });
    },
    info(msg, context) {
      emitLog("info", msg, { ...defaultContext, ...context });
    },
    warn(msg, context) {
      emitLog("warn", msg, { ...defaultContext, ...context });
    },
    error(msg, context) {
      emitLog("error", msg, { ...defaultContext, ...context });
    },
    child(childContext) {
      return createLogger({ ...defaultContext, ...childContext });
    },
  };
}

export const logger = createLogger();
