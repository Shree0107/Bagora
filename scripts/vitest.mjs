// Runs Vitest from the project folder with an UPPERCASE Windows drive letter.
// Some editor terminals open the project as "c:\..."; Node then loads two
// copies of the test runner and every test fails with
// "Cannot read properties of undefined (reading 'config')".
//   npm test  →  node scripts/vitest.mjs run
import { spawnSync } from "node:child_process";
import { join } from "node:path";

let cwd = process.cwd();
if (process.platform === "win32" && /^[a-z]:/.test(cwd)) cwd = cwd[0].toUpperCase() + cwd.slice(1);

const bin = join(cwd, "node_modules", "vitest", "vitest.mjs");
const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(result.status ?? 1);
