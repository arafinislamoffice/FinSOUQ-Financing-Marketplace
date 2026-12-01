import { seedInitialAdministrator } from "./lib/accounts";
import { pool } from "@workspace/db";
import { logger } from "./lib/logger";

seedInitialAdministrator().catch(() => {
  logger.error("Administrator setup failed; no unverified accounts were granted access");
  process.exitCode = 1;
}).finally(() => pool.end());
