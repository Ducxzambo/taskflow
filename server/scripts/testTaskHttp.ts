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
  for (const migration of ["20261203000000_baseline", "20261203000100_extend_project_membership", "20261207000000_task_description", "20261207000100_task_created_at", "20261207000200_task_collaboration", "20261207000300_task_attachments", "20261208000000_task_submissions_storage", "20261211000000_detailed_task_activity"]) {
    run("psql", [...options, "-f", `prisma/migrations/${migration}/migration.sql`]);
  }
  process.env.DATABASE_URL = `postgresql://taskflowqa@127.0.0.1:${port}/postgres`;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.FILE_STORAGE_ROOT = join(cluster, '..', 'objects');
  process.env.GEMINI_API_KEY = '';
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
  const attachments = detail + '/attachments';
  const pdf = Buffer.from('%PDF-1.7\n1 0 obj <<>> endobj\n%%EOF');
  async function upload(filename: string, status: number, token: string | undefined = ownerToken, body = pdf, type = 'application/pdf', target = attachments) {
    const response = await fetch(base + target + '?filename=' + encodeURIComponent(filename), {
      method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': type }, body,
    });
    assert.equal(response.status, status, `Upload ${filename}`); checks++;
    return (await response.json()).data;
  }
  await request(attachments, 401);
  await request(attachments, 404, outsideToken);
  await request(`/projects/${other.id}/tasks/${task.id}/attachments`, 404, ownerToken);
  await upload('unauthenticated.pdf', 401, '');
  await upload('outside.pdf', 404, outsideToken);
  await upload('../traversal.pdf', 400);
  await upload('header\r\n.pdf', 400);
  await upload('member-requirements.pdf', 403, memberToken);
  await upload('report.pdf', 400, ownerToken, Buffer.from('<script>bad</script>'));
  await upload('report.png', 400, ownerToken, pdf, 'image/png');
  await upload('report.svg', 415, ownerToken, pdf, 'image/svg+xml');
  await upload('empty.pdf', 400, ownerToken, Buffer.alloc(0));
  await upload('oversized.pdf', 413, ownerToken, Buffer.alloc(5 * 1024 * 1024 + 1));
  const document = await upload('tài liệu.pdf', 201);
  assert.equal(document.filename, 'tài liệu.pdf');
  assert.equal(document.size, pdf.length);
  assert.equal(document.uploaderId, owner.id);
  assert(!('data' in document));
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=', 'base64');
  const image = await upload('image.png', 201, ownerToken, png, 'image/png');
  await request(attachments + '/' + image.id, 204, ownerToken, 'DELETE');
  const attachmentList = await request(attachments, 200, ownerToken);
  assert.equal(attachmentList.items[0].canDelete, true);
  assert(!('data' in attachmentList.items[0]));
  const fileResponse = await fetch(base + attachments + '/' + document.id, { headers: { Authorization: `Bearer ${ownerToken}` } });
  assert.equal(fileResponse.status, 200); checks++;
  assert.equal(fileResponse.headers.get('content-type'), 'application/pdf');
  assert.equal(fileResponse.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(fileResponse.headers.get('cache-control'), 'private, no-store');
  assert(fileResponse.headers.get('content-disposition')?.includes("filename*=UTF-8''t%C3%A0i%20li%E1%BB%87u.pdf"));
  assert.deepEqual(Buffer.from(await fileResponse.arrayBuffer()), pdf);
  await request(attachments + '/' + document.id, 404, outsideToken);
  const ownerFile = await upload('owner.pdf', 201, ownerToken);
  assert.equal((await request(attachments, 200, memberToken)).items.find((item: { id: number }) => item.id === ownerFile.id).canDelete, false);
  await request(attachments + '/' + ownerFile.id, 403, memberToken, 'DELETE');
  await request(`/projects/${other.id}/tasks/${task.id}/attachments/${document.id}`, 404, ownerToken);
  const attachmentSibling = await request(path, 201, ownerToken, 'POST', { title: 'Attachment scope', priority: 'LOW' });
  await request(`${path}/${attachmentSibling.id}/attachments/${document.id}`, 404, ownerToken);
  await request(`${path}/${attachmentSibling.id}`, 204, ownerToken, 'DELETE');
  await request(attachments + '/' + ownerFile.id, 204, ownerToken, 'DELETE');
  const boundary = Buffer.alloc(5 * 1024 * 1024, 32); pdf.copy(boundary);
  const boundaryFile = await upload('boundary.pdf', 201, ownerToken, boundary);
  await request(attachments + '/' + boundaryFile.id, 204, ownerToken, 'DELETE');
  for (let i = 0; i < 8; i++) await upload('limit-' + i + '.pdf', 201);
  const concurrentUploads = await Promise.all(['race-a.pdf', 'race-b.pdf'].map(filename => fetch(base + attachments + '?filename=' + filename, {
    method: 'POST', headers: { Authorization: `Bearer ${ownerToken}`, 'Content-Type': 'application/pdf' }, body: pdf,
  })));
  assert.deepEqual(concurrentUploads.map(response => response.status).sort(), [201, 409]);
  for (const response of concurrentUploads) await response.arrayBuffer();
  checks += 2;
  assert.equal(await prisma.taskAttachment.count({ where: { taskId: task.id } }), 10);
  await upload('full.pdf', 409);
  const ownedAttachments = await request(attachments, 200, ownerToken);
  for (const item of ownedAttachments.items) if (item.id !== document.id) await request(attachments + '/' + item.id, 204, ownerToken, 'DELETE');
  await request(detail + '/comments', 401);
  await request(detail + '/comments', 404, outsideToken);
  await request(detail + '/activity', 404, outsideToken);
  await request(`/projects/${other.id}/tasks/${task.id}/comments`, 404, ownerToken);
  const comment = await request(detail + '/comments', 201, memberToken, 'POST', { body: '  Review this task  ' });
  assert.equal(comment.body, 'Review this task');
  assert.equal(comment.author.fullName, member.fullName);
  await request(detail + '/comments', 400, ownerToken, 'POST', { body: ' ' });
  await request(detail + '/comments', 400, ownerToken, 'POST', { body: 'x'.repeat(2001) });
  await request(detail + '/comments', 400, ownerToken, 'POST', { body: 'Attempt impersonation', authorId: owner.id });
  await request(detail + '/comments/' + comment.id, 403, ownerToken, 'PATCH', { body: 'Other author' });
  await request(detail + '/comments/' + comment.id, 403, ownerToken, 'DELETE');
  const edited = await request(detail + '/comments/' + comment.id, 200, memberToken, 'PATCH', { body: 'Updated by author' });
  assert(edited.editedAt);
  assert.equal(edited.body, 'Updated by author');
  const sibling = await request(path, 201, ownerToken, 'POST', { title: 'Sibling task', priority: 'LOW' });
  await request(`${path}/${sibling.id}/comments/${comment.id}`, 404, memberToken, 'DELETE');
  await request(`${path}/${sibling.id}`, 204, ownerToken, 'DELETE');
  for (let i = 0; i < 3; i++) await request(detail + '/comments', 201, ownerToken, 'POST', { body: 'Page ' + i });
  const commentPage = await request(detail + '/comments?limit=2', 200, memberToken);
  assert.equal(commentPage.items.length, 2);
  assert(commentPage.nextCursor);
  const olderComments = await request(detail + '/comments?limit=2&cursor=' + commentPage.nextCursor, 200, memberToken);
  assert.equal(olderComments.items.length, 2);
  assert(!olderComments.items.some((item: { id: number }) => commentPage.items.some((first: { id: number }) => first.id === item.id)));
  await request(detail + '/comments?limit=51', 400, memberToken);
  const initialInbox = await request('/notifications', 200, memberToken);
  assert.equal(initialInbox.unreadCount, 1);
  assert.equal(initialInbox.items[0].task.id, task.id);
  await request('/notifications/' + initialInbox.items[0].id + '/read', 404, outsideToken, 'PATCH');
  await request('/notifications/' + initialInbox.items[0].id + '/read', 204, memberToken, 'PATCH');
  await request('/notifications/' + initialInbox.items[0].id + '/read', 204, memberToken, 'PATCH');
  assert.equal((await request('/notifications', 200, memberToken)).unreadCount, 0);
  assert.equal((await request('/notifications?unread=true', 200, memberToken)).items.length, 0);
  assert.equal((await request('/notifications?unread=false', 200, memberToken)).items.length, 1);
  await request('/notifications?cursor=invalid', 400, memberToken);
  assert.equal((await request('/notifications', 200, outsideToken)).items.length, 0);
  const paginatedTasks = [];
  for (let i = 0; i < 3; i++) paginatedTasks.push(await request(path, 201, ownerToken, 'POST', { title: 'Notification page ' + i, priority: 'LOW', assigneeId: member.id }));
  const notificationPage = await request('/notifications?limit=2', 200, memberToken);
  assert.equal(notificationPage.items.length, 2);
  const olderNotifications = await request('/notifications?limit=2&cursor=' + notificationPage.nextCursor, 200, memberToken);
  assert.equal(olderNotifications.items.length, 2);
  assert(!olderNotifications.items.some((item: { id: number }) => notificationPage.items.some((first: { id: number }) => first.id === item.id)));
  for (const item of paginatedTasks) await request(`${path}/${item.id}`, 204, ownerToken, 'DELETE');
  await request(detail, 401, undefined, "PATCH", { status: "DONE" });
  await request(detail, 403, memberToken, "PATCH", { title: "Unauthorized" });
  await request(detail, 403, memberToken, "PATCH", { status: "DONE", priority: "LOW" });
  await request(detail, 404, outsideToken, "DELETE");
  await request(`/projects/${other.id}/tasks/${task.id}`, 404, ownerToken, "PATCH", { status: "DONE" });
  assert.equal((await request(detail, 200, memberToken, "PATCH", { status: "IN_PROGRESS" })).status, "IN_PROGRESS");
  const firstActivity = await request(detail + '/activity', 200, memberToken);
  assert.equal(firstActivity.items[0].eventType, 'TASK_UPDATED');
  assert.deepEqual(firstActivity.items[0].details.changes, [{ field: 'status', before: 'TODO', after: 'IN_PROGRESS' }]);
  assert.equal(firstActivity.items[0].actor.id, member.id);
  assert.equal((await request(detail + '/activity/', 200, memberToken)).items[0].eventType, 'TASK_UPDATED');
  const activityCountBeforeNoop = await prisma.taskActivity.count();
  await request(detail, 200, ownerToken, 'PATCH', { status: 'IN_PROGRESS', assigneeId: member.id });
  assert.equal(await prisma.taskActivity.count(), activityCountBeforeNoop);
  assert.equal(await prisma.notification.count(), 1);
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
  const activityPage = await request(detail + '/activity?limit=2', 200, memberToken);
  assert.equal(activityPage.items.length, 2);
  assert(activityPage.nextCursor);
  assert((await request(detail + '/activity?limit=2&cursor=' + activityPage.nextCursor, 200, memberToken)).items.length > 0);
  const beforeFailure = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
  const eventsBeforeFailure = await prisma.taskActivity.count();
  await prisma.$executeRawUnsafe("CREATE FUNCTION reject_demo_notification() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Simulated notification failure'; END $$");
  await prisma.$executeRawUnsafe('CREATE TRIGGER reject_demo_notification BEFORE INSERT ON notifications FOR EACH ROW EXECUTE FUNCTION reject_demo_notification()');
  try {
    await request(detail, 500, ownerToken, 'PATCH', { assigneeId: owner.id, priority: 'HIGH' });
    const unchanged = await prisma.task.findUniqueOrThrow({ where: { id: task.id } });
    assert.equal(unchanged.assigneeId, beforeFailure.assigneeId);
    assert.equal(unchanged.priority, beforeFailure.priority);
    assert.equal(await prisma.taskActivity.count(), eventsBeforeFailure);
  } finally {
    await prisma.$executeRawUnsafe('DROP TRIGGER reject_demo_notification ON notifications');
    await prisma.$executeRawUnsafe('DROP FUNCTION reject_demo_notification()');
  }
  const dashboard = await request(`/projects/${project.id}/dashboard`, 200, memberToken);
  assert.equal(dashboard.totalTasks, 1);
  assert.equal(dashboard.completedTasks, 0);
  await request(`/projects/${project.id}/members/${member.id}`, 204, ownerToken, 'DELETE');
  await request(detail, 404, memberToken, "PATCH", { status: "DONE" });
  await request(detail + '/comments/' + comment.id, 404, memberToken, 'PATCH', { body: 'Revoked' });
  await request(detail + '/comments', 404, memberToken);
  await request(detail + '/activity', 404, memberToken);
  await request(attachments, 404, memberToken);
  await request(attachments + '/' + document.id, 404, memberToken);
  await request(attachments + '/' + document.id, 404, memberToken, 'DELETE');
  await upload('revoked.pdf', 404, memberToken);
  const hiddenInbox = await request('/notifications', 200, memberToken);
  assert.equal(hiddenInbox.items.length, 0);
  assert.equal(hiddenInbox.unreadCount, 0);
  await request('/notifications/' + initialInbox.items[0].id + '/read', 404, memberToken, 'PATCH');
  const removalHistory = await request(detail + '/activity', 200, ownerToken);
  assert.equal(removalHistory.items[0].details.reason, 'MEMBERSHIP_REMOVED');
  assert.equal(removalHistory.items[0].details.changes[0].before.id, member.id);
  assert.equal(removalHistory.items[0].details.changes[0].after, null);
  assert.equal((await request("/tasks/me", 200, memberToken)).length, 0);
  assert.equal((await request(detail, 200, ownerToken, "PATCH", { deadline: null, description: null, assigneeId: owner.id, status: "IN_PROGRESS" })).deadline, null);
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
  assert.equal(await prisma.taskComment.count(), 0);
  assert.equal(await prisma.taskActivity.count(), 0);
  assert.equal(await prisma.notification.count(), 0);
  assert.equal(await prisma.taskAttachment.count(), 0);
  const { verifySubmissionHttp } = await import('./submissionHttp.js');
  await verifySubmissionHttp(prisma, base, request, ownerToken, memberToken, outsideToken, member.id, outsider.id);
  const { verifyActivityHttp } = await import('./activityHttp.js');
  await verifyActivityHttp(prisma, base, request, ownerToken, memberToken, outsideToken, member.id, owner.id);
  const { verifyTaskAiHttp, withTaskAiProviderMock } = await import('./taskAiHttp.js');
  await withTaskAiProviderMock(async (inputs) => {
    await verifyTaskAiHttp(prisma, base, request, inputs, {
      ownerToken: outsideToken, memberToken, outsiderToken: ownerToken, memberEmail: member.email, otherProjectId: project.id,
    });
    if (process.env.TASKFLOW_BROWSER_TEST === "1") {
      // The same isolated project owner also exercises the administrator UI copy.
      await prisma.user.update({ where: { id: owner.id }, data: { role: 'ADMIN' } });
      const { verifyTaskBrowser } = await import("./taskBrowser.js");
      await verifyTaskBrowser(base, project.id, owner.email, password);
    }
  });
  console.log(`${checks} task/collaboration/attachment HTTP checks and 3 membership-removal overlaps passed before the Member 2 suite.`);
  const tv2Database = 'taskflow_tv2_test_combined';
  run('psql', [...options, '-c', `CREATE DATABASE ${tv2Database}`]);
  const tv2Options = [...options];
  tv2Options[tv2Options.indexOf('-d') + 1] = tv2Database;
  for (const migration of ['20261203000000_baseline', '20261203000100_extend_project_membership', '20261207000000_task_description', '20261207000100_task_created_at', '20261207000200_task_collaboration', '20261207000300_task_attachments', '20261208000000_task_submissions_storage', '20261211000000_detailed_task_activity']) {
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
