import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';

const databaseUrl = new URL(process.env.TASKFLOW_TV2_TEST_DATABASE_URL ?? 'postgresql://127.0.0.1/unset');
assert.match(databaseUrl.pathname, /^\/taskflow_tv2_test_[a-z0-9_]+$/);
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(databaseUrl.hostname), 'Use a disposable local PostgreSQL database.');
process.env.DATABASE_URL = databaseUrl.href;
process.env.JWT_SECRET = randomBytes(32).toString('hex');
process.env.EMAIL_TRANSPORT = 'disabled';

const { prisma } = await import('../dist/config/database.js');
const { app } = await import('../dist/app.js');
const { emailService } = await import('../dist/config/email.js');

test('TV1 login authenticates TV2 routes and enforces project boundaries', async () => {
  let server;
  const originalSend = emailService.send;
  const verificationLinks = new Map();
  emailService.send = async ({ to, template }) => {
    if (template.kind === 'verify-email') verificationLinks.set(to, template.token);
    return 'accepted';
  };
  try {
    const [users, projects, tasks] = await Promise.all([
      prisma.user.count(), prisma.project.count(), prisma.task.count(),
    ]);
    assert.deepEqual([users, projects, tasks], [0, 0, 0], 'The test database must be empty.');

    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const api = 'http://127.0.0.1:' + server.address().port + '/api';

    async function call(path, status, { token, method = 'GET', body } = {}) {
      const response = await fetch(api + path, {
        method,
        signal: AbortSignal.timeout(8000),
        headers: {
          Origin: process.env.CLIENT_URL ?? 'http://localhost:5173',
          'X-TaskFlow-Request': '1',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const json = response.status === 204 ? null : await response.json();
      assert.equal(response.status, status, method + ' ' + path + (json?.message ? ' ' + json.message : ''));
      if (path === '/auth/login' && status === 200) {
        const cookie = response.headers.getSetCookie().find(value => /^(?:__Host-)?taskflow-session=ey/.test(value));
        assert(cookie, 'Login must issue a session cookie');
        return { ...json.data, token: cookie.match(/^[^=]+=([^;]+)/)[1] };
      }
      return json?.data;
    }

    async function signIn(fullName, email) {
      const password = randomBytes(18).toString('base64url');
      await call('/auth/register', 202, { method: 'POST', body: { email } });
      const token = verificationLinks.get(email);
      assert.ok(token, 'The disposable verification mailbox must contain a link');
      await call('/auth/email-verification/confirm', 204, { method: 'POST', body: { token, fullName, password } });
      const session = await call('/auth/login', 200, { method: 'POST', body: { email, password } });
      assert.equal(session.user.email, email);
      assert.ok(!Object.hasOwn(session.user, 'passwordHash'));
      return session;
    }

    await call('/health', 200);
    await call('/projects', 401);
    await call('/dashboard', 401);
    const owner = await signIn('Atlas Owner', 'owner@tv2.test');
    const member = await signIn('Project Member', 'member@tv2.test');
    const outsider = await signIn('Other Owner', 'other@tv2.test');
    assert.equal((await call('/auth/me', 200, owner)).id, owner.user.id);
    await call('/projects/not-a-number', 400, owner);
    await call('/projects', 400, { ...owner, method: 'POST', body: { name: '   ' } });

    const atlas = await call('/projects', 201, {
      ...owner, method: 'POST', body: { name: 'Project Atlas', description: 'Original scope' },
    });
    const archive = await call('/projects', 201, {
      ...owner, method: 'POST', body: { name: 'Archive', status: 'ARCHIVED' },
    });
    const privateProject = await call('/projects', 201, {
      ...outsider, method: 'POST', body: { name: 'Atlas Private' },
    });
    assert.equal(atlas.memberCount, 1);
    assert.equal(atlas.isOwner, true);
    assert.equal(atlas.status, 'ACTIVE');
    assert.deepEqual((await call('/projects?sort=name&direction=asc', 200, owner)).map(({ id }) => id), [archive.id, atlas.id]);
    assert.deepEqual((await call('/projects?search=Atlas&status=ACTIVE', 200, owner)).map(({ id }) => id), [atlas.id]);
    assert.equal((await call('/projects/' + archive.id + '/dashboard', 200, owner)).progress, 0);

    const path = '/projects/' + atlas.id;
    const membersPath = path + '/members';
    await call(path, 404, outsider);
    await call(path, 404, member);
    await call(membersPath, 404, outsider);
    await call(membersPath, 404, { ...outsider, method: 'POST', body: { email: member.user.email } });
    await call(membersPath, 201, { ...owner, method: 'POST', body: { email: ' MEMBER@tv2.test ' } });
    await call(membersPath, 409, { ...owner, method: 'POST', body: { email: member.user.email } });
    assert.deepEqual((await call(membersPath, 200, member)).map(({ userId, isOwner }) => [userId, isOwner]),
      [[owner.user.id, true], [member.user.id, false]]);
    assert.equal((await call(path, 200, member)).isOwner, false);
    await call(path, 404, { ...member, method: 'PUT', body: { name: 'Forbidden' } });
    await call(path, 404, { ...member, method: 'DELETE' });
    await call(membersPath + '/' + member.user.id, 404, { ...member, method: 'DELETE' });
    const update = await call(path, 200, { ...owner, method: 'PUT', body: { status: 'COMPLETED' } });
    assert.equal(update.description, 'Original scope');
    assert.equal(update.status, 'COMPLETED');

    const prior = new Date(Date.now() - 86_400_000);
    const next = new Date(Date.now() + 86_400_000);
    const assigned = await prisma.task.create({
      data: { projectId: atlas.id, assigneeId: member.user.id, title: 'Upcoming', status: 'TODO', priority: 'HIGH', deadline: next },
    });
    const privateTask = await prisma.task.create({
      data: { projectId: privateProject.id, assigneeId: outsider.user.id, title: 'Private', status: 'DONE', priority: 'LOW' },
    });
    await prisma.task.createMany({ data: [
      { projectId: atlas.id, title: 'Complete', status: 'DONE', priority: 'LOW', deadline: prior },
      { projectId: atlas.id, title: 'Late', status: 'IN_PROGRESS', priority: 'HIGH', deadline: prior },
    ] });
    const stats = await call(path + '/dashboard', 200, member);
    assert.deepEqual([stats.totalTasks, stats.completedTasks, stats.incompleteTasks, stats.overdueTasks, stats.progress],
      [3, 1, 2, 1, 33]);
    assert.deepEqual(stats.upcomingTasks.map(({ id }) => id), [assigned.id]);
    assert.ok(stats.recentTasks.every(({ id }) => id !== privateTask.id));
    assert.equal((await call('/dashboard', 200, owner)).totalTasks, 3);
    await call(path + '/dashboard', 404, outsider);

    await call(membersPath + '/' + owner.user.id, 400, { ...owner, method: 'DELETE' });
    await call(membersPath + '/' + member.user.id, 204, { ...owner, method: 'DELETE' });
    assert.equal((await prisma.task.findUniqueOrThrow({ where: { id: assigned.id } })).assigneeId, null);
    assert.equal((await prisma.task.findUniqueOrThrow({ where: { id: privateTask.id } })).assigneeId, outsider.user.id);
    await call(path, 404, member);

    await call('/admin/projects/' + atlas.id, 403, outsider);
    await prisma.user.update({ where: { id: outsider.user.id }, data: { role: 'ADMIN' } });
    await call(path, 404, outsider);
    await call(path, 404, { ...outsider, method: 'DELETE' });
    const adminProjects = await call('/admin/projects?q=atlas&page=1', 200, outsider);
    assert.deepEqual(adminProjects.projects.map(({ id }) => id), [privateProject.id, atlas.id]);
    assert.equal(adminProjects.stats.totalProjects, 3);
    assert.equal((await call('/admin/projects/' + atlas.id, 200, outsider)).owner.id, owner.user.id);
    await call('/admin/projects?page=0', 400, outsider);
    await call('/admin/projects/invalid', 400, outsider);
    await call('/admin/projects/' + privateProject.id, 404, { ...outsider, method: 'DELETE' });
    await call(path, 204, { ...owner, method: 'DELETE' });
    assert.equal(await prisma.task.count({ where: { projectId: atlas.id } }), 0);
    assert.equal(await prisma.projectMember.count({ where: { projectId: atlas.id } }), 0);
    const archiveTask = await prisma.task.create({ data: { projectId: archive.id, title: 'Cascade collaboration', status: 'IN_REVIEW', priority: 'LOW' } });
    await prisma.taskComment.create({ data: { taskId: archiveTask.id, authorId: owner.user.id, body: 'Remove with task' } });
    await prisma.taskActivity.create({ data: { taskId: archiveTask.id, actorId: owner.user.id, field: 'status', oldValue: 'TODO', newValue: 'IN_REVIEW' } });
    await prisma.notification.create({ data: { taskId: archiveTask.id, actorId: owner.user.id, recipientId: owner.user.id } });
    const fileBytes = Buffer.from('%PDF-1.7\n%%EOF');
    const { privateFileStore } = await import('../dist/services/fileStore.js');
    const stored = await privateFileStore().put(fileBytes);
    await prisma.taskAttachment.create({ data: { taskId: archiveTask.id, uploaderId: owner.user.id, filename: 'cascade.pdf', contentType: 'application/pdf', size: fileBytes.length, ...stored } });
    const archiveAdminPath = '/admin/projects/' + archive.id;
    await call(archiveAdminPath, 404, { ...outsider, method: 'DELETE' });
    const archiveAdminDetail = await call(archiveAdminPath, 200, outsider);
    assert.equal(archiveAdminDetail.taskCount, 1);
    assert.equal(archiveAdminDetail.taskStats.inReview, 1);
    assert.equal(archiveAdminDetail.recentTasks[0].status, 'IN_REVIEW');
    assert.equal(await prisma.taskAttachment.count({ where: { taskId: archiveTask.id } }), 1);
    await call('/projects/' + archive.id, 204, { ...owner, method: 'DELETE' });
    await call(archiveAdminPath, 404, outsider);
    assert.equal(await prisma.taskComment.count(), 0);
    assert.equal(await prisma.taskActivity.count(), 0);
    assert.equal(await prisma.notification.count(), 0);
    assert.equal(await prisma.taskAttachment.count(), 0);
    const { drainFileDeletionJobs } = await import('../dist/services/fileMaintenance.js');
    assert.equal(await prisma.fileDeletionJob.count(), 1);
    await drainFileDeletionJobs();
    assert.equal(await prisma.fileDeletionJob.count(), 0);
    await assert.rejects(privateFileStore().read(stored.storageKey, fileBytes.length, stored.sha256));
    assert.equal((await call('/projects/' + privateProject.id, 200, outsider)).isOwner, true);
    await call('/projects/' + privateProject.id, 204, { ...outsider, method: 'DELETE' });

    const adminUsers = await call('/admin/users?q=' + encodeURIComponent(member.user.email), 200, outsider);
    assert.deepEqual(adminUsers.users.map(({ id }) => id), [member.user.id]);
    const memberAdminPath = '/admin/users/' + member.user.id;
    await call('/auth/logout', 204, { ...owner, method: 'POST' });
    await call('/auth/me', 401, owner);
    assert.equal((await call(memberAdminPath + '/status', 200, { ...outsider, method: 'PATCH', body: { status: 'LOCKED' } })).status, 'LOCKED');
    await call('/projects', 401, member);
    assert.equal((await call(memberAdminPath + '/status', 200, { ...outsider, method: 'PATCH', body: { status: 'ACTIVE' } })).status, 'ACTIVE');
    await call('/auth/me', 401, member);
    assert.equal((await call(memberAdminPath + '/role', 200, { ...outsider, method: 'PATCH', body: { role: 'ADMIN' } })).role, 'ADMIN');
    await call(memberAdminPath + '/role', 403, { ...outsider, method: 'PATCH', body: { role: 'USER' } });
  } finally {
    emailService.send = originalSend;
    if (server) await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }
});
