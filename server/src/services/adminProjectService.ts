import { Prisma, Role, TaskStatus, UserStatus } from "@prisma/client";
import { prisma } from "../config/database.js";
import type { ListAdminProjectsInput } from "../validators/adminProjectValidator.js";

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

export async function listAdminProjects({ q, page }: ListAdminProjectsInput) {
  const search = q?.replace(/[\\%_]/g, "\\$&");
  const where: Prisma.ProjectWhereInput = search
    ? { name: { contains: search, mode: "insensitive" } }
    : {};

  return prisma.$transaction(async (transaction) => {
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

    return {
      projects: projects.map((project) => projectSummary(project, completedCounts.get(project.id) ?? 0)),
      total,
      page,
      pageSize: PAGE_SIZE,
      stats: { totalProjects, totalMemberships, totalTasks, completedTasks },
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function getAdminProject(projectId: number) {
  const now = new Date();

  return prisma.$transaction(async (transaction) => {
    const project = await transaction.project.findUnique({ where: { id: projectId }, select: projectFields });
    if (!project) return null;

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

    return {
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
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}

export async function deleteAdminProject(actorId: number, projectId: number) {
  try {
    return await prisma.$transaction(async (transaction) => {
      const [actor] = await transaction.$queryRaw<{ role: Role; status: UserStatus }[]>`
        SELECT role::text, status::text FROM "users" WHERE id = ${actorId} FOR SHARE
      `;
      if (!actor || actor.status !== UserStatus.ACTIVE) return "unauthenticated";
      if (actor.role !== Role.ADMIN) return "forbidden";

      // Keep the verified foreign keys stable until the delete commits.
      await transaction.$executeRaw`LOCK TABLE "projects", "project_members", "tasks", "task_comments", "task_activities", "notifications", "task_attachments", "task_submissions", "file_deletion_jobs" IN ROW EXCLUSIVE MODE`;
      const [dependencies] = await transaction.$queryRaw<{ expected: boolean }[]>`
        WITH inbound_keys AS (
          SELECT fk.conrelid AS child, fk.confrelid AS parent,
            fk.confdeltype = 'c' AND fk.convalidated
              AND cardinality(fk.conkey) = 1 AND cardinality(fk.confkey) = 1
              AND child_column.attname = CASE WHEN fk.confrelid = '"tasks"'::regclass THEN 'taskId' WHEN fk.confrelid = '"task_submissions"'::regclass THEN 'submissionId' ELSE 'projectId' END
              AND parent_column.attname = 'id'
              AND EXISTS (
                SELECT 1 FROM pg_trigger
                WHERE tgconstraint = fk.oid AND tgrelid = fk.confrelid AND tgisinternal
                  AND (tgtype & 8) <> 0 AND tgenabled IN ('O', 'A')
              ) AS expected_cascade
          FROM pg_constraint fk
          LEFT JOIN pg_attribute child_column ON child_column.attrelid = fk.conrelid AND child_column.attnum = fk.conkey[1]
          LEFT JOIN pg_attribute parent_column ON parent_column.attrelid = fk.confrelid AND parent_column.attnum = fk.confkey[1]
          WHERE fk.contype = 'f' AND fk.confrelid IN ('"projects"'::regclass, '"project_members"'::regclass, '"tasks"'::regclass, '"task_comments"'::regclass, '"task_activities"'::regclass, '"notifications"'::regclass, '"task_attachments"'::regclass, '"task_submissions"'::regclass)
        )
        SELECT current_setting('session_replication_role') IN ('origin', 'local') AND count(*) = 8
          AND count(*) FILTER (WHERE parent = '"projects"'::regclass AND child = '"project_members"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"projects"'::regclass AND child = '"tasks"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"tasks"'::regclass AND child = '"task_comments"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"tasks"'::regclass AND child = '"task_activities"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"tasks"'::regclass AND child = '"notifications"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"tasks"'::regclass AND child = '"task_attachments"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"tasks"'::regclass AND child = '"task_submissions"'::regclass AND expected_cascade) = 1
          AND count(*) FILTER (WHERE parent = '"task_submissions"'::regclass AND child = '"task_attachments"'::regclass AND expected_cascade) = 1
          AND EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'task_attachments'::regclass AND tgname = 'task_attachment_storage_cleanup'
            AND tgfoid = 'queue_task_attachment_deletion()'::regprocedure AND tgtype = 9 AND tgenabled IN ('O', 'A'))
          AND NOT EXISTS (
            SELECT 1 FROM pg_trigger
            WHERE tgrelid IN ('"projects"'::regclass, '"project_members"'::regclass, '"tasks"'::regclass, '"task_comments"'::regclass, '"task_activities"'::regclass, '"notifications"'::regclass, '"task_attachments"'::regclass, '"task_submissions"'::regclass)
              AND NOT tgisinternal AND (tgtype & 8) <> 0
              AND NOT (tgrelid = 'task_attachments'::regclass AND tgname = 'task_attachment_storage_cleanup' AND tgfoid = 'queue_task_attachment_deletion()'::regprocedure AND tgtype = 9 AND tgenabled IN ('O', 'A'))
          )
          AND NOT EXISTS (
            SELECT 1 FROM pg_rewrite
            WHERE ev_class IN ('"projects"'::regclass, '"project_members"'::regclass, '"tasks"'::regclass, '"task_comments"'::regclass, '"task_activities"'::regclass, '"notifications"'::regclass, '"task_attachments"'::regclass, '"task_submissions"'::regclass) AND ev_type = '4'
          ) AS expected
        FROM inbound_keys
      `;
      if (!dependencies?.expected) return "unsafe-dependencies";

      const deleted = await transaction.project.deleteMany({ where: { id: projectId } });
      return deleted.count === 1 ? "deleted" : "missing";
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2003" || error.code === "P2034")) {
      return "conflict";
    }
    throw error;
  }
}
