import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import type { Server } from "node:http";
import bcrypt from "bcrypt";

// This script creates its own database and never loads application credentials.
const bin = process.env.POSTGRES_BIN ?? "C:/Program Files/PostgreSQL/19/bin";
mkdirSync("work", { recursive: true });
const cluster = join(mkdtempSync(join(process.cwd(), "work/task-http-")), "cluster");
function executable(name: string) { return join(bin, process.platform === "win32" ? `${name}.exe` : name); }
function run(name: string, args: string[]) {
  const result = spawnSync(executable(name), args, { windowsHide: true, encoding: "utf8", timeout: 30_000 });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
}
const probe = createServer();
await new Promise<void>(resolve => probe.listen(0, "127.0.0.1", resolve));
const address = probe.address();
assert(address && typeof address !== "string");
const port = address.port;
await new Promise<void>(resolve => probe.close(() => resolve()));
run("initdb", ["-D", cluster, "-A", "trust", "-U", "taskflowqa", "--no-locale", "-E", "UTF8"]);
const postgres = spawn(executable("postgres"), ["-D", cluster, "-h", "127.0.0.1", "-p", String(port)], { windowsHide: true });
let output = "";
postgres.stdout.on("data", data => { output += data; });
postgres.stderr.on("data", data => { output += data; });
postgres.on("error", error => { output += error.message; });
let server: Server | undefined;
let disconnect: (() => Promise<void>) | undefined;
try {
  for (let attempt = 0; attempt < 100 && !output.includes("ready to accept connections"); attempt++) await delay(100);
  assert(output.includes("ready to accept connections"), output);
  const options = ["-h", "127.0.0.1", "-p", String(port), "-U", "taskflowqa", "-d", "postgres", "-v", "ON_ERROR_STOP=1"];
  for (const migration of ["20261203000000_baseline", "20261203000100_extend_project_membership", "20261207000000_task_description", "20261207000100_task_created_at"]) {
    run("psql", [...options, "-f", `prisma/migrations/${migration}/migration.sql`]);
  }
  process.env.DATABASE_URL = `postgresql://taskflowqa@127.0.0.1:${port}/postgres`;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  const { app } = await import("../src/app.js");
  const { prisma } = await import("../src/config/database.js");
  disconnect = () => prisma.$disconnect();
  const password = randomBytes(16).toString("hex");
  const passwordHash = await bcrypt.hash(password, 4);
  const owner = await prisma.user.create({ data: { fullName: "Owner", email: "owner@example.test", passwordHash } });
  const member = await prisma.user.create({ data: { fullName: "Member", email: "member@example.test", passwordHash } });
  const outsider = await prisma.user.create({ data: { fullName: "Outside", email: "outside@example.test", passwordHash } });
  server = await new Promise<Server>(resolve => { const listener = app.listen(0, "127.0.0.1", () => resolve(listener)); });
  const httpAddress = server.address();
  assert(httpAddress && typeof httpAddress !== "string");
  const base = `http://127.0.0.1:${httpAddress.port}/api`;
  let checks = 0;
  async function request(path: string, status: number, token?: string, method = "GET", body?: unknown) {
    const response = await fetch(base + path, {
      method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    checks++;
    if (status === 204) return undefined;
    return (await response.json()).data;
  }
  const login = async (email: string) => (await request("/auth/login", 200, undefined, "POST", { email, password })).token as string;
  const ownerToken = await login(owner.email);
  const memberToken = await login(member.email);
  const outsideToken = await login(outsider.email);
  const project = await request('/projects', 201, ownerToken, 'POST', { name: 'Task QA' });
  const other = await request('/projects', 201, outsideToken, 'POST', { name: 'Other' });
  await request(`/projects/${project.id}/members`, 201, ownerToken, 'POST', { email: member.email });
  const path = `/projects/${project.id}/tasks`;
  const task = await request(path, 201, ownerToken, "POST", { title: "Release QA", priority: "HIGH", assigneeId: member.id });
  const detail = `${path}/${task.id}`;
  await request(detail, 401, undefined, "PATCH", { status: "DONE" });
  await request(detail, 403, memberToken, "PATCH", { title: "Unauthorized" });
  await request(detail, 403, memberToken, "PATCH", { status: "DONE", priority: "LOW" });
  await request(detail, 404, outsideToken, "DELETE");
  await request(`/projects/${other.id}/tasks/${task.id}`, 404, ownerToken, "PATCH", { status: "DONE" });
  assert.equal((await request(detail, 200, memberToken, "PATCH", { status: "IN_PROGRESS" })).status, "IN_PROGRESS");
  await request(detail, 400, ownerToken, "PATCH", {});
  await request(detail, 400, ownerToken, "PATCH", { deadline: "2030-02-30T00:00:00Z" });
  await request(detail, 400, ownerToken, "PATCH", { assigneeId: outsider.id });
  await request(detail, 400, ownerToken, "PATCH", { projectId: other.id });
  await request(path + "?sort=bad", 400, memberToken);
  assert.equal((await request("/tasks/me", 200, memberToken)).length, 1);
  assert.equal((await request("/tasks/me?assigneeId=unassigned", 200, memberToken)).length, 0);
  assert.equal((await request(detail, 200, ownerToken, "PATCH", { title: "Release QA updated", description: "Details", deadline: "2030-01-01T12:00:00+07:00", priority: "LOW" })).deadline, "2030-01-01T05:00:00.000Z");
  assert.equal((await request(path + "?search=RELEASE&status=IN_PROGRESS&priority=LOW&sort=deadline", 200, memberToken)).length, 1);
  assert.equal((await request(path + "?search=missing", 200, memberToken)).length, 0);
  assert.equal((await request(path + "?sort=createdAt&direction=desc", 200, ownerToken)).length, 1);
  const dashboard = await request(`/projects/${project.id}/dashboard`, 200, memberToken);
  assert.equal(dashboard.totalTasks, 1);
  assert.equal(dashboard.completedTasks, 0);
  await request(`/projects/${project.id}/members/${member.id}`, 204, ownerToken, 'DELETE');
  await request(detail, 404, memberToken, "PATCH", { status: "DONE" });
  assert.equal((await request("/tasks/me", 200, memberToken)).length, 0);
  assert.equal((await request(detail, 200, ownerToken, "PATCH", { deadline: null, description: null, assigneeId: owner.id, status: "DONE" })).deadline, null);
  // Exercise assignment/removal overlap using the shared removal transaction order.
  for (let i = 0; i < 3; i++) {
    await prisma.task.update({ where: { id: task.id }, data: { assigneeId: null } });
    await request(`/projects/${project.id}/members`, 201, ownerToken, 'POST', { email: member.email });
    const [{ status }, removal] = await Promise.all([
      fetch(base + detail, { method: "PATCH", headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" }, body: JSON.stringify({ assigneeId: member.id }) }),
      fetch(base + `/projects/${project.id}/members/${member.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${ownerToken}` } }),
    ]);
    assert([200, 400].includes(status), `Unexpected concurrent assignment response: ${status}`);
    assert([204, 409].includes(removal.status), `Unexpected member removal response: ${removal.status}`);
    if (removal.status === 409) await request(`/projects/${project.id}/members/${member.id}`, 204, ownerToken, 'DELETE');
    assert.equal((await prisma.task.findUniqueOrThrow({ where: { id: task.id } })).assigneeId, null);
  }
  await request(detail, 204, ownerToken, "DELETE");
  await request(detail, 404, ownerToken);
  assert.equal(await prisma.task.count(), 0);
  if (process.env.TASKFLOW_BROWSER_TEST === "1") {
    const { verifyTaskBrowser } = await import("./taskBrowser.js");
    await verifyTaskBrowser(base, project.id, owner.email, password);
  }
  const tv2Database = 'taskflow_tv2_test_combined';
  run('psql', [...options, '-c', `CREATE DATABASE ${tv2Database}`]);
  const tv2Options = [...options];
  tv2Options[tv2Options.indexOf('-d') + 1] = tv2Database;
  for (const migration of ['20261203000000_baseline', '20261203000100_extend_project_membership', '20261207000000_task_description', '20261207000100_task_created_at']) {
    run('psql', [...tv2Options, '-f', `prisma/migrations/${migration}/migration.sql`]);
  }
  const tv2 = spawnSync(process.execPath, ['--test', 'test/tv2.integration.mjs'], {
    windowsHide: true, encoding: 'utf8', timeout: 60_000,
    env: { ...process.env, TASKFLOW_TV2_TEST_DATABASE_URL: `postgresql://taskflowqa@127.0.0.1:${port}/${tv2Database}` },
  });
  assert.equal(tv2.status, 0, tv2.error?.message ?? tv2.stdout + tv2.stderr);
  console.log('Member 2 original integration suite passed with the combined schema and application.');
  console.log(`${checks} HTTP assertions and 3 membership-removal overlaps passed on PostgreSQL.`);
} finally {
  if (server) await new Promise<void>(resolve => server!.close(() => resolve()));
  if (disconnect) await disconnect();
  if (existsSync(join(cluster, "postmaster.pid"))) run("pg_ctl", ["-D", cluster, "-w", "-t", "10", "-m", "fast", "stop"]);
  postgres.kill();
}
