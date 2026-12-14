import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const serverRoot = fileURLToPath(new URL("../", import.meta.url));
const testRoot = process.env.TASKFLOW_TEST_ROOT ?? join(serverRoot, "work");
mkdirSync(testRoot, { recursive: true });
const workDirectory = mkdtempSync(join(testRoot, "migrations-"));
const cluster = join(workDirectory, "cluster");
const postgresBin = process.env.POSTGRES_BIN ?? (process.platform === "win32"
  ? join(process.env.ProgramFiles ?? "C:/Program Files", "PostgreSQL/19/bin")
  : "");
const executable = (name: string) => join(postgresBin, process.platform === "win32" ? name + ".exe" : name);

const initialize = spawnSync(executable("initdb"), [
  "-D", cluster, "-A", "trust", "-U", "taskflowqa", "--no-locale", "-E", "UTF8",
], { encoding: "utf8", windowsHide: true });
if (initialize.error || initialize.status !== 0) {
  throw new Error("Disposable PostgreSQL initialization failed", { cause: initialize.error ?? initialize.stderr });
}

const descriptionMigration = "prisma/migrations/20261207000000_task_description/migration.sql";
const files = [
  "prisma/migrations/20261203000000_baseline/migration.sql",
  "test/migrationData.sql",
  "prisma/migrations/20261203000100_extend_project_membership/migration.sql",
  descriptionMigration,
  descriptionMigration,
  "prisma/migrations/20261207000100_task_created_at/migration.sql",
  "prisma/migrations/20261207000200_task_collaboration/migration.sql",
  "prisma/migrations/20261207000300_task_attachments/migration.sql",
  "prisma/migrations/20261208000000_user_profile/migration.sql",
  "prisma/migrations/20261208000100_auth_sessions/migration.sql",
  "prisma/migrations/20261208000200_google_sign_in/migration.sql",
  "prisma/migrations/20261208000300_email_verification/migration.sql",
  "test/migrationAssertions.sql",
  "test/migrationStorageData.sql",
  "prisma/migrations/20261208000000_task_submissions_storage/migration.sql",
  "test/migrationStorageAssertions.sql",
  "test/migrationActivityData.sql",
  "prisma/migrations/20261211000000_detailed_task_activity/migration.sql",
  "test/migrationActivityAssertions.sql",
];
const sql = files.map((file) => readFileSync(join(serverRoot, file), "utf8")).join("\n\n")
  + "\n\nSELECT 'TASKFLOW_MIGRATIONS_PASS' AS result;\n\n";
const verification = spawnSync(executable("postgres"), ["--single", "-j", "-D", cluster, "postgres"], {
  input: sql, encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024,
});
const output = verification.stdout + verification.stderr;
if (verification.error || verification.status !== 0 || /ERROR:|FATAL:|PANIC:/.test(output) || !output.includes('result = "TASKFLOW_MIGRATIONS_PASS"')) {
  throw new Error("Migration verification failed", { cause: verification.error ?? output });
}
console.log("PostgreSQL migration checks passed for legacy data, membership backfill, foreign keys, assignment clearing, description preservation and project cascade.");
console.log("Disposable cluster retained at", cluster);
