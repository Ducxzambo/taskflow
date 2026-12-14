import { Prisma, TaskStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { ListAdminProjectsInput } from "../validators/adminProjectValidator.js";
import { adminActorAccess } from "./adminAccess.js";

const PAGE_SIZE = 20;
const projectFields = {
  id: true,
  name: true,
  owner: { select: { id: true, fullName: true } },
  _count: { select: { members: true, tasks: true } },
} satisfies Prisma.ProjectSelect;
const taskFields = { id: true, title: true, status: true, priority: true, deadline: true } satisfies Prisma.TaskSelect;

type ProjectRow = Prisma.ProjectGetPayload<{ select: typeof projectFields }>;

function projectSummary({ _count, ...project }: ProjectRow, completedTasks: number) {
  return {
    ...project,
    memberCount: _count.members,
    taskCount: _count.tasks,
    completedTasks,
    progress: _count.tasks === 0 ? 0 : Math.round(completedTasks / _count.tasks * 100),
  };
}

export async function listAdminProjects(actorId: number | undefined, { q, page }: ListAdminProjectsInput) {
  const search = q?.replace(/[\\%_]/g, "\\$&");
  const where: Prisma.ProjectWhereInput = search
    ? { name: { contains: search, mode: "insensitive" } }
    : {};

  return prisma.$transaction(async (transaction) => {
    const access = await adminActorAccess(transaction, actorId);
    if (access !== "allowed") return { outcome: access } as const;

    const [projects, total, totalProjects, totalMemberships, totalTasks, completedTasks] = await Promise.all([
      transaction.project.findMany({
        where,
        select: projectFields,
        orderBy: { id: "desc" },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      transaction.project.count({ where }),
      transaction.project.count(),
      transaction.projectMember.count(),
      transaction.task.count(),
      transaction.task.count({ where: { status: TaskStatus.DONE } }),
    ]);

    const completedByProject = await transaction.task.groupBy({
      by: ["projectId"],
      where: { projectId: { in: projects.map((project) => project.id) }, status: TaskStatus.DONE },
      _count: { _all: true },
    });
    const completedCounts = new Map(completedByProject.map((entry) => [entry.projectId, entry._count._all]));

    const data = {
      projects: projects.map((project) => projectSummary(project, completedCounts.get(project.id) ?? 0)),
      total,
      page,
      pageSize: PAGE_SIZE,
      stats: { totalProjects, totalMemberships, totalTasks, completedTasks },
    };
    return { outcome: "listed", data } as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function getAdminProject(actorId: number | undefined, projectId: number) {
  const now = new Date();

  return prisma.$transaction(async (transaction) => {
    const access = await adminActorAccess(transaction, actorId);
    if (access !== "allowed") return { outcome: access } as const;

    const project = await transaction.project.findUnique({ where: { id: projectId }, select: projectFields });
    if (!project) return { outcome: "missing" } as const;

    const pending = { projectId, status: { not: TaskStatus.DONE } };
    const [statusCounts, overdue, recentTasks, upcomingTasks] = await Promise.all([
      transaction.task.groupBy({ by: ["status"], where: { projectId }, _count: { _all: true } }),
      transaction.task.count({ where: { ...pending, deadline: { lt: now } } }),
      transaction.task.findMany({
        where: { projectId }, select: taskFields, orderBy: { id: "desc" }, take: 10,
      }),
      transaction.task.findMany({
        where: { ...pending, deadline: { gte: now } },
        select: taskFields,
        orderBy: [{ deadline: "asc" }, { id: "asc" }],
        take: 3,
      }),
    ]);
    const taskCounts = new Map(statusCounts.map((entry) => [entry.status, entry._count._all]));
    const done = taskCounts.get(TaskStatus.DONE) ?? 0;

    const data = {
      ...projectSummary(project, done),
      taskStats: {
        todo: taskCounts.get(TaskStatus.TODO) ?? 0,
        inProgress: taskCounts.get(TaskStatus.IN_PROGRESS) ?? 0,
        inReview: taskCounts.get(TaskStatus.IN_REVIEW) ?? 0,
        done,
        overdue,
      },
      recentTasks,
      upcomingTasks,
    };
    return { outcome: "found", data } as const;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
