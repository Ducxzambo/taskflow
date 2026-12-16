import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import type { Server } from "node:http";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { configureGoogleFixture, verifyGoogleHttp } from "./testGoogleHttp.js";
import { verifyEmailHttp } from "./testEmailVerificationHttp.js";
import { verifyPasswordRecoveryHttp } from "./testPasswordRecoveryHttp.js";
import { verifySecurityMailHttp } from "./testSecurityMailHttp.js";
import { createActionToken } from "../src/services/authActionToken.js";
import { browserHeaders, issuedCookie, issuedJwt } from "./sessionHttpFixture.js";
import { verifySessionCookieHttp } from "./testSessionCookieHttp.js";

// This script creates its own database and never loads application credentials.
const bin = process.env.POSTGRES_BIN ?? "C:/Program Files/PostgreSQL/19/bin";
const migrations = [
  "20261203000000_baseline",
  "20261203000100_extend_project_membership",
  "20261207000000_task_description",
  "20261207000100_task_created_at",
  "20261207000200_task_collaboration",
  "20261207000300_task_attachments",
  "20261208000000_task_submissions_storage",
  "20261208000000_user_profile",
  "20261208000100_auth_sessions",
  "20261208000200_google_sign_in",
  "20261208000300_email_verification",
  "20261211000000_detailed_task_activity",
];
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
async function browserOrigin() {
  if (process.env.TASKFLOW_BROWSER_TEST !== "1") return undefined;
  const browserProbe = createServer();
  await new Promise<void>(resolve => browserProbe.listen(0, "127.0.0.1", resolve));
  const address = browserProbe.address();
  assert(address && typeof address !== "string");
  await new Promise<void>(resolve => browserProbe.close(() => resolve()));
  return `http://127.0.0.1:${address.port}`;
}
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
  for (const migration of migrations) {
    run("psql", [...options, "-f", `prisma/migrations/${migration}/migration.sql`]);
  }
  process.env.DATABASE_URL = `postgresql://taskflowqa@127.0.0.1:${port}/postgres`;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.FILE_STORAGE_ROOT = join(cluster, "..", "objects");
  process.env.AI_PROVIDER = "gemini";
  process.env.GEMINI_API_KEY = "test-only-gemini-key";
  process.env.GEMINI_MODEL = "";
  process.env.EMAIL_TRANSPORT = "disabled";
  configureGoogleFixture(await browserOrigin());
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
  async function request(path: string, status: number, token?: string, method = "GET", body?: unknown, code?: string) {
    const response = await fetch(base + path, {
      method, headers: { ...browserHeaders(), ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.equal(response.status, status, `${method} ${path}`);
    checks++;
    if (status === 204) return undefined;
    const payload = await response.json();
    if (code !== undefined) assert.equal(payload.code, code, `${method} ${path} failure code`);
    if (path === "/auth/login" && status === 200) {
      assert(!Object.hasOwn(payload.data, "token"), "Browser login must not serialize the JWT");
      const setCookie = issuedCookie(response.headers);
      assert.match(setCookie, /; HttpOnly(?:;|$)/i);
      assert.match(setCookie, /; SameSite=Lax(?:;|$)/i);
      assert.match(setCookie, /; Path=\/(?:;|$)/i);
      assert.doesNotMatch(setCookie, /; Domain=/i);
      if (process.env.CLIENT_URL?.startsWith("https:")) {
        assert.match(setCookie, /^__Host-taskflow-session=/);
        assert.match(setCookie, /; Secure(?:;|$)/i);
      }
      const token = issuedJwt(response.headers);
      const payloadClaims = jwt.decode(token) as jwt.JwtPayload;
      assert.equal(Date.parse(payload.data.expiresAt), payloadClaims.exp! * 1000);
      assert.ok(Math.abs(payloadClaims.exp! - payloadClaims.iat! - 3600) <= 1);
      return { ...payload.data, token };
    }
    return payload.data;
  }
  const login = async (email: string) => (await request("/auth/login", 200, undefined, "POST", { email, password })).token as string;
  const ownerToken = await login(owner.email);
  let memberToken = await login(member.email);
  const outsideToken = await login(outsider.email);
  const project = await request('/projects', 201, ownerToken, 'POST', { name: 'Task QA' });
  const other = await request('/projects', 201, outsideToken, 'POST', { name: 'Other' });
  await request(`/projects/${project.id}/members`, 201, ownerToken, 'POST', { email: member.email });

  const qaAdmin = await prisma.user.create({ data: { fullName: "QA Admin", email: "admin@example.test", passwordHash, role: "ADMIN" } });
  const peerAdmin = await prisma.user.create({ data: { fullName: "Peer Admin", email: "peer-admin@example.test", passwordHash, role: "ADMIN" } });
  const legacyAdmin = await prisma.user.create({ data: { fullName: "Legacy Admin", email: "legacy-admin@example.test", passwordHash, role: "ADMIN", status: "LOCKED" } });
  const adminToken = await login(qaAdmin.email);
  const peerAdminToken = await login(peerAdmin.email);
  checks += await verifySessionCookieHttp(base, project.id, {
    owner: ownerToken, member: memberToken, outsider: outsideToken, admin: adminToken,
  }, owner.id);
  const adminProjectPath = `/admin/projects/${project.id}`;
  await request('/admin/users', 401);
  await request('/admin/users', 403, ownerToken);
  await request('/admin/projects', 403, ownerToken);
  await request(adminProjectPath, 403, ownerToken);
  await request(`/admin/users/${owner.id}/role`, 403, ownerToken, 'PATCH', { role: 'ADMIN' });
  await request(`/admin/users/${member.id}/status`, 403, ownerToken, 'PATCH', { status: 'LOCKED' });
  await request('/auth/register', 400, undefined, 'POST', { fullName: 'Invalid role', email: 'invalid-role@example.test', password, role: 'ADMIN' });
  await request(`/admin/users/${qaAdmin.id}/role`, 403, adminToken, 'PATCH', { role: 'USER' }, 'self-demotion');
  await request(`/admin/users/${qaAdmin.id}/status`, 403, adminToken, 'PATCH', { status: 'LOCKED' }, 'self-lock');
  await request(`/admin/users/${member.id}/role`, 400, adminToken, 'PATCH', { role: 'MANAGER' });

  const peerPath = `/admin/users/${peerAdmin.id}`;
  await request(peerPath + '/role', 403, adminToken, 'PATCH', { role: 'USER' }, 'admin-demotion');
  await request(peerPath + '/status', 403, adminToken, 'PATCH', { status: 'LOCKED' }, 'admin-lock');
  await request(peerPath + '/role', 400, adminToken, 'PATCH', { role: 'USER', status: 'LOCKED' });
  await Promise.all([
    request(peerPath + '/role', 403, adminToken, 'PATCH', { role: 'USER' }, 'admin-demotion'),
    request(peerPath + '/status', 403, adminToken, 'PATCH', { status: 'LOCKED' }, 'admin-lock'),
  ]);
  assert.deepEqual(await prisma.user.findUniqueOrThrow({ where: { id: peerAdmin.id }, select: { role: true, status: true } }), { role: 'ADMIN', status: 'ACTIVE' });
  assert.equal((await request(`/admin/users/${legacyAdmin.id}/status`, 200, adminToken, 'PATCH', { status: 'ACTIVE' })).status, 'ACTIVE');

  const memberAdminPath = `/admin/users/${member.id}`;
  assert.equal((await request(memberAdminPath + '/status', 200, adminToken, 'PATCH', { status: 'LOCKED' })).status, 'LOCKED');
  await request(memberAdminPath + '/role', 409, adminToken, 'PATCH', { role: 'ADMIN' }, 'locked-user-promotion');
  await request('/auth/me', 401, memberToken);
  assert.equal((await request(memberAdminPath + '/status', 200, adminToken, 'PATCH', { status: 'ACTIVE' })).status, 'ACTIVE');
  await request('/auth/me', 401, memberToken);
  memberToken = await login(member.email);
  assert.equal((await request('/auth/me', 200, memberToken)).role, 'USER');

  for (let index = 0; index < 3; index++) {
    const candidate = await prisma.user.create({ data: { fullName: `Race User ${index}`, email: `race-user-${index}@example.test`, passwordHash } });
    const candidatePath = `${base}/admin/users/${candidate.id}`;
    const [lock, promote] = await Promise.all([
      fetch(candidatePath + '/status', { method: 'PATCH', headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ status: 'LOCKED' }) }),
      fetch(candidatePath + '/role', { method: 'PATCH', headers: { Authorization: `Bearer ${peerAdminToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'ADMIN' }) }),
    ]);
    const current = await prisma.user.findUniqueOrThrow({ where: { id: candidate.id }, select: { role: true, status: true } });
    if (lock.status === 200) {
      assert.equal(promote.status, 409);
      assert.deepEqual(current, { role: 'USER', status: 'LOCKED' });
    } else {
      assert([403, 409].includes(lock.status));
      assert.equal(promote.status, 200);
      assert.deepEqual(current, { role: 'ADMIN', status: 'ACTIVE' });
    }
    await Promise.all([lock.json(), promote.json()]);
    checks += 2;
  }

  await request(adminProjectPath, 404, adminToken, 'DELETE');
  await request(`/projects/${project.id}`, 404, adminToken, 'DELETE');
  assert.equal((await request(adminProjectPath, 200, adminToken)).id, project.id);

  const profilePath = '/users/me';
  const privateFields = ['phoneNumber', 'jobTitle', 'bio', 'passwordHash', 'emailVerifiedAt'];
  await request(profilePath, 401);
  await request(profilePath, 401, undefined, 'PATCH', { fullName: 'Unauthorized' });
  const initialProfile = await request(profilePath, 200, ownerToken);
  assert.deepEqual([initialProfile.phoneNumber, initialProfile.jobTitle, initialProfile.bio], [null, null, null]);
  assert(!Object.hasOwn(initialProfile, 'passwordHash'));
  assert.equal(initialProfile.emailVerifiedAt, null);
  const patchedProfile = await request(profilePath, 200, ownerToken, 'PATCH', {
    phoneNumber: ' +84 (912) 345-678 ', jobTitle: ' Project Coordinator ', bio: ' First line\nSecond line ',
  });
  assert.deepEqual([patchedProfile.phoneNumber, patchedProfile.jobTitle, patchedProfile.bio], ['+84912345678', 'Project Coordinator', 'First line\nSecond line']);
  assert.deepEqual(await request(profilePath, 200, ownerToken), patchedProfile);
  assert.equal((await request(`${profilePath}?id=${owner.id}`, 200, memberToken)).id, member.id);
  assert.equal((await request(profilePath, 200, memberToken)).phoneNumber, null);
  await request(`/users/${owner.id}`, 404, memberToken);
  for (const payload of [
    {}, { phoneNumber: 'abc' }, { phoneNumber: ' '.repeat(2) }, { jobTitle: 'a'.repeat(81) }, { jobTitle: 'a\nb' },
    { bio: 'a'.repeat(301) }, { bio: 'invalid\u0000' }, { fullName: null }, { fullName: '  ' }, { id: member.id },
    { email: 'changed@example.test' }, { fullName: 'Forbidden update', role: 'ADMIN' }, { status: 'LOCKED' },
  ]) {
    await request(profilePath, 400, ownerToken, 'PATCH', payload);
  }
  assert.deepEqual(await request(profilePath, 200, ownerToken), patchedProfile);
  for (const [body, fields] of [
    [{ fullName: " ", phoneNumber: "abc", jobTitle: "a\nb", bio: "a".repeat(301), unexpected: "private" },
      ["fullName", "phoneNumber", "jobTitle", "bio"]],
    [{ phoneNumber: "123" }, ["phoneNumber"]],
    [{ role: "ADMIN" }, undefined],
  ] as const) {
    const response = await fetch(base + profilePath, {
      method: "PATCH", headers: { Authorization: `Bearer ${ownerToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      success: false, message: "Invalid profile data", ...(fields ? { fields } : {}),
    });
    checks++;
  }
  const account = await request('/auth/me', 200, ownerToken);
  const adminSearch = await request('/admin/users?q=owner%40example.test', 200, adminToken);
  const memberList = await request(`/projects/${project.id}/members`, 200, memberToken);
  for (const view of [account, adminSearch.users[0], memberList.find((entry: { userId: number }) => entry.userId === owner.id)]) {
    assert(view);
    assert(privateFields.every((field) => !Object.hasOwn(view, field)));
  }
  const nameOnly = await request(profilePath, 200, ownerToken, 'PATCH', { fullName: 'Owner QA' });
  assert.equal(nameOnly.fullName, 'Owner QA');
  assert.equal(nameOnly.jobTitle, 'Project Coordinator');
  const clearedProfile = await request(profilePath, 200, ownerToken, 'PATCH', { phoneNumber: null, bio: null });
  assert.deepEqual([clearedProfile.phoneNumber, clearedProfile.jobTitle, clearedProfile.bio], [null, 'Project Coordinator', null]);

  // The data-access functions also fail closed if the earlier HTTP guard no longer reflects the actor's state.
  const { getAdminProject, listAdminProjects } = await import('../src/services/adminProjectService.js');
  await prisma.user.update({ where: { id: qaAdmin.id }, data: { role: 'USER' } });
  assert.deepEqual(await listAdminProjects(qaAdmin.id, { page: 1 }), { outcome: 'forbidden' });
  assert.deepEqual(await getAdminProject(qaAdmin.id, project.id), { outcome: 'forbidden' });
  await request(adminProjectPath, 403, adminToken);
  await request('/admin/users', 403, adminToken);
  await prisma.user.update({ where: { id: qaAdmin.id }, data: { status: 'LOCKED' } });
  assert.deepEqual(await listAdminProjects(qaAdmin.id, { page: 1 }), { outcome: 'unauthenticated' });
  assert.deepEqual(await getAdminProject(qaAdmin.id, project.id), { outcome: 'unauthenticated' });
  await request(adminProjectPath, 401, adminToken);
  await request(profilePath, 401, adminToken);
  await request(profilePath, 401, adminToken, 'PATCH', { fullName: 'Locked user' });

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
  const sessionsPath = '/auth/sessions';
  const { issueAuthSession } = await import('../src/services/authSessionService.js');
  const { replacePasswordAndRevokeSessions } = await import('../src/services/userService.js');
  const ownerSessions = await request(sessionsPath, 200, ownerToken);
  assert.equal(ownerSessions.length, 1);
  assert.deepEqual(Object.keys(ownerSessions[0]).sort(), ['createdAt', 'current', 'expiresAt', 'id']);
  const ownerClaims = jwt.decode(ownerToken);
  assert(ownerClaims && typeof ownerClaims === 'object' && ownerClaims.exp);
  assert.equal(ownerSessions[0].current, true);
  assert.equal(ownerSessions[0].id, ownerClaims.sid);
  assert.equal(Date.parse(ownerSessions[0].expiresAt), ownerClaims.exp * 1000);

  await request(sessionsPath, 401);
  await request(sessionsPath, 401, undefined, 'DELETE');
  await request(sessionsPath + '/invalid', 400, ownerToken, 'DELETE');
  await request(sessionsPath + '/' + ownerSessions[0].id, 404, outsideToken, 'DELETE');
  await request(`/projects/${project.id}`, 200, ownerToken);
  const foreignClaim = jwt.sign({ sid: ownerClaims.sid }, process.env.JWT_SECRET, { subject: String(outsider.id), expiresIn: '1h' });
  const legacyJwt = jwt.sign({}, process.env.JWT_SECRET, { subject: String(owner.id), expiresIn: '1h' });
  const expiredJwt = jwt.sign({ sid: ownerClaims.sid }, process.env.JWT_SECRET, { subject: String(owner.id), expiresIn: -1 });
  for (const rejected of [foreignClaim, legacyJwt, expiredJwt]) await request('/auth/me', 401, rejected);

  const sessionOwner = await prisma.user.create({ data: { fullName: 'Session QA', email: 'session-qa@example.test', passwordHash } });
  async function issueForSessionOwner() {
    const issued = await issueAuthSession(sessionOwner.id);
    assert(issued);
    return issued.token;
  }
  const listedSession = await issueForSessionOwner();
  const otherSession = await issueForSessionOwner();
  const staleSession = await issueForSessionOwner();
  let sessions = await request(sessionsPath, 200, listedSession);
  assert.equal(sessions.length, 3);
  assert.equal(sessions.filter((session: { current: boolean }) => session.current).length, 1);
  const staleClaim = jwt.decode(staleSession);
  assert(staleClaim && typeof staleClaim === 'object');
  await prisma.authSession.update({ where: { id: staleClaim.sid }, data: { expiresAt: new Date(0) } });
  await request('/auth/me', 401, staleSession);
  sessions = await request(sessionsPath, 200, listedSession);
  assert.equal(sessions.length, 2);
  const targetSession = sessions.find((session: { current: boolean }) => !session.current);
  await request(`${sessionsPath}/${targetSession.id}`, 204, listedSession, 'DELETE');
  await request(`${sessionsPath}/${targetSession.id}`, 204, listedSession, 'DELETE');
  await request('/auth/me', 401, otherSession);
  await request('/auth/me', 200, listedSession);
  await request('/auth/logout', 204, listedSession, 'POST');
  await request('/auth/me', 401, listedSession);

  const currentSession = await issueForSessionOwner();
  const remainingSession = await issueForSessionOwner();
  const currentSessionId = (await request(sessionsPath, 200, currentSession)).find((session: { current: boolean }) => session.current).id;
  await request(`${sessionsPath}/${currentSessionId}`, 204, currentSession, 'DELETE');
  await request('/auth/me', 401, currentSession);
  const allDevicesSecond = await issueForSessionOwner();
  await request(sessionsPath, 204, remainingSession, 'DELETE');
  await request('/auth/me', 401, remainingSession);
  await request('/auth/me', 401, allDevicesSecond);
  await request('/auth/me', 200, outsideToken);

  const passwordSession = await issueForSessionOwner();
  const secondPasswordSession = await issueForSessionOwner();
  const nextPassword = randomBytes(16).toString('hex');
  const [competingLogin] = await Promise.all([
    issueAuthSession(sessionOwner.id, passwordHash),
    request('/users/me/password', 204, passwordSession, 'PATCH', { currentPassword: password, newPassword: nextPassword }),
  ]);
  await request('/auth/me', 401, passwordSession);
  await request('/auth/me', 401, secondPasswordSession);
  if (competingLogin) await request('/auth/me', 401, competingLogin.token);
  const replacementSession = (await request('/auth/login', 200, undefined, 'POST', { email: sessionOwner.email, password: nextPassword })).token;
  const stored = await prisma.user.findUniqueOrThrow({ where: { id: sessionOwner.id }, select: { passwordHash: true } });
  assert(stored.passwordHash);
  assert(await prisma.$transaction((transaction) => replacePasswordAndRevokeSessions(transaction, sessionOwner.id, stored.passwordHash, passwordHash)));
  await request('/auth/me', 401, replacementSession);

  const beforeLock = await issueForSessionOwner();
  const sessionOwnerStatus = `/admin/users/${sessionOwner.id}/status`;
  const [competingSession] = await Promise.all([
    issueAuthSession(sessionOwner.id, passwordHash),
    request(sessionOwnerStatus, 200, peerAdminToken, 'PATCH', { status: 'LOCKED' }),
  ]);
  await request('/auth/me', 401, beforeLock);
  await request(sessionOwnerStatus, 200, peerAdminToken, 'PATCH', { status: 'ACTIVE' });
  await request('/auth/me', 401, beforeLock);
  if (competingSession) await request('/auth/me', 401, competingSession.token);
  checks += await verifyGoogleHttp(base, prisma, peerAdminToken);
  checks += await verifyEmailHttp(app, prisma, peerAdminToken);
  checks += await verifyPasswordRecoveryHttp(app, base, prisma, peerAdminToken);
  checks += await verifySecurityMailHttp(app, prisma);

  const { verifyTaskAiHttp, withTaskAiProviderMock } = await import("./taskAiHttp.js");
  await withTaskAiProviderMock(async (inputs) => {
    await verifyTaskAiHttp(prisma, base, request, inputs, {
      ownerToken: outsideToken, memberToken, outsiderToken: ownerToken, memberEmail: member.email, otherProjectId: project.id,
    });
    if (process.env.TASKFLOW_BROWSER_TEST === "1") {
      const { verifyTaskBrowser } = await import("./taskBrowser.js");
      const browserUser = await prisma.user.create({ data: { fullName: "Admin UI Target", email: "admin-ui-target@example.test", passwordHash } });
      const googleBrowserUser = await prisma.user.create({ data: {
        fullName: "Google UI Target", email: "google-ui-target@example.test", googleSubject: "qa-browser-google-user", emailVerifiedAt: new Date(),
      } });
      const googleBrowserSession = await issueAuthSession(googleBrowserUser.id);
      assert(googleBrowserSession);
      const passwordChangeUser = await prisma.user.create({ data: {
        fullName: "Browser Password Change", email: "browser-password-change@example.test", passwordHash,
        emailVerifiedAt: new Date(),
      } });
      const passwordChangeSession = await issueAuthSession(passwordChangeUser.id);
      assert(passwordChangeSession);
      const browserNewPassword = "browser-authenticated-new-password";
      const browserRecovery = await prisma.user.create({ data: {
        fullName: "Browser Recovery", email: "browser-recovery@example.test", passwordHash, emailVerifiedAt: new Date(),
      } });
      const expired = createActionToken("PASSWORD_RESET");
      await prisma.authActionToken.create({ data: {
        purpose: "PASSWORD_RESET", userId: browserRecovery.id, digest: expired.digest, email: browserRecovery.email,
        createdAt: new Date(Date.now() - 90 * 60_000), expiresAt: new Date(0),
      } });
      const { emailService } = await import("../src/config/email.js");
      const originalSend = emailService.send;
      const mailbox = new Map<string, string>();
      const passwordChangeNotices: string[] = [];
      emailService.send = async ({ to, template }) => {
        if (template.kind === "verify-email" || template.kind === "reset-password") mailbox.set(`${template.kind}:${to}`, template.token);
        if (template.kind === "password-changed") passwordChangeNotices.push(to);
        return "accepted";
      };
      try {
        await verifyTaskBrowser(base, project.id, owner.email, password, {
          adminEmail: peerAdmin.email,
          protectedEmail: legacyAdmin.email,
          targetEmail: browserUser.email,
          promoteTarget: async () => {
            assert.equal((await request(`/admin/users/${browserUser.id}/role`, 200, peerAdminToken, 'PATCH', { role: 'ADMIN' })).role, 'ADMIN');
          },
        }, googleBrowserSession, {
          token: (kind, email) => mailbox.get(`${kind}:${email}`),
          recoveryEmail: browserRecovery.email,
          expiredResetToken: expired.token,
        }, {
          token: passwordChangeSession.token,
          newPassword: browserNewPassword,
        });
        const changed = await prisma.user.findUniqueOrThrow({ where: { id: passwordChangeUser.id }, select: { passwordHash: true } });
        assert(changed.passwordHash && await bcrypt.compare(browserNewPassword, changed.passwordHash));
        assert.deepEqual(passwordChangeNotices, [passwordChangeUser.email]);
        await request('/auth/me', 401, passwordChangeSession.token);
      } finally {
        emailService.send = originalSend;
      }
    }
  });
  console.log(`${checks} HTTP checks and 3 membership-removal overlaps passed before the Member 2 suite.`);
  const tv2Database = 'taskflow_tv2_test_combined';
  run('psql', [...options, '-c', `CREATE DATABASE ${tv2Database}`]);
  const tv2Options = [...options];
  tv2Options[tv2Options.indexOf('-d') + 1] = tv2Database;
  for (const migration of migrations) {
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
