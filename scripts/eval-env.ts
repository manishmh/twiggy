// Side-effect module: parse .env into process.env BEFORE lib/* modules load.
// tsx does not auto-load .env, and lib/db constructs PrismaClient at import
// time. Only sets keys that are not already set; never prints values.
import * as fs from "node:fs";
import * as path from "node:path";

const envPath = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envPath)) {
  for (const raw of fs.readFileSync(envPath, "utf8").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

// Isolated-database override: EVAL_DATABASE_URL(_UNPOOLED) win over .env so
// the harness never touches production. Refuse production unless explicitly
// allowed (never pass --allow-production in normal use).
if (process.env.EVAL_DATABASE_URL) process.env.DATABASE_URL = process.env.EVAL_DATABASE_URL;
if (process.env.EVAL_DATABASE_URL_UNPOOLED) process.env.DATABASE_URL_UNPOOLED = process.env.EVAL_DATABASE_URL_UNPOOLED;
const target = process.env.DATABASE_URL ?? "";
if (target.includes("ep-lingering-king-bi9erpsc") && !process.argv.includes("--allow-production")) {
  console.error("EVAL_ABORT: target database is the PRODUCTION branch. Set EVAL_DATABASE_URL to the dev branch.");
  process.exit(2);
}
