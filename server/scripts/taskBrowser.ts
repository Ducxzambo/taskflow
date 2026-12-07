import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from 'node:net';

export async function verifyTaskBrowser(api: string, projectId: number, email: string, password: string) {
  const profile = mkdtempSync(join(process.cwd(), "work/browser-"));
  const probe = createServer();
  await new Promise<void>(resolve => probe.listen(0, '127.0.0.1', resolve));
  const address = probe.address();
  assert(address && typeof address !== 'string');
  const vitePort = address.port;
  await new Promise<void>(resolve => probe.close(() => resolve()));
  const origin = `http://127.0.0.1:${vitePort}`;
  const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1", "--port", String(vitePort), "--strictPort", "--bypass-lock"], {
    cwd: "../client", windowsHide: true, env: { ...process.env, TASKFLOW_API_TARGET: api.replace(/\/api$/, "") }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let viteOutput = '';
  vite.stdout.on('data', data => { viteOutput = (viteOutput + data).slice(-4000); });
  vite.stderr.on('data', data => { viteOutput = (viteOutput + data).slice(-4000); });
  vite.on('error', error => { viteOutput += error.message; });
  const chrome = spawn(process.env.CHROME_BIN ?? "C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "about:blank"], { windowsHide: true, stdio: "ignore" });
  let ws: WebSocket | undefined;
  async function wait(check: () => Promise<unknown> | unknown, name: string) {
    for (let attempt = 0; attempt < 150; attempt++) { if (await check()) return; await delay(100); }
    throw new Error(`Browser check timed out: ${name}${name === 'Vite proxy' ? '\n' + viteOutput : ''}`);
  }
  try {
    await wait(async () => (await fetch(origin + "/api/health", { signal: AbortSignal.timeout(1000) }).catch(() => null))?.ok, "Vite proxy");
    await wait(() => existsSync(join(profile, "DevToolsActivePort")), "Chrome");
    const port = readFileSync(join(profile, "DevToolsActivePort"), "utf8").split(/\r?\n/)[0];
    const pages = await fetch(`http://127.0.0.1:${port}/json/list`).then(result => result.json()) as { type: string; webSocketDebuggerUrl: string }[];
    ws = new WebSocket(pages.find(page => page.type === "page")!.webSocketDebuggerUrl);
    let nextId = 0;
    const pending = new Map<number, (value: Record<string, any>) => void>();
    ws.addEventListener("message", ({ data }) => { const message = JSON.parse(String(data)); pending.get(message.id)?.(message); pending.delete(message.id); });
    await new Promise<void>((resolve, reject) => { ws!.addEventListener("open", () => resolve(), { once: true }); ws!.addEventListener("error", reject, { once: true }); });
    async function command(method: string, params: object = {}): Promise<Record<string, any>> {
      const result = await new Promise<Record<string, any>>(resolve => { pending.set(++nextId, resolve); ws!.send(JSON.stringify({ id: nextId, method, params })); });
      assert(!result.error, result.error?.message);
      return result.result;
    }
    async function evaluate(expression: string) {
      const result = await command("Runtime.evaluate", { expression, returnByValue: true });
      assert(!result.exceptionDetails, result.exceptionDetails?.text);
      return result.result.value;
    }
    const text = (value: string) => JSON.stringify(value);
    const until = (expression: string, label: string) => wait(() => evaluate(expression), label);
    const click = (label: string) => evaluate(`[...document.querySelectorAll('button,a')].find(element => element.textContent === ${text(label)}).click()`);
    const set = (selector: string, value: string) => evaluate(`(() => { const input = document.querySelector(${text(selector)}); const proto = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${text(value)}); input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    await command("Page.navigate", { url: `${origin}/projects/${projectId}/tasks` });
    await until("!!document.querySelector('input[type=email]')", "sign in");
    await set('input[type=email]', email);
    await set('input[type=password]', password);
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Create task')", "owner actions");
    assert.equal(await evaluate("document.querySelectorAll('.tf-account-layout').length === 1 && document.querySelectorAll('main').length === 1"), true);
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/projects\"]').click()");
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'New project')", 'project workspace');
    await click('New project');
    await set('.project-form input', 'Browser integration project');
    await click('Save project');
    await until("!!document.querySelector('.project-tabs')", 'created project');
    assert.equal(await evaluate("!!document.querySelector('.tf-account-layout')"), true);
    projectId = await evaluate("Number(location.pathname.split('/')[2])");
    await click('Members');
    await until("!!document.querySelector('.project-member-form input')", 'membership form');
    await set('.project-member-form input', 'member@example.test');
    await click('Add member');
    await until("document.querySelector('.project-member-list')?.textContent.includes('member@example.test')", 'new member');
    await click('Tasks');
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Create task')", 'project task link');
    await click("Create task");
    await until("!!document.querySelector('#task-title-input')", "create form");
    await set("#task-title-input", "Browser task");
    await evaluate("document.querySelector('#task-title-input').form.requestSubmit()");
    await until("[...document.querySelectorAll('tbody a')].some(link => link.textContent === 'Browser task')", "created list");
    await click("Browser task");
    await until("!!document.querySelector('#task-title')", "detail");
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Edit task')", "edit action");
    await click("Edit task");
    await until("!!document.querySelector('#task-title-input')", "edit form");
    await set("#task-title-input", "Browser task edited");
    await set("#task-status-input", "IN_PROGRESS");
    await set("#task-assignee-input", "1");
    await click("Save changes");
    await until("document.querySelector('#task-title')?.textContent === 'Browser task edited' && !document.querySelector('#task-title-input')", "saved detail");
    await click('Project overview');
    await until("[...document.querySelectorAll('.project-stat dd')].some(value => value.textContent === '1')", 'dashboard task count');
    await until("[...document.querySelectorAll('.project-table a')].some(link => link.textContent === 'Browser task edited')", 'dashboard task link');
    await click('Browser task edited');
    await until("!!document.querySelector('#task-title')", 'dashboard to task');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/tasks/me\"]').click()");
    await until("document.querySelector('h1')?.textContent === 'My Tasks'", "my tasks");
    await until("[...document.querySelectorAll('li a')].some(link => link.textContent === 'Browser task edited')", "assigned task");
    await click("Browser task edited");
    await until("!!document.querySelector('#task-title')", "return detail");
    await click("Back to tasks");
    await until("!!document.querySelector('.task-filters')", "filters");
    await set("input[name=search]", "edited");
    await click("Apply filters");
    await until("location.search.includes('search=edited') && !!document.querySelector('tbody a')", "filtered task");
    await click("Show Kanban");
    await until("!!document.querySelector('.task-board-card')", "board");
    const desktop = await command('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(profile, 'task-desktop.png'), Buffer.from(desktop.data, 'base64'));
    console.log('Desktop screenshot', join(profile, 'task-desktop.png'));
    await command("Emulation.setDeviceMetricsOverride", { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Menu');
    assert.equal(await evaluate("document.querySelector('.tf-navigation-toggle').getAttribute('aria-expanded')"), 'true');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/account\"]').click()");
    await until("!!document.querySelector('.tf-account-main')", 'account in shared mobile layout');
    await click('Menu');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/tasks/me\"]').click()");
    await until("document.querySelector('h1')?.textContent === 'My Tasks'", 'mobile menu task navigation');
    await click('Browser task edited');
    await until("!!document.querySelector('#task-title')", 'mobile task detail');
    assert.equal(await evaluate("document.querySelectorAll('main').length"), 1);
    await click('Back to tasks');
    await until("!!document.querySelector('.task-filters')", 'mobile task list');
    await click('Show Kanban');
    await until("!!document.querySelector('.task-board-card')", 'mobile board');
    const height = await evaluate('document.documentElement.scrollHeight');
    const screenshot = await command("Page.captureScreenshot", { format: "png", captureBeyondViewport: true, clip: { x: 0, y: 0, width: 375, height, scale: 1 } });
    writeFileSync(join(profile, "task-board.png"), Buffer.from(screenshot.data, "base64"));
    console.log("Browser screenshot", join(profile, "task-board.png"));
    await click("Browser task edited");
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Delete task')", "delete action");
    await click("Delete task");
    await click("Cancel");
    assert.equal(await evaluate("!!document.querySelector('#task-title')"), true);
    await click("Delete task");
    await click("Confirm delete");
    await until(`location.pathname === '/projects/${projectId}/tasks' && document.body.textContent.includes('No tasks in this project.')`, "deletion");
    console.log("Chrome passed shared login, project creation, member invitation, project-to-task navigation, create/edit/assign/status, dashboard counts and task links, My Tasks, title filter, mobile Kanban, and deletion.");
  } finally { ws?.close(); chrome.kill(); vite.kill(); }
}
