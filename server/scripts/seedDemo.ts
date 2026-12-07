import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { parse } from 'dotenv';
import { z } from 'zod';
import { PrismaClient, type Priority, type TaskStatus } from '@prisma/client';

const root = fileURLToPath(new URL('../', import.meta.url));
const credentialsPath = join(root, '.env.demo.local');
const manifestPath = join(root, 'work/demo-data.json');
let url: URL;
try { url = new URL(process.env.DATABASE_URL ?? ''); }
catch { throw new Error('Configure a valid DATABASE_URL before running the demo seed.'); }
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
  throw new Error('Demo seeding requires a local PostgreSQL database.');
}

const accounts = [
  { key: 'admin', fullName: 'Demo Administrator', role: 'ADMIN', status: 'ACTIVE' },
  { key: 'admin2', fullName: 'Demo Backup Administrator', role: 'ADMIN', status: 'ACTIVE' },
  { key: 'alice', fullName: 'Demo Alice Owner', role: 'USER', status: 'ACTIVE' },
  { key: 'bob', fullName: 'Demo Bob Owner', role: 'USER', status: 'ACTIVE' },
  { key: 'member', fullName: 'Demo Minh Member', role: 'USER', status: 'ACTIVE' },
  { key: 'shared', fullName: 'Demo Linh Shared Member', role: 'USER', status: 'ACTIVE' },
  { key: 'outsider', fullName: 'Demo Outside User', role: 'USER', status: 'ACTIVE' },
  { key: 'locked', fullName: 'Demo Locked User', role: 'USER', status: 'LOCKED' },
] as const;
type AccountKey = typeof accounts[number]['key'];
const projects = [
  { key: 'website', name: '[Demo] Website Launch', owner: 'alice', status: 'ACTIVE', members: ['member', 'shared', 'locked'] },
  { key: 'mobile', name: '[Demo] Mobile Application', owner: 'bob', status: 'ACTIVE', members: ['shared'] },
  { key: 'complete', name: '[Demo] Completed Release', owner: 'alice', status: 'COMPLETED', members: ['member'] },
  { key: 'archive', name: '[Demo] Archived Research', owner: 'alice', status: 'ARCHIVED', members: [] },
  { key: 'empty', name: '[Demo] Empty Project', owner: 'alice', status: 'ACTIVE', members: ['member'] },
  { key: 'sandbox', name: '[Demo] Delete Sandbox', owner: 'alice', status: 'ACTIVE', members: ['shared'] },
] as const;
type ProjectKey = typeof projects[number]['key'];
type DemoTask = { key: string; project: ProjectKey; title: string; status: TaskStatus; priority: Priority; day: number | null; assignee?: AccountKey; legacy?: boolean };
const tasks: DemoTask[] = [
  { key: 'requirements', project: 'website', title: 'Review launch requirements', status: 'DONE', priority: 'HIGH', day: -7, assignee: 'alice' },
  { key: 'accessibility', project: 'website', title: 'Audit keyboard accessibility', status: 'IN_PROGRESS', priority: 'HIGH', day: -2, assignee: 'member' },
  { key: 'design', project: 'website', title: 'Approve page designs', status: 'TODO', priority: 'MEDIUM', day: 2, assignee: 'alice' },
  { key: 'api', project: 'website', title: 'Connect project task API', status: 'IN_PROGRESS', priority: 'HIGH', day: 3, assignee: 'shared' },
  { key: 'copy', project: 'website', title: 'Write landing page copy', status: 'TODO', priority: 'LOW', day: null },
  { key: 'security', project: 'website', title: 'Review project permissions', status: 'DONE', priority: 'MEDIUM', day: -3, assignee: 'member' },
  { key: 'responsive', project: 'website', title: 'Check responsive task layouts', status: 'TODO', priority: 'HIGH', day: -1, assignee: 'shared' },
  { key: 'regression', project: 'website', title: 'Run regression test checklist', status: 'TODO', priority: 'MEDIUM', day: 7, assignee: 'member' },
  { key: 'analytics', project: 'website', title: 'Configure analytics events', status: 'IN_PROGRESS', priority: 'LOW', day: null, assignee: 'alice' },
  { key: 'handoff', project: 'website', title: 'Prepare release handoff', status: 'DONE', priority: 'LOW', day: -1 },
  { key: 'legacy', project: 'website', title: 'Review legacy task without creation date', status: 'TODO', priority: 'LOW', day: null, legacy: true },
  { key: 'equaldeadline', project: 'website', title: 'Verify deadline sorting tie', status: 'TODO', priority: 'MEDIUM', day: 2, assignee: 'member' },
  { key: 'mobilelogin', project: 'mobile', title: 'Build mobile sign-in flow', status: 'DONE', priority: 'HIGH', day: -4, assignee: 'bob' },
  { key: 'mobilelist', project: 'mobile', title: 'Build mobile task list', status: 'IN_PROGRESS', priority: 'MEDIUM', day: 4, assignee: 'shared' },
  { key: 'mobileqa', project: 'mobile', title: 'Review mobile release checklist', status: 'TODO', priority: 'HIGH', day: -1, assignee: 'bob' },
  { key: 'mobilenotes', project: 'mobile', title: 'Draft mobile release notes', status: 'TODO', priority: 'LOW', day: null },
  { key: 'completed1', project: 'complete', title: 'Finish acceptance checks', status: 'DONE', priority: 'HIGH', day: -5, assignee: 'alice' },
  { key: 'completed2', project: 'complete', title: 'Publish release documentation', status: 'DONE', priority: 'LOW', day: -3, assignee: 'member' },
  { key: 'completed3', project: 'complete', title: 'Archive release evidence', status: 'DONE', priority: 'MEDIUM', day: null },
  { key: 'archive1', project: 'archive', title: 'Document research findings', status: 'DONE', priority: 'LOW', day: -10, assignee: 'alice' },
  { key: 'archive2', project: 'archive', title: 'Review historical decisions', status: 'DONE', priority: 'MEDIUM', day: null },
  { key: 'delete1', project: 'sandbox', title: 'Practice editing and task deletion', status: 'TODO', priority: 'LOW', day: 5, assignee: 'alice' },
  { key: 'delete2', project: 'sandbox', title: 'Practice membership removal', status: 'IN_PROGRESS', priority: 'MEDIUM', day: 1, assignee: 'shared' },
  { key: 'delete3', project: 'sandbox', title: 'Practice project cascade deletion', status: 'DONE', priority: 'HIGH', day: -1 },
];

