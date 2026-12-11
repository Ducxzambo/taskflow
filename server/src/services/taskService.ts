import { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { projectReadWhere } from "./projectAccess.js";
import type { CreateTaskInput, TaskListQuery, UpdateTaskInput } from "../validators/taskValidator.js";
import { notifyAssignment, recordTaskChanges, recordTaskCreated } from './taskEventService.js';
import { supersedePendingSubmissions } from './submissionState.js';

const taskReadFields = { id: true, title: true, status: true, priority: true, deadline: true } satisfies Prisma.TaskSelect;

function serializeTask<Task extends Prisma.TaskGetPayload<{ select: typeof taskReadFields }>>({ deadline, ...task }: Task) {
  return { ...task, deadline: deadline?.toISOString() ?? null };
}

export async function findProjectTasks(projectId: number, userId: number, query: TaskListQuery = { sort: "id", direction: "asc" }) {
  const project = await prisma.project.findFirst({
    where: projectReadWhere(projectId, userId),
    select: {
      tasks: {
        where: taskFilter(query),
        orderBy: taskOrder(query),
        select: { ...taskReadFields, assigneeId: true },
      },
    },
  });

  return project?.tasks.map(serializeTask) ?? null;
}

function taskFilter(query: TaskListQuery): Prisma.TaskWhereInput {
  return {
    title: query.search ? { contains: query.search, mode: "insensitive" } : undefined,
    status: query.status,
    priority: query.priority,
    assigneeId: query.assigneeId === "unassigned" ? null : query.assigneeId,
  };
}

function taskOrder(query: TaskListQuery): Prisma.TaskOrderByWithRelationInput[] {
  if (query.sort === "deadline") return [{ deadline: { sort: query.direction, nulls: "last" } }, { id: "asc" }];
  if (query.sort === "createdAt") return [{ createdAt: { sort: query.direction, nulls: "last" } }, { id: "asc" }];
  return [{ id: query.direction }];
}

export async function findMyTasks(userId: number, query: TaskListQuery) {
  const tasks = await prisma.task.findMany({
    where: {
      AND: [taskFilter(query), { assigneeId: userId }],
      project: { OR: [{ ownerId: userId }, { members: { some: { userId } } }] },
    },
    orderBy: taskOrder(query),
    select: { ...taskReadFields, projectId: true, project: { select: { name: true } } },
  });
  return tasks.map(serializeTask);
}

export async function findProjectTask(projectId: number, taskId: number, userId: number) {
  const task = await prisma.task.findFirst({
    where: { id: taskId, project: projectReadWhere(projectId, userId) },
    select: { ...taskReadFields, description: true, assigneeId: true },
  });

  return task ? serializeTask(task) : null;
}

export async function taskCreationOptions(projectId: number, userId: number) {
  const project = await prisma.project.findFirst({
    where: projectReadWhere(projectId, userId),
    select: { ownerId: true },
  });
  if (!project) return null;
  if (project.ownerId !== userId) return { canCreate: false, assignees: [] };
  const assignees = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      OR: [{ id: project.ownerId }, { memberships: { some: { projectId } } }],
    },
    select: { id: true, fullName: true },
    orderBy: [{ fullName: "asc" }, { id: "asc" }],
  });
  return { canCreate: true, assignees };
}

