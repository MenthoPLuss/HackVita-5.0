import "../scripts/load-env";
import { closeDbPool } from "../db";
import { processPendingEmailJobs } from "../email/queue";

async function main() {
  const result = await processPendingEmailJobs(50);
  console.log("Email worker run:", result);
  await closeDbPool();
}

main().catch(async (err) => {
  console.error("Email worker failed:", err);
  await closeDbPool();
  process.exit(1);
});
