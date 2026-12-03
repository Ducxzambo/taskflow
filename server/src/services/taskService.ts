import { prisma } from "../config/database.js";
import { projectReadWhere } from "./projectAccess.js";

export async function findProjectTasks(projectId: number, userId: number) {
  const project = await prisma.project.findFirst({
    where: projectReadWhere(projectId, userId),
    select: {
      tasks: {
        orderBy: { id: "asc" },
        select: { id: true, title: true, status: true, priority: true, deadline: true },
      },
    },
  });

  return project?.tasks.map(({ deadline, ...task }) => ({
    ...task,
    deadline: deadline?.toISOString() ?? null,
  })) ?? null;
}