export async function createProjectTask(projectId: number, userId: number, input: CreateTaskInput) {
  return taskTransaction(async (transaction) => {
    // Take the task table lock before the project row in both creation paths.
    // Unassigned creation takes the same lock PostgreSQL would take on insert.
    if (input.assigneeId == null) {
      await transaction.$executeRaw`LOCK TABLE "tasks" IN ROW EXCLUSIVE MODE`;
    } else {
      // Serialize assignee validation with the task update in membership removal.
      await transaction.$executeRaw`LOCK TABLE "tasks" IN SHARE ROW EXCLUSIVE MODE`;
    }
    await transaction.$executeRaw`LOCK TABLE "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    // Keep project deletion and ownership changes outside the creation window.
    await transaction.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
    const project = await transaction.project.findFirst({
      where: projectReadWhere(projectId, userId),
      select: { ownerId: true },
    });
    if (!project) return { kind: "missing" } as const;
    if (project.ownerId !== userId) return { kind: "forbidden" } as const;
    if (input.assigneeId != null) {
      const assignee = await transaction.user.findFirst({
        where: {
          id: input.assigneeId,
          status: "ACTIVE",
          OR: [{ id: project.ownerId }, { memberships: { some: { projectId } } }],
        },
        select: { id: true },
      });
      if (!assignee) return { kind: "invalidAssignee" } as const;
    }
    const task = await transaction.task.create({
      data: {
        projectId,
        title: input.title,
        description: input.description ?? null,
        assigneeId: input.assigneeId ?? null,
        priority: input.priority,
        deadline: input.deadline ? new Date(input.deadline) : null,
        status: "TODO",
      },
      select: { ...taskReadFields, description: true, assigneeId: true },
    });
    await notifyAssignment(transaction, task.id, userId, null, task.assigneeId);
    await recordTaskCreated(transaction, task.id, userId, task);
    return { kind: "created", task: serializeTask(task) } as const;
  });
}

export async function mutateProjectTask(projectId: number, taskId: number, userId: number, input: UpdateTaskInput | null) {
  return taskTransaction(async (transaction) => {
    // Serialize with membership removal regardless of its delete/update order.
    await transaction.$executeRaw`LOCK TABLE "tasks", "project_members" IN SHARE ROW EXCLUSIVE MODE`;
    await transaction.$queryRaw`SELECT "id" FROM "projects" WHERE "id" = ${projectId} FOR UPDATE`;
    const task = await transaction.task.findFirst({
      where: { id: taskId, project: projectReadWhere(projectId, userId) },
      select: { title: true, description: true, status: true, priority: true, deadline: true, assigneeId: true, project: { select: { ownerId: true } } },
    });
    if (!task) return { kind: "missing" } as const;
    const isOwner = task.project.ownerId === userId;
    const statusOnly = input !== null && Object.keys(input).length === 1 && input.status !== undefined;
    if (!isOwner && !(task.assigneeId === userId && statusOnly)) return { kind: "forbidden" } as const;
    if (input === null) {
      await transaction.task.delete({ where: { id: taskId } });
      return { kind: "deleted" } as const;
    }
    // Completion and review state are exclusively driven by the submission workflow.
    if (input.status !== undefined && input.status !== task.status
      && (input.status === 'DONE' || input.status === 'IN_REVIEW' || task.status === 'IN_REVIEW')) return { kind: 'workflow' } as const;
    const reassigned = input.assigneeId !== undefined && input.assigneeId !== task.assigneeId;
    if (input.assigneeId != null) {
      const eligible = await transaction.user.findFirst({
        where: { id: input.assigneeId, status: "ACTIVE", OR: [{ id: task.project.ownerId }, { memberships: { some: { projectId } } }] },
        select: { id: true },
      });
      if (!eligible) return { kind: "invalidAssignee" } as const;
    }
    const superseded = reassigned ? await supersedePendingSubmissions(transaction, taskId) : [];
    const updated = await transaction.task.update({
      where: { id: taskId },
      data: { ...input, ...(reassigned && task.status === 'IN_REVIEW' ? { status: 'TODO' as const } : {}), deadline: input.deadline ? new Date(input.deadline) : input.deadline },
      select: { ...taskReadFields, description: true, assigneeId: true },
    });
    await recordTaskChanges(transaction, taskId, userId, task, updated, reassigned ? {
      eventType: superseded.length ? 'SUBMISSION_SUPERSEDED' : undefined,
      details: { reason: 'ASSIGNMENT_CHANGED', ...(superseded.length ? { superseded } : {}) },
    } : {});
    return { kind: "updated", task: serializeTask(updated) } as const;
  });
}

export async function taskTransaction<Result>(work: (transaction: Prisma.TransactionClient) => Promise<Result>): Promise<Result> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await prisma.$transaction(work);
    } catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError
        && (error.code === "P2034" || error.meta?.code === "40P01");
      if (!retryable || attempt >= 2) throw error;
    }
  }
}
