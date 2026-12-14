import assert from "node:assert/strict";
import { afterEach, test, mock } from "node:test";
import type { Request, Response } from "express";
import type { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";

process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { prisma } = await import("../src/config/database.js");
const { createProjectTask, taskCreationOptions } = await import("../src/services/taskService.js");
const { postProjectTask } = await import("../src/controllers/taskController.js");
const { createTaskBody } = await import("../src/validators/taskValidator.js");
const { taskReturnPath } = await import("../../client/src/features/tasks/projectTasksApi.js");

const restorations: (() => void)[] = [];
function replaceMethod<Args extends unknown[], Result>(target: object, name: string, implementation: (...args: Args) => Result) {
  const object = target as Record<string, unknown>;
  const original = object[name];
  const replacement = mock.fn(implementation);
  object[name] = replacement;
  restorations.push(() => { object[name] = original; });
  return replacement;
}
function restoreMethods() {
  for (const restore of restorations.splice(0).reverse()) restore();
  mock.restoreAll();
}
afterEach(restoreMethods);

const validInput = { title: "Prepare release", priority: "MEDIUM" as const };

test("sign-in returns only to validated internal task routes", () => {
  assert.equal(taskReturnPath("/tasks"), "/tasks");
  assert.equal(taskReturnPath("/projects"), "/projects");
  assert.equal(taskReturnPath("/projects/1/members"), "/projects/1/members");
  assert.equal(taskReturnPath("/projects/1/tasks/2"), "/projects/1/tasks/2");
  for (const path of ["https://example.test", "//example.test", "/projects/2147483648/tasks", "/projects/1/tasks/0", undefined]) {
    assert.equal(taskReturnPath(path), "/account");
  }
});

test("creation payload validates limits, normalizes titles and rejects extra writable fields", () => {
  assert.equal(createTaskBody.parse({ ...validInput, title: "  Release  " }).title, "Release");
  assert.equal(createTaskBody.parse({ ...validInput, deadline: "2030-01-01T12:30:00+07:00" }).deadline, "2030-01-01T12:30:00+07:00");
  const invalidInputs = [
    {}, { ...validInput, title: " " }, { ...validInput, title: "a".repeat(151) },
    { ...validInput, priority: "URGENT" }, { ...validInput, priority: undefined },
    { ...validInput, description: "a".repeat(2001) },
    { ...validInput, deadline: "2030-02-30T00:00:00Z" },
    { ...validInput, deadline: "2030-01-01" },
    { ...validInput, assigneeId: -1 }, { ...validInput, assigneeId: "1" },
    { ...validInput, status: "DONE" }, { ...validInput, projectId: 2 },
    { ...validInput, ownerId: 2 },
  ];
  for (const input of invalidInputs) assert.equal(createTaskBody.safeParse(input).success, false);
  assert.equal(createTaskBody.safeParse({ ...validInput, title: "a".repeat(150), description: "a".repeat(2000), deadline: null, assigneeId: null }).success, true);
});

function transactionFixture(ownerId: number | null, eligible = true) {
  const create = mock.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 9, ...data }));
  const execute = mock.fn<(...args: unknown[]) => Promise<number>>(async () => 0);
  const projectLookup = mock.fn(async () => ownerId === null ? null : { ownerId });
  const assigneeLookup = mock.fn<(args: Prisma.UserFindFirstArgs) => Promise<{ id: number } | null>>(
    async () => eligible ? { id: 3 } : null,
  );
  const transaction = {
    $executeRaw: execute,
    $queryRaw: mock.fn(async () => [{ id: 1 }]),
    project: { findFirst: projectLookup },
    user: { findFirst: assigneeLookup, findUniqueOrThrow: mock.fn(async () => ({ id: 1, fullName: 'Owner' })), findUnique: mock.fn(async () => ({ id: 3, fullName: 'Assignee' })) },
    taskActivity: { create: mock.fn(async () => ({ id: 1 })) },
    task: { create },
    notification: { create: mock.fn(async () => ({ id: 1 })) },
  };
  replaceMethod(prisma, "$transaction", async (work: (client: Prisma.TransactionClient) => Promise<unknown>) =>
    work(transaction as unknown as Prisma.TransactionClient));
  return { create, execute, projectLookup, assigneeLookup };
}

