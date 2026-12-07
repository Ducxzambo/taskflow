import type { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { projectReadWhere } from "./projectAccess.js";
import type { CreateTaskInput } from "../validators/taskValidator.js";

const taskReadFields = { id: true, title: true, status: true, priority: true, deadline: true } satisfies Prisma.TaskSelect;

function serializeTask<Task extends Prisma.TaskGetPayload<{ select: typeof taskReadFields }>>({ deadline, ...task }: Task) {
  return { ...task, deadline: deadline?.toISOString() ?? null };
}

export async function findProjectTasks(projectId: number, userId: number) {
  const project = await prisma.project.findFirst({
    where: projectReadWhere(projectId, userId),
    select: {
      tasks: {
        orderBy: { id: "asc" },
        select: taskReadFields,
      },
    },
  });

  return project?.tasks.map(serializeTask) ?? null;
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
  return prisma.$transaction(async (transaction) => {
    // Take the task table lock before the project row in both creation paths.
    // Unassigned creation takes the same lock PostgreSQL would take on insert.
    if (input.assigneeId == null) {
      await transaction.$executeRaw`LOCK TABLE "tasks" IN ROW EXCLUSIVE MODE`;
    } else {
      // Serialize assignee validation with the task update in membership removal.
      await transaction.$executeRaw`LOCK TABLE "tasks" IN SHARE ROW EXCLUSIVE MODE`;
    }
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
    return { kind: "created", task: serializeTask(task) } as const;
  });
}
