import { Prisma } from '@prisma/client';
import { prisma } from '../config/database.js';
import { projectReadWhere } from './projectAccess.js';
import { activityDetails, personSnapshot, activityGroups, type ActivityQuery } from '../validators/activityValidator.js';

export async function readTaskActivity(projectId: number, taskId: number, userId: number, query: ActivityQuery) {
  return prisma.$transaction(async tx => {
    const task = await tx.task.findFirst({ where: { id: taskId, project: projectReadWhere(projectId, userId) }, select: { id: true } });
    if (!task) return null;
    const conditions: Prisma.TaskActivityWhereInput[] = [{ taskId }];
    if (query.category) conditions.push(query.category === 'task'
      ? { OR: [{ eventType: { in: activityGroups.task } }, { eventType: null }] }
      : { eventType: { in: activityGroups[query.category] } });
    if (query.actorId) conditions.push({ OR: [{ actorId: query.actorId }, { actorSnapshot: { path: ['id'], equals: query.actorId } }] });
    const rows = await tx.taskActivity.findMany({
      where: { AND: conditions, id: query.cursor ? { lt: query.cursor } : undefined,
        createdAt: { gte: query.from ? new Date(query.from) : undefined, lt: query.to ? new Date(query.to) : undefined } },
      take: query.limit + 1, orderBy: { id: 'desc' },
      select: { id: true, field: true, oldValue: true, newValue: true, createdAt: true, eventType: true, actorSnapshot: true, details: true, actor: { select: { id: true, fullName: true } } },
    });
    const actors = await tx.$queryRaw<{ actorSnapshot: Prisma.JsonValue; actorId: number | null; fullName: string | null }[]>`
      SELECT a."actorSnapshot", a."actorId", u."fullName" FROM task_activities a
      LEFT JOIN users u ON u.id = a."actorId" WHERE a."taskId" = ${taskId}
      GROUP BY a."actorSnapshot", a."actorId", u."fullName" ORDER BY max(a.id) DESC
    `;
    const actorOptions = new Map<number, { id: number; fullName: string }>();
    for (const row of actors) {
      const parsed = personSnapshot.safeParse(row.actorSnapshot);
      const actor = parsed.success ? parsed.data : row.actorId && row.fullName ? { id: row.actorId, fullName: row.fullName } : null;
      if (actor && !actorOptions.has(actor.id)) actorOptions.set(actor.id, actor);
    }
    const items = rows.slice(0, query.limit).map(row => ({ ...row,
      actorSnapshot: personSnapshot.safeParse(row.actorSnapshot).data ?? null,
      details: activityDetails.safeParse(row.details).data ?? null,
    }));
    return { items, nextCursor: rows.length > query.limit ? items[items.length - 1].id : null,
      actors: [...actorOptions.values()].sort((a, b) => a.fullName.localeCompare(b.fullName, 'en-GB') || a.id - b.id) };
  }, { isolationLevel: 'RepeatableRead' });
}
