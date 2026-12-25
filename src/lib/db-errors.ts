import { Prisma } from "@/generated/prisma";

export type ClassifiedDbError = {
  status: number;
  code:
    | "DB_SCHEMA_MISSING"
    | "DB_CONNECTION_ERROR"
    | "CONFLICT"
    | "INTERNAL_ERROR";
  message: string;
  prismaCode?: string;
  pgCode?: string;
  rawMessage: string;
};

const MISSING_SCHEMA_PRISMA_CODES = new Set(["P2021", "P2022"]);
const MISSING_SCHEMA_PG_CODES = new Set(["42P01", "42703"]);

const CONNECTION_PRISMA_CODES = new Set([
  "P1000",
  "P1001",
  "P1002",
  "P1003",
  "P1008",
  "P1010",
  "P1011",
  "P1017",
]);

const CONNECTION_ERROR_CODES = new Set([
  "ECONNREFUSED",
  "ENOTFOUND",
  "ETIMEDOUT",
  "EHOSTUNREACH",
  "ECONNRESET",
  "EACCES",
  "EROFS",
  "ENOENT",
  "08000",
  "08001",
  "08003",
  "08006",
  "28P01",
  "3D000",
  "53300",
  "57P03",
]);

function extractErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;
  const record = err as Record<string, unknown>;
  if (typeof record.code === "string") return record.code;
  if (record.cause && typeof record.cause === "object") {
    const causeCode = (record.cause as Record<string, unknown>).code;
    if (typeof causeCode === "string") return causeCode;
  }
  return undefined;
}

export function classifyDatabaseError(
  err: unknown,
  fallbackMessage: string
): ClassifiedDbError {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();
  const extraCode = extractErrorCode(err);

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (MISSING_SCHEMA_PRISMA_CODES.has(err.code)) {
      return {
        status: 503,
        code: "DB_SCHEMA_MISSING",
        message:
          "Database schema is not initialized (missing required tables or columns). Run migrations and try again.",
        prismaCode: err.code,
        rawMessage,
      };
    }

    if (CONNECTION_PRISMA_CODES.has(err.code)) {
      return {
        status: 503,
        code: "DB_CONNECTION_ERROR",
        message:
          "Unable to connect to the database. Please verify database configuration and try again.",
        prismaCode: err.code,
        rawMessage,
      };
    }

    if (err.code === "P2002") {
      return {
        status: 409,
        code: "CONFLICT",
        message: "A record with this unique value already exists.",
        prismaCode: err.code,
        rawMessage,
      };
    }
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    return {
      status: 503,
      code: "DB_CONNECTION_ERROR",
      message:
        "Database initialization failed. Please verify database configuration and try again.",
      prismaCode: err.errorCode,
      rawMessage,
    };
  }

  if (
    (extraCode && MISSING_SCHEMA_PG_CODES.has(extraCode)) ||
    ((lower.includes("relation") ||
      lower.includes("table") ||
      lower.includes("column")) &&
      lower.includes("does not exist"))
  ) {
    return {
      status: 503,
      code: "DB_SCHEMA_MISSING",
      message:
        "Database schema is not initialized (missing required tables or columns). Run migrations and try again.",
      pgCode: extraCode,
      rawMessage,
    };
  }

  if (
    (extraCode && CONNECTION_ERROR_CODES.has(extraCode)) ||
    lower.includes("read-only file system") ||
    lower.includes("connection refused") ||
    lower.includes("connection terminated") ||
    lower.includes("timeout expired") ||
    lower.includes("could not connect") ||
    lower.includes("getaddrinfo")
  ) {
    return {
      status: 503,
      code: "DB_CONNECTION_ERROR",
      message:
        "Unable to connect to the database. Please verify database configuration and try again.",
      pgCode: extraCode,
      rawMessage,
    };
  }

  if (extraCode === "23505") {
    return {
      status: 409,
      code: "CONFLICT",
      message: "A record with this unique value already exists.",
      pgCode: extraCode,
      rawMessage,
    };
  }

  return {
    status: 500,
    code: "INTERNAL_ERROR",
    message: fallbackMessage,
    pgCode: extraCode,
    rawMessage,
  };
}

export function logRouteError(
  route: string,
  classified: ClassifiedDbError,
  err: unknown
) {
  const errName = err instanceof Error ? err.name : typeof err;
  console.error(
    JSON.stringify({
      level: "error",
      route,
      code: classified.code,
      status: classified.status,
      prismaCode: classified.prismaCode,
      pgCode: classified.pgCode,
      errorName: errName,
      message: classified.rawMessage,
      databaseProvider: process.env.DATABASE_PROVIDER || "pglite",
      hasDatabaseUrl: Boolean(process.env.DATABASE_URL),
      timestamp: new Date().toISOString(),
    })
  );
}
