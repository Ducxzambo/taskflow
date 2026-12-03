import type { Prisma } from "@prisma/client";
import type { z } from "zod";
import { prisma } from "../config/database.js";
import type { createProjectInput, projectListQuery, updateProjectInput } from "../validators/projectValidator.js";
import { projectReadWhere } from "./projectAccess.js";

const selectProject = {
  id: true,
  name: true,
  description: true,
  status: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { members: true, tasks: true } },
} satisfies Prisma.ProjectSelect;

type ProjectRow = Prisma.ProjectGetPayload<{ select: typeof selectProject }>;

function toView({ ownerId, _count, ...project }: ProjectRow, userId: number) {
  return { ...project, isOwner: ownerId === userId, memberCount: _count.members, taskCount: _count.tasks };
}

export async function listProjects(userId: number, query: z.infer<typeof projectListQuery>) {
  const search = query.search?.replace(/[\\%_]/g, "\\$&");
  const projects = await prisma.project.findMany({
    where: {
      OR: [{ ownerId: userId }, { members: { some: { userId } } }],
      ...(query.status ? { status: query.status } : {}),
      ...(search ? { name: { contains: search, mode: "insensitive" } } : {}),
    },
    orderBy: [{ [query.sort]: query.direction }, { id: "asc" }],
    select: selectProject,
  });
  return projects.map((project) => toView(project, userId));
}

export async function getProject(projectId: number, userId: number) {
  const project = await prisma.project.findFirst({
    where: projectReadWhere(projectId, userId),
    select: selectProject,
  });
  return project ? toView(project, userId) : null;
}

export async function createProject(userId: number, input: z.infer<typeof createProjectInput>) {
  const project = await prisma.project.create({
    data: {
      name: input.name,
      description: input.description || null,
      status: input.status,
      owner: { connect: { id: userId } },
      members: { create: { user: { connect: { id: userId } } } },
    },
    select: selectProject,
  });
  return toView(project, userId);
}

export async function updateProject(projectId: number, userId: number, input: z.infer<typeof updateProjectInput>) {
  const project = await prisma.project.update({
    where: { id: projectId, ownerId: userId },
    data: { ...input, description: input.description === "" ? null : input.description },
    select: selectProject,
  });
  return toView(project, userId);
}

export async function deleteProject(projectId: number, userId: number) {
  const result = await prisma.project.deleteMany({ where: { id: projectId, ownerId: userId } });
  return result.count === 1;
}
