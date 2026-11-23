// Deploy-time database preparation for hosts other than Replit, where nothing
// provisions the database for us. Called step by step from docker/start.sh:
//
//   tsx src/prepare.ts extension      -> enable pgvector (needed before `push`)
//   tsx src/prepare.ts seed-if-empty  -> run the seed only on a fresh database
//
// The seed script deletes every table before inserting, so it must never run
// against a database that already holds learner data.
import pg from "pg";

const step = process.argv[2];

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();

if (step === "extension") {
  await client.query("CREATE EXTENSION IF NOT EXISTS vector");
  await client.end();
  console.log("pgvector extension is enabled.");
} else if (step === "seed-if-empty") {
  const { rows } = await client.query(
    "SELECT count(*)::int AS n FROM certifications",
  );
  await client.end();
  const count: number = rows[0].n;
  if (count === 0) {
    console.log("Database is empty: seeding.");
    // seed.ts runs on import and closes its own pool when it finishes.
    await import("./seed");
  } else {
    console.log(`Database already has ${count} certifications: seed skipped.`);
  }
} else {
  await client.end();
  console.error(`Unknown step "${step}". Use "extension" or "seed-if-empty".`);
  process.exit(1);
}