const ids = z.record(z.string(), z.number().int().positive());
const manifestSchema = z.object({ users: ids, projects: ids, tasks: ids });
const manifest = manifestSchema.parse(existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { users: {}, projects: {}, tasks: {} });
const credentials = existsSync(credentialsPath) ? parse(readFileSync(credentialsPath)) : {};
let password = credentials.DEMO_PASSWORD;
const prisma = new PrismaClient();
try {
  if (!password) {
    const collisions = await prisma.user.count({ where: { email: { in: accounts.map(account => `${account.key}@demo.taskflow.test`) } } });
    if (collisions) throw new Error('Demo accounts already exist but their local credential file is missing. Existing credentials were preserved.');
    password = randomBytes(18).toString('base64url');
    writeFileSync(credentialsPath, `# Local demo accounts only. Keep this file private.\nDEMO_PASSWORD=${password}\n`, { flag: 'wx' });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const now = new Date();
  now.setUTCHours(12, 0, 0, 0);
  const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000);
  const created = { users: 0, projects: 0, memberships: 0, tasks: 0 };
  await prisma.$transaction(async transaction => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(7420303)`;
    for (const account of accounts) {
      const email = `${account.key}@demo.taskflow.test`;
      const existing = await transaction.user.findUnique({ where: { email }, select: { id: true } });
      const user = existing ?? await transaction.user.create({ data: { fullName: account.fullName, email, passwordHash, role: account.role, status: account.status } });
      manifest.users[account.key] = user.id;
      if (!existing) created.users++;
    }
    for (const project of projects) {
      const ownerId = manifest.users[project.owner];
      const existing = await transaction.project.findFirst({
        where: { ownerId, OR: [{ id: manifest.projects[project.key] ?? -1 }, { name: project.name }] },
        orderBy: { id: 'asc' }, select: { id: true },
      });
      const record = existing ?? await transaction.project.create({ data: {
        name: project.name, ownerId, status: project.status,
        description: project.key === 'sandbox' ? 'Disposable demo project for deletion and membership tests.' : 'TaskFlow demo data for functional and permission checks.',
        createdAt: day(-projects.indexOf(project) - 3),
      } });
      manifest.projects[project.key] = record.id;
      if (!existing) {
        created.projects++;
        for (const key of [project.owner, ...project.members]) {
          await transaction.projectMember.create({ data: { projectId: record.id, userId: manifest.users[key] } });
          created.memberships++;
        }
      }
    }
    for (const [index, task] of tasks.entries()) {
      const projectId = manifest.projects[task.project];
      const existing = await transaction.task.findFirst({
        where: { projectId, OR: [{ id: manifest.tasks[task.key] ?? -1 }, { title: task.title }] }, select: { id: true },
      });
      if (existing) { manifest.tasks[task.key] = existing.id; continue; }
      const assigneeId = task.assignee ? manifest.users[task.assignee] : null;
      const participant = assigneeId === null ? null : await transaction.project.findFirst({
        where: { id: projectId, OR: [{ ownerId: assigneeId }, { members: { some: { userId: assigneeId } } }] }, select: { id: true },
      });
      const record = await transaction.task.create({ data: {
        projectId, title: task.title, description: `Demo checklist\n1. Open the task details.\n2. Verify permissions and validation.\n3. Check the saved result on the list and dashboard.`,
        status: task.status, priority: task.priority, deadline: task.day === null ? null : day(task.day),
        assigneeId: participant ? assigneeId : null, createdAt: task.legacy ? null : day(-14 + index % 10),
      } });
      manifest.tasks[task.key] = record.id;
      created.tasks++;
    }
  }, { timeout: 30_000 });
  mkdirSync(join(root, 'work'), { recursive: true });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log('Demo seed completed. New records:', JSON.stringify(created));
  console.log('Demo accounts:', accounts.map(account => `${account.key}@demo.taskflow.test`).join(', '));
  console.log('Password file:', credentialsPath);
  console.log('Project IDs:', JSON.stringify(manifest.projects));
  console.log('Existing account credentials, project edits and task edits were preserved.');
} catch (error) {
  console.error('Demo seed failed:', error instanceof Error && error.name === 'Error' ? error.message : 'Database operation failed. Check schema and connection.');
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }
