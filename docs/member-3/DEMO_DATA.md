# Demo data and functional checklist

Run `npm.cmd run db:seed` from the repository root after configuring the local database and applying migrations. The script adds demo records and preserves existing accounts and projects. It writes its generated password to the ignored local file `server/.env.demo.local`, and record IDs to ignored `server/work/demo-data.json`. All newly created demo accounts use that password.

The script can run again after testing. It preserves existing passwords, roles, account statuses, project edits and task edits. It recreates missing demo fixtures, while retaining membership changes in existing projects. Tasks recreated after an assignee loses membership are left unassigned. Changing a demo password requires using that new password on subsequent logins.

## Accounts

| Email | Initial state | Functional use |
| --- | --- | --- |
| `admin@demo.taskflow.test` | Active administrator | User management, project oversight, role/status changes |
| `admin2@demo.taskflow.test` | Active administrator | Secondary administrator for role-change tests |
| `alice@demo.taskflow.test` | Active user and project owner | Full task and project lifecycle |
| `bob@demo.taskflow.test` | Active user and separate owner | Cross-project isolation |
| `member@demo.taskflow.test` | Active member | Project reads and assigned-task status updates |
| `shared@demo.taskflow.test` | Active member of both owners' projects | My Tasks across projects and membership removal |
| `outsider@demo.taskflow.test` | Active user without projects | Denied access, profile and password tests |
| `locked@demo.taskflow.test` | Locked user | Login rejection and exclusion from eligible assignees |

## Projects and initial data

| Project | Owner | Initial task data |
| --- | --- | --- |
| `[Demo] Website Launch` | Alice | 12 tasks with every status and priority, overdue/future/null deadlines, owner/member/unassigned work and one unknown historical creation date |
| `[Demo] Mobile Application` | Bob | 4 tasks, including work assigned to the shared member |
| `[Demo] Completed Release` | Alice | 3 completed tasks and 100% progress |
| `[Demo] Archived Research` | Alice | 2 completed tasks under an archived project |
| `[Demo] Empty Project` | Alice | No tasks and 0% progress |
| `[Demo] Delete Sandbox` | Alice | 3 disposable tasks and a removable shared membership |

Dates are relative to the initial seed day. Website Launch initially has 3 completed and 2 overdue incomplete tasks, giving 25% progress. The account `member` initially has 5 assigned tasks and `shared` has 4. These counts change as you exercise writes. Historical creation dates remain null where explicitly seeded as unknown.

## Member 1 checks

1. Register a new email through `/register`, then sign in and out. Check invalid email, short password and duplicate email feedback.
2. Sign in as `locked` and verify rejection. Sign in as an active demo user and verify the account profile.
3. Use the outsider account to edit the display name, reload, and check persistence. Change its password and verify reauthentication with the new password.
4. Sign in as `admin` and open user administration. Search and filter accounts by role/status. Lock and unlock the outsider account, then verify login and protected access follow its current state.
5. Change `admin2` to USER and back to ADMIN. Verify that an ordinary user cannot open administration and that an administrator cannot lock or demote their own account.
6. Open admin project management, inspect owners, memberships, task counts and project details. Use Delete Sandbox if testing administrator project deletion.

## Member 2 checks

1. Sign in as Alice and open Projects. Search for Website, filter Active/Completed/Archived and change project ordering.
2. Create a separate temporary project, edit its name/description/status and verify reload persistence.
3. Open Website Launch. Verify the initial dashboard totals above, recent tasks and links into task details. Compare with Completed Release and Empty Project.
4. Open Delete Sandbox and add the registered outsider account as a member. Try an unknown email, a duplicate member and the owner email to check validation.
5. Assign a sandbox task to the newly added member, remove that membership, and verify the task becomes unassigned. The removed member loses project access and its tasks disappear from My Tasks.
6. Sign in as Bob and verify Alice's projects are inaccessible. Sign in as the shared member and verify visibility across both owners' projects.
7. Delete the separate temporary project or Delete Sandbox using confirmation. Verify its tasks and memberships are removed together.

## Member 3 checks

1. As Alice, create a task through the Website Launch Tasks tab. Check title requirements, default MEDIUM priority, initial TODO status and nullable description/deadline/assignee.
2. Edit title and multiline description. Test the 150-character title and 2,000-character description limits, then reload details to check persistence.
3. Change priority through LOW/MEDIUM/HIGH. Set a future deadline, a past deadline and then clear it. Verify browser-local display and deadline sort order.
4. Assign a task to Alice or a current active member, then clear assignment. Verify that the locked account is absent from the eligible list.
5. Sign in as `member`, open an assigned task and move between all three statuses. Owner-only edit/delete controls are absent. An unassigned task does not offer a member status control.
6. Search titles without case sensitivity. Combine status, priority and assignee filters, then clear them. Use the numeric account IDs shown in Account or the admin list for assignee filtering. Enter `unassigned` to filter tasks without an assignee.
7. Sort by task ID, deadline and creation date in both directions. Null dates appear last, including the seeded historical task. Two tasks share a deadline to exercise tie breaking.
8. Open My Tasks as `member`, `shared` and `outsider`. Check the initial counts above and verify changes after assignment or membership removal.
9. Toggle Kanban, move an authorized task through its status select and verify the result on the table and dashboard. Repeat on a narrow mobile viewport using the Menu button.
10. In Delete Sandbox, cancel task deletion once and then confirm. Check the task disappears and its former detail URL returns an unavailable state.

## Collaboration checks

1. Open a task as Alice, post a comment and edit it. Sign in as the member and confirm that Alice's comment has no author edit/delete controls. Post a separate member comment, edit it and exercise deletion confirmation.
2. As Alice, change task priority, deadline, status and assignee. Inspect Activity for actor, timestamp and before/after values. Re-saving identical values adds no new history. Earlier demo data starts with empty history until new changes occur.
3. Assign a task to the member. Sign in as the member and open the header bell, or allow its 30-second refresh. Test unread-only filtering, read marking and the link to the task.
4. Remove the shared member from Delete Sandbox. Confirm the assignment-clearing activity as the owner. The removed member loses comment/history access and that project's inbox entries disappear.
5. Delete a sandbox task or project and confirm its comments, activity and notifications are removed with it.

## Attachments and deadline calendar checks

1. Sign in as Alice and open a task in Delete Sandbox. Upload a small PNG/JPEG/WebP or PDF under Requirement files, download it and compare its contents. Files may be up to 5 MB; each requirement/submission section may have ten files.
2. Sign in as a current sandbox member. Confirm requirement download access and absence of requirement edit controls. Upload results only in a draft of a task assigned to that account. An outsider or a removed member cannot list or download files, including through a copied API URL.
3. In project Tasks choose Show calendar. Select Month or Week, navigate to a seeded deadline date or use Go to date, then select a day and open a task. Try status/search filters and an empty date. Repeat in My Tasks to see only that account's accessible assigned deadlines.
4. Use a sandbox task for deletion checks. Confirm its attachment metadata and bytes disappear with task/project deletion. Do not delete the shared website/mobile fixtures for this demonstration.

## Submission and review checks

1. As Alice, assign an unfinished sandbox task to the member and describe requirements. As the member, click New submission, enter Work results, upload Result files and save the draft. Alice cannot see that draft yet.
2. Submit work as the member. Confirm Awaiting review in the task, Kanban, status filter and dashboards. The submitted text/files are read-only, including for Alice; the member cannot set Done directly.
3. As Alice, enter a review note and Request changes. As the member, create a new submission and submit revised text/files. Alice accepts that version; the task becomes Done. Both versions and their original files/review notes remain visible to project participants.
4. Reopen a sandbox task as Alice, submit work, then change/remove the assignee before review. The old result is superseded and cannot complete the reassigned task. Old private drafts stay private and cannot be resumed after reassignment.
5. Inspect the configured private directory and database metadata as an authorized operator. No public file URL is provided. Back up both stores together as described in [Storage](STORAGE.md).

## Automated regression commands

```powershell
npm.cmd test
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npm.cmd run test:db
$env:TASKFLOW_BROWSER_TEST = '1'
npm.cmd run test:integration
```

The automated suites create separate disposable databases. They cover malformed API payloads, mixed-field member writes, invalid enums/dates and concurrent membership removal beyond what ordinary form controls can submit.

The four AI functions await the team's shared provider and are not available for this demo.