test("owner creates an unassigned TODO task with nullable optional fields", async () => {
  const { create, execute } = transactionFixture(1);
  const result = await createProjectTask(1, 1, validInput);
  assert.equal(result.kind, "created");
  assert.deepEqual(create.mock.calls[0].arguments[0].data, {
    ...validInput, projectId: 1, status: "TODO", description: null, deadline: null, assigneeId: null,
  });
  assert.equal(execute.mock.callCount(), 2);
  assert.match(String(execute.mock.calls[0].arguments), /IN ROW EXCLUSIVE MODE/);
});

test("assigned creation validates active membership and serializes with assignment clearing", async () => {
  const { execute, assigneeLookup } = transactionFixture(1);
  const result = await createProjectTask(1, 1, {
    ...validInput, assigneeId: 3, description: "Details", deadline: "2030-01-01T12:30:00+07:00",
  });
  assert.equal(execute.mock.callCount(), 2);
  assert.match(String(execute.mock.calls[0].arguments), /IN SHARE ROW EXCLUSIVE MODE/);
  assert.deepEqual(assigneeLookup.mock.calls[0].arguments[0].where, {
    id: 3, status: "ACTIVE", OR: [{ id: 1 }, { memberships: { some: { projectId: 1 } } }],
  });
  assert.equal(result.kind, "created");
  if (result.kind === "created") assert.equal(result.task.deadline, "2030-01-01T05:30:00.000Z");
});

test("unavailable project, member writes and ineligible assignment make no insert", async () => {
  for (const [ownerId, eligible, kind] of [[null, true, "missing"], [2, true, "forbidden"], [1, false, "invalidAssignee"]] as const) {
    restoreMethods();
    const { create } = transactionFixture(ownerId, eligible);
    assert.equal((await createProjectTask(1, 1, { ...validInput, assigneeId: 3 })).kind, kind);
    assert.equal(create.mock.callCount(), 0);
  }
});

test("creation does not swallow persistence failures", async () => {
  transactionFixture(1);
  replaceMethod(prisma, "$transaction", async () => { throw new Error("Database unavailable"); });
  await assert.rejects(createProjectTask(1, 1, validInput), /Database unavailable/);
});

test("member creation options withhold assignee choices", async () => {
  replaceMethod(prisma.project, "findFirst", async () => ({ ownerId: 2 }));
  const users = replaceMethod(prisma.user, "findMany", async () => []);
  assert.deepEqual(await taskCreationOptions(1, 1), { canCreate: false, assignees: [] });
  assert.equal(users.mock.callCount(), 0);
});

test("controller rejects invalid input before opening a write transaction", async () => {
  const write = replaceMethod(prisma, "$transaction", async () => { throw new Error("Unexpected write"); });
  const json = mock.fn();
  const status = mock.fn<(code: number) => Response>(() => response);
  const response = { set() {}, status, json } as unknown as Response;
  const request = { auth: { userId: 1 }, params: { projectId: "1" }, body: { ...validInput, status: "DONE" } } as unknown as Request;
  await postProjectTask(request, response, () => {});
  assert.equal(status.mock.calls[0].arguments[0], 400);
  assert.equal(write.mock.callCount(), 0);
});

test("controller maps creation and authorization outcomes to the API contract", async () => {
  for (const [ownerId, eligible, expected] of [[1, true, 201], [null, true, 404], [2, true, 403], [1, false, 400]] as const) {
    restoreMethods();
    transactionFixture(ownerId, eligible);
    const json = mock.fn<(body: unknown) => void>(() => {});
    const location = mock.fn<(path: string) => void>(() => {});
    const status = mock.fn<(code: number) => Response>(() => response);
    const response = { set() {}, status, location, json } as unknown as Response;
    const request = {
      auth: { userId: 1 }, params: { projectId: "1" },
      body: { ...validInput, assigneeId: 3 },
    } as unknown as Request;
    await postProjectTask(request, response, () => {});
    assert.equal(status.mock.calls[0].arguments[0], expected);
    assert.equal(location.mock.callCount(), expected === 201 ? 1 : 0);
    if (expected === 201) assert.equal(location.mock.calls[0].arguments[0], "/api/projects/1/tasks/9");
  }
});
