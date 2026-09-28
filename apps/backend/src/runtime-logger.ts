export type RuntimeLogFields = Readonly<Record<string, string | number | boolean | null>>;

export interface RuntimeLogger {
  debug(fields: RuntimeLogFields): void;
  error(fields: RuntimeLogFields, error: unknown): void;
}

export const SILENT_RUNTIME_LOGGER: RuntimeLogger = Object.freeze({
  debug: () => undefined,
  error: () => undefined,
});

function errorFields(error: unknown): RuntimeLogFields {
  if (!(error instanceof Error)) return { errorName: "UnknownError", errorMessage: String(error) };
  return {
    errorName: error.name,
    errorMessage: error.message,
    errorStack: error.stack ?? null,
    errorCause:
      error.cause instanceof Error
        ? `${error.cause.name}: ${error.cause.message}`
        : error.cause === undefined
          ? null
          : String(error.cause),
  };
}

export function createRuntimeLogger(
  level: "debug" | "info",
  write: (line: string) => void = (line) => process.stderr.write(`${line}\n`),
): RuntimeLogger {
  const emit = (fields: RuntimeLogFields) => write(JSON.stringify(fields));
  return {
    debug(fields) {
      if (level === "debug") emit({ level: "debug", ...fields });
    },
    error(fields, error) {
      emit({ level: "error", ...fields, ...errorFields(error) });
    },
  };
}
