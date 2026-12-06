import type { Prisma } from "@prisma/client";
import { prisma } from "../config/database.js";
import { projectReadWhere } from "./projectAccess.js";

const taskReadFields = { id: true, title: true, status: true, priority: true, deadline: true } satisfies Prisma.TaskSelect;

function serializeTask({ deadline, ...task }: Prisma.TaskGetPayload<{ select: typeof taskReadFields }>) {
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
    select: taskReadFields,
  });

  return task ? serializeTask(task) : null;
}
