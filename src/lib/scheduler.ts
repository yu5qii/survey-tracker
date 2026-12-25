import cron from "node-cron";
import { createBackupSnapshot } from "./backup";
import { runAutomatedDigestEmails } from "./email";

const globalScheduler = globalThis as unknown as {
  __schedulerStarted?: boolean;
};

/**
 * Starts background cron tasks once per Node.js server process:
 * - Daily automated JSON + XLSX backup at 02:00 AM
 * - Daily automated HTML email digest at 08:00 AM
 */
export function ensureBackgroundSchedulerStarted() {
  if (globalScheduler.__schedulerStarted) return;
  globalScheduler.__schedulerStarted = true;

  // Daily database backup at 02:00
  cron.schedule("0 2 * * *", async () => {
    try {
      await createBackupSnapshot({
        triggerType: "SCHEDULED",
        createdByName: "Nightly Backup Cron",
      });
    } catch (err) {
      console.error("[Scheduler] Nightly backup failed:", err);
    }
  });

  // Daily SLA & upcoming survey email digest at 08:00
  cron.schedule("0 8 * * *", async () => {
    try {
      await runAutomatedDigestEmails();
    } catch (err) {
      console.error("[Scheduler] Daily email digest failed:", err);
    }
  });
}
