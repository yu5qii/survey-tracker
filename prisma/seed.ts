import "dotenv/config";
import { seedDatabase } from "../src/lib/seed";
import { closeDatabase } from "../src/lib/prisma";

async function main() {
  const result = await seedDatabase({ force: process.argv.includes("--force") });
  console.log(result);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabase();
  });
