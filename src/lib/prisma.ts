import fs from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma";

const globalForPrisma = globalThis as unknown as {
  __prisma?: PrismaClient;
  __pglite?: PGlite;
  __pgPool?: Pool;
  __dbInitPromise?: Promise<void>;
};

function getOrCreatePrismaClient(): PrismaClient {
  if (globalForPrisma.__prisma) {
    return globalForPrisma.__prisma;
  }

  const provider = process.env.DATABASE_PROVIDER || "pglite";

  if (provider === "postgresql" && process.env.DATABASE_URL) {
    const pool =
      globalForPrisma.__pgPool ??
      new Pool({ connectionString: process.env.DATABASE_URL });
    globalForPrisma.__pgPool = pool;
    const adapter = new PrismaPg(pool);
    const client = new PrismaClient({ adapter });
    globalForPrisma.__prisma = client;
    return client;
  }

  const dataDir = path.resolve(
    process.cwd(),
    process.env.DATABASE_DIR || "./prisma/pgdata"
  );
  fs.mkdirSync(dataDir, { recursive: true });

  // Clean up stale postmaster.pid left by an abrupt process termination
  if (!globalForPrisma.__pglite) {
    const pidPath = path.join(dataDir, "postmaster.pid");
    if (fs.existsSync(pidPath)) {
      try {
        const firstLine = fs.readFileSync(pidPath, "utf-8").split(/\r?\n/)[0]?.trim();
        const pid = Number(firstLine);
        let isRunning = false;
        if (pid && !Number.isNaN(pid) && pid !== process.pid) {
          try {
            process.kill(pid, 0);
            isRunning = true;
          } catch {
            isRunning = false;
          }
        }
        if (!isRunning) {
          fs.unlinkSync(pidPath);
        }
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  const pglite = globalForPrisma.__pglite ?? new PGlite({ dataDir });
  globalForPrisma.__pglite = pglite;
  const adapter = new PrismaPGlite(pglite);
  const client = new PrismaClient({ adapter });
  globalForPrisma.__prisma = client;
  return client;
}

/**
 * Lazily-initialized PrismaClient proxy so importing `@/lib/prisma` during
 * `next build` page-data collection does not open PGlite across build workers.
 */
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const client = getOrCreatePrismaClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});

/**
 * Ensures embedded PGlite has the PostgreSQL schema applied on first boot.
 * Runs idempotently once per process.
 */
export async function ensureDatabaseReady(): Promise<void> {
  // Trigger lazy initialization first
  getOrCreatePrismaClient();
  if (!globalForPrisma.__pglite) return;

  if (!globalForPrisma.__dbInitPromise) {
    globalForPrisma.__dbInitPromise = (async () => {
      const pglite = globalForPrisma.__pglite!;
      await pglite.waitReady;

      const check = await pglite.query<{ exists: boolean }>(
        `SELECT EXISTS (
          SELECT FROM information_schema.tables
          WHERE table_schema = 'public' AND table_name = 'User'
        ) AS exists;`
      );

      if (!check.rows[0]?.exists) {
        const initSqlPath = path.resolve(process.cwd(), "prisma", "init.sql");
        if (fs.existsSync(initSqlPath)) {
          const sql = fs.readFileSync(initSqlPath, "utf-8");
          await pglite.exec(sql);
        }
      } else {
        await pglite.exec(`
          ALTER TABLE "User" ALTER COLUMN "passwordHash" DROP NOT NULL;
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isProfileComplete" BOOLEAN NOT NULL DEFAULT true;
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "googleId" TEXT;
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "googleEmail" TEXT;
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "googleAccessToken" TEXT;
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "googleRefreshToken" TEXT;
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "tokenExpiry" TIMESTAMP(3);
          ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "gmailConnected" BOOLEAN NOT NULL DEFAULT false;
          CREATE UNIQUE INDEX IF NOT EXISTS "User_googleId_key" ON "User"("googleId");
          CREATE TABLE IF NOT EXISTS "CalendarNote" (
            "id" TEXT NOT NULL,
            "date" TIMESTAMP(3) NOT NULL,
            "title" TEXT NOT NULL,
            "content" TEXT,
            "color" TEXT NOT NULL DEFAULT 'blue',
            "createdByUserId" TEXT NOT NULL,
            "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
            CONSTRAINT "CalendarNote_pkey" PRIMARY KEY ("id"),
            CONSTRAINT "CalendarNote_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
          );
          CREATE INDEX IF NOT EXISTS "CalendarNote_date_idx" ON "CalendarNote"("date");
          CREATE INDEX IF NOT EXISTS "CalendarNote_createdByUserId_idx" ON "CalendarNote"("createdByUserId");
        `);
      }
    })();
  }

  return globalForPrisma.__dbInitPromise;
}

export async function closeDatabase(): Promise<void> {
  if (globalForPrisma.__prisma) {
    await globalForPrisma.__prisma.$disconnect();
    globalForPrisma.__prisma = undefined;
  }
  if (globalForPrisma.__pglite) {
    await globalForPrisma.__pglite.close();
    globalForPrisma.__pglite = undefined;
  }
  if (globalForPrisma.__pgPool) {
    await globalForPrisma.__pgPool.end();
    globalForPrisma.__pgPool = undefined;
  }
  globalForPrisma.__dbInitPromise = undefined;
}
