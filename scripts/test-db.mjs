// Rebuilds the LOCAL Supabase database (Docker) from supabase/01…NN_*.sql so the
// integration tests run against exactly the schema that production runs.
//
//   npx supabase start          (once; needs Docker Desktop running)
//   node scripts/test-db.mjs    (wipes the local DB, applies every file in order)
//   node scripts/test-db.mjs --no-reset --from=12   (re-applies 12 onwards only)
//
// Refuses to touch anything that is not localhost.
import { execSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const url = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const host = new URL(url).hostname;
if (!["127.0.0.1", "localhost"].includes(host)) {
  console.error(`Refusing to reset a non-local database (${host}).`);
  process.exit(1);
}

if (!process.argv.includes("--no-reset")) {
  console.log("Resetting local database…");
  execSync("npx supabase db reset --local --no-seed --yes", { stdio: "inherit" });
}

const dir = join(import.meta.dirname, "..", "supabase");
const from = Number(process.argv.find((a) => a.startsWith("--from="))?.slice(7) ?? 0);
const to = Number(process.argv.find((a) => a.startsWith("--to="))?.slice(5) ?? 99);
const files = readdirSync(dir)
  .filter((f) => /^\d{2}_.*\.sql$/.test(f) && Number(f.slice(0, 2)) >= from && Number(f.slice(0, 2)) <= to)
  .sort();

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  for (const f of files) {
    process.stdout.write(`  ${f} … `);
    await client.query(readFileSync(join(dir, f), "utf8"));
    console.log("ok");
  }
} catch (e) {
  console.log("FAILED");
  console.error(e.message, e.where ?? "");
  process.exitCode = 1;
} finally {
  await client.end();
}
