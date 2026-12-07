INSERT INTO "users" ("id", "fullName", "email", "passwordHash")
VALUES (1, 'Owner', 'owner@example.test', 'fixture'),
       (2, 'Member', 'member@example.test', 'fixture');
INSERT INTO "projects" ("id", "name", "ownerId") VALUES (1, 'Legacy project', 1), (2, 'Other project', 1);
INSERT INTO "project_members" ("projectId", "userId") VALUES (1, 2);
INSERT INTO "tasks" ("id", "projectId", "title", "status", "priority")
VALUES (1, 1, 'Existing task', 'TODO', 'MEDIUM'), (2, 2, 'Other task', 'DONE', 'LOW');
