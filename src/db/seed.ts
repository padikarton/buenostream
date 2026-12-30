import "dotenv/config";
import { ensureSeeded } from "./ensure-seed";
import { pool } from "./index";

async function main() {
  console.log("[buenostream] Seeding database...");
  await ensureSeeded();
  console.log("[buenostream] Seed completed successfully.");
  await pool.end();
}

main().catch((err) => {
  console.error("[buenostream] Seed failed:", err);
  process.exit(1);
});
