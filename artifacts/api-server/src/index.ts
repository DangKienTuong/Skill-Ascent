import app from "./app";
import { logger } from "./lib/logger";
import { runDailySnapshots } from "./routes/learning";

const DAY_MS = 24 * 60 * 60 * 1000;

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Run the daily progress-snapshot job on boot and once per day thereafter.
  // The job is idempotent within a calendar day, so repeated runs are safe.
  const runSnapshots = () => {
    runDailySnapshots()
      .then((result) => logger.info(result, "Daily snapshot job completed"))
      .catch((err) => logger.error({ err }, "Daily snapshot job failed"));
  };
  runSnapshots();
  setInterval(runSnapshots, DAY_MS);
});
