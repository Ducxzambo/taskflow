import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import type { issueAuthSession } from '../src/services/authSessionService.js';

export async function verifyTaskBrowser(api: string, projectId: number, email: string, password: string, admin: {
  adminEmail: string;
  protectedEmail: string;
  targetEmail: string;
  promoteTarget: () => Promise<void>;
}, googleSession: NonNullable<Awaited<ReturnType<typeof issueAuthSession>>>, mail: {
  token: (kind: 'verify-email' | 'reset-password', email: string) => string | undefined;
  recoveryEmail: string;
  expiredResetToken: string;
}, passwordChange: {
  token: string;
  newPassword: string;
}) {
  const profile = mkdtempSync(join(process.cwd(), "work/browser-"));
  const clientUrl = new URL(process.env.CLIENT_URL!);
  assert.equal(clientUrl.hostname, '127.0.0.1');
  const vitePort = clientUrl.port;
  const origin = clientUrl.origin;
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
    async function command(method: string, params: object = {}, sessionId?: string): Promise<Record<string, any>> {
      const result = await new Promise<Record<string, any>>(resolve => { pending.set(++nextId, resolve); ws!.send(JSON.stringify({ id: nextId, method, params, sessionId })); });
      assert(!result.error, result.error?.message);
      return result.result;
    }
    async function evaluate(expression: string, sessionId?: string) {
      const result = await command("Runtime.evaluate", { expression, returnByValue: true }, sessionId);
      assert(!result.exceptionDetails, result.exceptionDetails?.text);
      return result.result.value;
    }
    const text = (value: string) => JSON.stringify(value);
    const until = (expression: string, label: string) => wait(() => evaluate(expression), label);
    const click = (label: string) => evaluate(`[...document.querySelectorAll('button,a')].find(element => element.textContent === ${text(label)}).click()`);
    const set = (selector: string, value: string) => evaluate(`(() => { const input = document.querySelector(${text(selector)}); const proto = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${text(value)}); input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true})); })()`);
    await command('Emulation.setLocaleOverride', { locale: 'vi-VN' });

    async function captureForm(name: string) {
      const clip = await evaluate("({ x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight, scale: 1 })");
      const shot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip });
      writeFileSync(join(profile, name + '.png'), Buffer.from(shot.data, 'base64'));
    }

    async function checkForm(selector: string, hints: Record<string, string>) {
      const ready = await evaluate(`(() => {
        const form = document.querySelector(${text(selector)});
        if (!form?.noValidate || form.querySelector('[required]') || document.documentElement.scrollWidth > innerWidth) return false;
        return Object.entries(${JSON.stringify(hints)}).every(([id, expected]) => {
          const field = form.querySelector('#' + id);
          const hint = document.getElementById(field?.getAttribute('aria-describedby'));
          return field?.getAttribute('aria-invalid') === 'false' && field.labels.length && hint?.classList.contains('tf-hint')
            && hint.textContent.includes(expected) && hint.getBoundingClientRect().top >= field.getBoundingClientRect().bottom;
        });
      })()`);
      assert.equal(ready, true, `Visible descriptions, native validation and page width for ${selector}`);
    }

    await command('Network.enable');
    let writes = 0;
    ws.addEventListener('message', ({ data }) => {
      const event = JSON.parse(String(data));
      if (event.method === 'Network.requestWillBeSent' && ['POST', 'PATCH'].includes(event.params.request.method)
        && event.params.request.url.startsWith(origin + '/api/')) writes++;
    });

    async function mockApiResponse(path: string, trigger: () => Promise<unknown>, status: number, response: object, loading: string, cookie?: string) {
      let requestId: string | undefined;
      const listener = ({ data }: MessageEvent) => {
        const message = JSON.parse(String(data));
        if (message.method === 'Fetch.requestPaused') requestId = message.params.requestId;
      };
      ws!.addEventListener('message', listener);
      await command('Fetch.enable', { patterns: [{ urlPattern: origin + path }] });
      try {
        await trigger();
        await wait(() => requestId, path);
        await until(loading, 'Loading feedback for ' + path);
        await command('Fetch.fulfillRequest', {
          requestId, responseCode: status,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }, ...(cookie ? [{ name: 'Set-Cookie', value: cookie }] : [])],
          body: Buffer.from(JSON.stringify(response)).toString('base64'),
        });
      } finally {
        ws!.removeEventListener('message', listener);
        await command('Fetch.disable');
      }
    }

    await command('Page.navigate', { url: origin + '/register' });
    await until("document.querySelector('.tf-google-button img')?.naturalWidth > 0", 'Google button and local brand image on register');
    assert.equal(await evaluate("document.documentElement.lang === 'en' && document.querySelector('#auth-title').textContent === 'Create account'"), true);
    await checkForm('form', { email: 'you can access' });
    await mockApiResponse('/api/auth/google/start', () => click('Sign in with Google'), 503,
      { success: false, code: 'google-unavailable' }, "document.querySelector('.tf-google-button')?.disabled === true");
    await until("document.querySelector('[role=alert]')?.textContent.includes('Google sign-in is currently unavailable')", 'localized Google error');
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'email' && document.querySelector('#email-error')?.textContent.includes('Enter an email address')", 'registration custom validation');
    assert.equal(await evaluate("!!document.querySelector('input[required]') || !!document.querySelector('#password')"), false);
    const beforeInvalidEmail = writes;
    await set('#email', 'bad@');
    await until("document.querySelector('#email-error')?.textContent.includes('valid email address') && !document.querySelector('#email-hint')", 'invalid email remains flagged after editing');
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'email' && document.activeElement.getAttribute('aria-describedby') === 'email-error'", 'invalid email focus and description');
    assert.equal(writes, beforeInvalidEmail);
    const registrationEmail = 'browser-verification@example.test';
    await set('#email', registrationEmail);
    await until("!!document.querySelector('#email-hint') && !document.querySelector('#email-error')", 'hint restored for valid email');
    await click('Send verification link');
    await until("location.pathname === '/verify-email' && document.querySelector('h1')?.textContent === 'Check your email'", 'verification inbox instructions');
    await checkForm('form', { email: 'used to register' });
    await click('Resend link');
    await until("document.querySelector('form')?.getAttribute('aria-busy') === 'false' && !!document.querySelector('[role=status]')", 'generic resend feedback');
    const verifiedLinkToken = mail.token('verify-email', registrationEmail);
    assert(verifiedLinkToken, 'The browser verification fixture must capture the mail token');
    const verificationUrl = `${origin}/verify-email#token=${verifiedLinkToken}`;
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 760, deviceScaleFactor: 1, mobile: true });
    await command('Page.navigate', { url: verificationUrl });
    await until("!!document.querySelector('#fullName') && location.hash === ''", 'browser scrubs the verification fragment');
    await checkForm('form', { fullName: '2 and 100', password: '72 UTF-8 bytes', confirmation: 'again' });
    await set('#password', 'á'.repeat(36));
    await until("document.querySelectorAll('#password-message .tf-rule-met').length === 2", '72 UTF-8 bytes accepted');
    await captureForm('auth-verify-mobile');
    await set('#password', 'á'.repeat(36) + 'x');
    await until("document.querySelectorAll('#password-message .tf-rule-met').length === 1", '73 UTF-8 bytes exceed limit');
    const beforeInvalidSetup = writes;
    assert.equal(await evaluate("document.documentElement.scrollWidth === innerWidth && !document.querySelector('input[required]')"), true);
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'fullName' && document.querySelector('#password-message')?.getAttribute('role') === 'alert'", 'setup field errors');
    await set('#fullName', 'Browser Verification');
    await click('Verify and create account');
    await until("document.activeElement.id === 'password' && document.querySelector('#password-message').textContent.includes('72 UTF-8 bytes')", 'oversized password blocked');
    await set('#password', 'short');
    await until("document.querySelector('#password-message').textContent.includes('at least 8')", 'updated password error');
    await click('Verify and create account');
    await until("document.activeElement.id === 'password'", 'short password blocked');
    assert.equal(writes, beforeInvalidSetup);
    await set('#password', 'browser-verification-password');
    await set('#confirmation', 'browser-verification-password');
    await click('Verify and create account');
    await until("document.querySelector('h1')?.textContent === 'Email verified'", 'confirmed browser verification');
    await command('Page.navigate', { url: verificationUrl });
    await until("!!document.querySelector('#fullName') && location.hash === ''", 'browser verification replay form');
    await set('#fullName', 'Browser Verification');
    await set('#password', 'browser-verification-password');
    await set('#confirmation', 'browser-verification-password');
    await click('Verify and create account');
    await until("[...document.querySelectorAll('[role=status]')].some(element => element.textContent.includes('already been used'))", 'browser replay feedback');
    await command('Emulation.clearDeviceMetricsOverride');
    console.log('Chrome passed email registration, resend, fragment removal, mobile validation, verification and replay feedback.');
    await command('Page.navigate', { url: origin + '/auth/google/callback?error=access_denied' });
    await until("location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('You cancelled Google sign-in')", 'localized cancellation');
    assert.equal(await evaluate("!!document.querySelector('.tf-google-button')"), true);
    const { token: googleJwt, user: googleUser, expiresAt: googleExpiry } = googleSession;
    await mockApiResponse('/api/auth/google/complete', () => command('Page.navigate', { url: origin + '/auth/google/callback?code=qa-code&state=qa-state' }), 200,
      { success: true, data: { user: googleUser, expiresAt: googleExpiry } }, "document.querySelector('#google-title')?.textContent.includes('Signing in with Google') && !location.search",
      `taskflow-session=${googleJwt}; Path=/; HttpOnly; SameSite=Lax; Expires=${googleExpiry.toUTCString()}`);
    await until("location.pathname === '/account' && document.body.textContent.includes('This account does not have a TaskFlow password')", 'Google session and Google-only account UI');
    await until("document.body.textContent.includes('Verified')", 'read-only verification status for Google profile');
    const { targetId: googleTab } = await command('Target.createTarget', { url: origin + '/account', background: true });
    const { sessionId: googleTabSession } = await command('Target.attachToTarget', { targetId: googleTab, flatten: true });
    await wait(() => evaluate("location.pathname === '/account' && document.body?.textContent.includes('Google UI Target')", googleTabSession), 'independent tab restores Google session');
    await evaluate("document.querySelector('.tf-signout').click()");
    await until("location.pathname === '/login'", 'Google session logout');
    await wait(() => evaluate("location.pathname === '/login' && !!document.querySelector('#password')", googleTabSession), 'other tab signs out without reload');
    await command('Target.closeTarget', { targetId: googleTab });
    console.log('Chrome passed Google buttons, loading, localized error and cancellation, callback session handoff and Google-only account UI.');

    await click('Forgot password?');
    await until("location.pathname === '/forgot-password' && document.querySelector('h1')?.textContent === 'Forgot password'", 'forgot password from login');
    await checkForm('form', { email: 'account you want to recover' });
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'email' && !!document.querySelector('#email-error')", 'recovery email validation');
    assert.equal(await evaluate("!!document.querySelector('input[required]')"), false);
    await set('#email', mail.recoveryEmail);
    await click('Send password reset link');
    await until("document.querySelector('[role=status]')?.textContent.includes('If the address is eligible')", 'generic recovery request feedback');
    await click('Resend link');
    await until("document.querySelector('form')?.getAttribute('aria-busy') === 'false' && !!document.querySelector('[role=status]')", 'recovery resend feedback');
    const resetToken = mail.token('reset-password', mail.recoveryEmail);
    assert(resetToken, 'Browser recovery must use the link captured by the test transport');
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 760, deviceScaleFactor: 1, mobile: true });
    async function openResetLink(token: string) {
      await command('Page.navigate', { url: `${origin}/reset-password#token=${token}` });
      await until("location.pathname === '/reset-password' && !location.hash && !!document.querySelector('#new-password')", 'reset link fragment removal');
    }
    async function fillResetPasswords(confirmation = 'browser-reset-password') {
      await set('#new-password', 'browser-reset-password');
      await set('#confirm-password', confirmation);
      await click('Save new password');
    }
    await openResetLink(resetToken);
    await checkForm('form', { 'new-password': '72 UTF-8 bytes', 'confirm-password': 'again' });
    assert.equal(await evaluate("document.documentElement.scrollWidth === innerWidth && !document.querySelector('input[required]')"), true);
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'new-password' && document.querySelector('#new-password-message')?.getAttribute('role') === 'alert'", 'reset password field validation');
    const beforeMismatch = writes;
    await fillResetPasswords('incorrect-confirmation');
    await until("document.activeElement.id === 'confirm-password' && document.querySelector('#confirm-password-message')?.textContent.includes('do not match')", 'reset confirmation mismatch');
    await set('#new-password', 'still-different');
    await until("document.querySelector('#confirm-password').getAttribute('aria-invalid') === 'true'", 'confirmation still mismatched');
    assert.equal(writes, beforeMismatch);
    await command('Network.disable');
    await fillResetPasswords();
    await until("document.querySelector('h1')?.textContent === 'Password reset complete'", 'successful password reset');
    assert.equal(await evaluate("sessionStorage.getItem('taskflow.auth.token')"), null);
    await openResetLink(resetToken);
    await fillResetPasswords();
    await until("document.querySelector('[role=status]')?.textContent.includes('already been used')", 'reset replay feedback');
    await openResetLink(mail.expiredResetToken);
    await fillResetPasswords();
    await until("document.querySelector('[role=alert]')?.textContent.includes('has expired')", 'expired reset feedback');
    await click('Request a new link');
    await until("location.pathname === '/forgot-password' && !!document.querySelector('#email')", 'return from expired reset to resend');
    await command('Emulation.clearDeviceMetricsOverride');
    console.log('Chrome passed forgot password, resend, mobile validation, fragment removal, reset without sign-in, replay and expiry.');

    await command("Page.navigate", { url: `${origin}/projects/${projectId}/tasks` });
    await until("!!document.querySelector('input[type=email]')", "sign in");
    assert.equal(await evaluate("document.querySelector('#auth-title').textContent"), 'Sign in');
    assert.equal(await evaluate("document.querySelector('.tf-password-toggle').getAttribute('aria-label')"), 'Show password');
    await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await checkForm('form', { email: 'registered with', password: 'account password' });
    await captureForm('auth-login-desktop');
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 760, deviceScaleFactor: 1, mobile: true });
    await checkForm('form', { email: 'registered with', password: 'account password' });
    await captureForm('auth-login-mobile');
    await command('Emulation.clearDeviceMetricsOverride');
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.querySelector('#email-error')?.textContent === 'Enter an email address.'", 'English login validation');
    await set('#email', 'a'.repeat(243) + '@example.org');
    await set('#password', 'fixture');
    await mockApiResponse('/api/auth/login', () => evaluate("document.querySelector('form').requestSubmit()"), 401,
      { success: false, message: 'Invalid email or password' }, "document.querySelector('form').getAttribute('aria-busy') === 'true'");
    await until("document.querySelector('[role=alert]')?.textContent.includes('The email or password is incorrect, or the account cannot sign in.') && !document.querySelector('.tf-field-error')", 'generic rejection for a login email over 254 characters');
    await set('input[type=email]', email);
    await set('input[type=password]', password);
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Create task')", "owner actions");
    assert.equal(await evaluate("!document.cookie.includes('taskflow-session') && !sessionStorage.getItem('taskflow.auth.token')"), true);
    const { targetId: passwordTab } = await command('Target.createTarget', { url: origin + '/account', background: true });
    const { sessionId: passwordTabSession } = await command('Target.attachToTarget', { targetId: passwordTab, flatten: true });
    await wait(() => evaluate("location.pathname === '/account' && !!document.querySelector('.tf-signout')", passwordTabSession), 'independent tab restores password session');
    await command('Page.reload', {}, passwordTabSession);
    await wait(() => evaluate("performance.getEntriesByType('navigation')[0]?.type === 'reload' && location.pathname === '/account' && !!document.querySelector('.tf-signout')", passwordTabSession), 'password session survives reload');
    console.log('Chrome verified cookie visibility, a new tab and reload for password login, and cross-tab logout for Google.');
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
    await click('Cancel');
    await click('Generate tasks with AI');
    await until("document.activeElement === document.querySelector('.task-ai-panel textarea')", 'AI generator keyboard focus');
    await set('.task-ai-panel textarea', 'Prepare release notes for a fictional demo.');
    await click('Generate preview');
    await until("!!document.querySelector('.task-ai-results h3, .task-ai-panel [role=alert]')", 'slow AI task preview');
    assert.equal(await evaluate("document.querySelector('.task-ai-results h3')?.textContent"), 'AI release task',
      'A valid Gemini response arriving after the ordinary client deadline must appear in the preview');
    assert.equal(await evaluate("[...document.querySelectorAll('tbody a')].some(link => link.textContent === 'AI release task')"), false);
    await click('Use suggestion');
    await until("document.querySelector('#task-title-input')?.value === 'AI release task'", 'AI prefilled task editor');
    assert.equal(await evaluate("document.querySelector('#task-description-input').value"), 'Prepare the release notes.');
    assert.equal(await evaluate("document.querySelector('#task-priority-input').value"), 'MEDIUM');
    await set("#task-title-input", "Browser task");
    await evaluate("document.querySelector('#task-title-input').form.requestSubmit()");
    await until("[...document.querySelectorAll('tbody a')].some(link => link.textContent === 'Browser task')", "created list");
    await click("Browser task");
    await until("!!document.querySelector('#task-title')", "detail");
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Edit task')", "edit action");
    await until("!!document.querySelector('select[name=activityCategory]') && !!document.querySelector('#task-comment-body')", 'activity filters and comment editor');
    await set('select[name=activityCategory]', 'comments');
    await click('Apply activity filters');
    await until("document.querySelector('.task-activity')?.textContent.includes('No matching activity.')", 'active comment filter');
    await set('#task-comment-body', 'Unsaved comment while editing the task');
    await click("Edit task");
    await until("!!document.querySelector('#task-title-input')", "edit form");
    assert.equal(await evaluate("document.querySelector('#task-status-input').value"), 'TODO');
    const parallelStatus = await command('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `
      fetch('/api' + location.pathname, { method: 'PATCH',
        headers: { 'X-TaskFlow-Request': '1', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'IN_PROGRESS' }),
      }).then(response => response.status)` });
    assert.equal(parallelStatus.result.value, 200);
    await set("#task-title-input", "Browser task edited");
    await set("#task-assignee-input", "1");
    await set("#task-deadline-input", "2030-01-02T10:30");
    await click("Save changes");
    await until("document.querySelector('#task-title')?.textContent === 'Browser task edited' && !document.querySelector('#task-title-input')", "saved detail");
    assert.equal(await evaluate("document.querySelector('.project-task-detail__fields [data-status]')?.dataset.status"), 'IN_PROGRESS', 'Saving unrelated fields preserves the concurrent status change');
    assert.equal(await evaluate("document.querySelector('select[name=activityCategory]').value"), 'comments');
    assert.equal(await evaluate("document.querySelector('#task-comment-body').value"), 'Unsaved comment while editing the task');
    await set('#task-comment-body', '');
    await click('Clear activity filters');
    await until("document.querySelector('.task-activity')?.textContent.includes('Updated task')", 'activity after task update');
    const requirements = '.task-requirements > .project-task-description';
    for (const [tool, preview, apply] of [
      ['Break down with AI', '.task-ai-steps li', 'Add steps to description'],
      ['Suggest description with AI', '.task-ai-panel .project-task-description', 'Use suggestion'],
      ['Suggest priority with AI', '.task-ai-panel [data-priority=HIGH]', 'Use suggestion'],
    ]) {
      const before = await evaluate(`document.querySelector(${text(requirements)}).textContent`);
      await until(`[...document.querySelectorAll('button')].some(button => button.textContent === ${text(tool)})`, tool);
      await click(tool);
      await until("!!document.querySelector('.task-ai-panel textarea')", 'AI task context');
      assert.equal(await evaluate("document.querySelector('.task-ai-panel textarea').value"), '');
      await set('.task-ai-panel textarea', 'A fictional release is due today.');
      await click('Generate preview');
      await until(`!!document.querySelector(${text(preview)})`, `${tool} preview`);
      assert.equal(await evaluate(`document.querySelector(${text(requirements)}).textContent`), before);
      await click(apply);
      await until("!!document.querySelector('#task-description-input')", `${tool} confirmation form`);
      if (tool === 'Break down with AI') {
        assert.equal(await evaluate("document.querySelector('#task-description-input').value"),
          'Prepare the release notes.\n\nSuggested steps\n1. Collect the changes.\n2. Verify the release notes.');
      }
      assert.equal(await evaluate(`document.querySelector(${text(requirements)}).textContent`), before);
      await click('Save changes');
      if (tool === 'Suggest priority with AI') {
        await until("document.querySelector('.project-task-detail__fields [data-priority=HIGH]')?.textContent === 'High'", `${tool} saved`);
      } else {
        await until(`document.querySelector(${text(requirements)}).textContent.includes(${text(tool === 'Break down with AI' ? 'Suggested steps' : 'Verify the release package')})`, `${tool} saved`);
      }
    }
    await until("document.querySelector('.task-attachments')?.textContent.includes('No attachments yet.')", 'empty attachments');
    const pdfPath = join(profile, 'browser-report.pdf');
    writeFileSync(pdfPath, '%PDF-1.7\n1 0 obj <<>> endobj\n%%EOF');
    await command('DOM.enable');
    const document = await command('DOM.getDocument');
    const fileInput = await command('DOM.querySelector', { nodeId: document.root.nodeId, selector: '.task-requirements [data-attachment-file]' });
    await command('DOM.setFileInputFiles', { nodeId: fileInput.nodeId, files: [pdfPath] });
    await click('Upload attachment');
    await until("document.querySelector('.task-attachments .task-feed')?.textContent.includes('browser-report.pdf')", 'attachment uploaded');
    const downloads = join(profile, 'downloads');
    mkdirSync(downloads);
    await command('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });
    await click('Download browser-report.pdf');
    await until("document.querySelector('.task-attachments')?.textContent.includes('Download started: browser-report.pdf')", 'authorized blob download');
    await wait(() => existsSync(join(downloads, 'browser-report.pdf')), 'download saved');
    assert.equal(readFileSync(join(downloads, 'browser-report.pdf'), 'utf8'), readFileSync(pdfPath, 'utf8'));
    await click('Delete attachment');
    await click('Confirm delete attachment');
    await until("document.querySelector('.task-attachments')?.textContent.includes('No attachments yet.')", 'attachment removed');
    await click('New submission');
    await until("!!document.querySelector('[data-submission-body]')", 'private submission draft');
    await set('[data-submission-body]', 'Browser submitted results');
    await click('Edit task');
    await until("!!document.querySelector('#task-description-input')", 'task edit alongside a private draft');
    await set('#task-description-input', 'Updated requirements while drafting results');
    await click('Save changes');
    await until(`document.querySelector(${text(requirements)})?.textContent === 'Updated requirements while drafting results'`, 'requirements saved alongside draft');
    assert.equal(await evaluate("document.querySelector('[data-submission-body]').value"), 'Browser submitted results');
    await until("!!document.querySelector('.task-submission-draft [data-attachment-file]')", 'draft file permissions loaded');
    const submissionDocument = await command('DOM.getDocument');
    const submissionInput = await command('DOM.querySelector', { nodeId: submissionDocument.root.nodeId, selector: '.task-submission-draft [data-attachment-file]' });
    await command('DOM.setFileInputFiles', { nodeId: submissionInput.nodeId, files: [pdfPath] });
    let uploadRequestId: string | undefined;
    const uploadPaused = ({ data }: MessageEvent) => {
      const event = JSON.parse(String(data));
      if (event.method === 'Fetch.requestPaused' && event.params.request.method === 'POST') uploadRequestId = event.params.requestId;
    };
    ws.addEventListener('message', uploadPaused);
    await command('Fetch.enable', { patterns: [{ urlPattern: origin + '/api/projects/*/tasks/*/submissions/*/attachments*' }] });
    try {
      await evaluate("document.querySelector('.task-submission-draft .task-attachment-form button').click()");
      await wait(() => uploadRequestId, 'result file upload in flight');
      assert.equal(await evaluate("[...document.querySelectorAll('.task-submission-draft button')].find(button => button.textContent === 'Save draft')?.disabled"), true,
        'Saving is blocked during the result file upload');
      assert.equal(await evaluate("[...document.querySelectorAll('.task-submission-draft button')].find(button => button.textContent === 'Submit work')?.disabled"), true,
        'Submitting is blocked during the result file upload');
      await command('Fetch.continueRequest', { requestId: uploadRequestId });
    } finally {
      ws.removeEventListener('message', uploadPaused);
      await command('Fetch.disable');
    }
    await until("document.querySelector('.task-submission-draft .task-feed')?.textContent.includes('browser-report.pdf')", 'result attachment uploaded');
    await set('#task-comment-body', 'Public update while drafting');
    await click('Post comment');
    await until("document.querySelector('.task-activity')?.textContent.includes('Added comment')", 'activity refreshed after comment');
    assert.equal(await evaluate("document.querySelector('[data-submission-body]').value"), 'Browser submitted results');
    await click('Delete comment');
    await click('Confirm delete comment');
    await until("document.querySelector('.task-collaboration')?.textContent.includes('No comments yet.')", 'temporary drafting comment removed');
    await set('select[name=activityCategory]', 'submissions');
    await click('Apply activity filters');
    await set('#task-comment-body', 'Unsaved comment while submitting work');
    await click('Submit work');
    await until("!!document.querySelector('.task-submission-review')", 'submission awaiting owner review');
    await until("document.querySelector('.task-submission-list .task-feed')?.textContent.includes('browser-report.pdf')", 'submitted result includes the uploaded file');
    await until("document.querySelector('.task-activity')?.textContent.includes('Submitted work')", 'submission activity refreshed');
    assert.equal(await evaluate("document.querySelector('select[name=activityCategory]').value"), 'submissions');
    assert.equal(await evaluate("document.querySelector('#task-comment-body').value"), 'Unsaved comment while submitting work');
    assert.equal(await evaluate("document.querySelectorAll('.task-submission-list input[type=file]').length"), 0);
    await set('[data-review-note]', 'Please add the missing checks.');
    await click('Request changes');
    await until("document.querySelector('.task-submissions')?.textContent.includes('Changes requested') && [...document.querySelectorAll('button')].some(button => button.textContent === 'New submission')", 'requested changes');
    await click('New submission');
    await until("!!document.querySelector('[data-submission-body]')", 'revision draft');
    await set('[data-submission-body]', 'Browser revised results');
    await click('Submit work');
    await until("!!document.querySelector('.task-submission-review')", 'revision awaiting review');
    await click('Accept submission');
    await until("!!document.querySelector('[data-status=DONE]')", 'owner approved completion');
    await until("document.querySelectorAll('.task-submission-list > li').length === 2", 'two preserved submission versions');
    assert.equal(await evaluate("document.querySelector('select[name=activityCategory]').value"), 'submissions');
    assert.equal(await evaluate("document.querySelector('#task-comment-body').value"), 'Unsaved comment while submitting work');
    await click('Clear activity filters');
    await set('.task-actions .task-status-control select', 'IN_PROGRESS');
    await until("!!document.querySelector('[data-status=IN_PROGRESS]')", 'reopened task');
    await set('#task-comment-body', '<img src=x onerror=alert(1)> Browser comment');
    await click('Post comment');
    await until("document.querySelector('.task-collaboration .task-comment-text')?.textContent.includes('Browser comment')", 'posted comment');
    assert.equal(await evaluate("document.querySelectorAll('.task-collaboration .task-comment-text img').length"), 0);
    await click('Edit comment');
    await set('#task-comment-body', 'Browser comment edited');
    await click('Save comment');
    await until("document.querySelector('.task-collaboration .task-comment-text')?.textContent === 'Browser comment edited'", 'edited comment');
    await until("document.querySelector('.task-activity')?.textContent.includes('Edited comment')", 'comment edit activity refreshed');
    await set('select[name=activityCategory]', 'comments');
    await click('Apply activity filters');
    await until("document.querySelectorAll('.activity-summary').length > 0 && [...document.querySelectorAll('.activity-summary')].every(item => item.textContent.toLowerCase().includes('comment'))", 'activity category filter');
    await evaluate("document.querySelector('.activity-timeline details').open = true");
    assert.equal(await evaluate("document.querySelector('.activity-changes').textContent.includes('Before') && document.querySelector('.activity-changes').textContent.includes('After')"), true);
    assert.equal(await evaluate("document.querySelectorAll('.activity-changes img').length"), 0);
    await set('select[name=activityActor]', '1');
    await set('input[name=activityFrom]', '2020-01-01');
    await set('input[name=activityTo]', '2020-01-02');
    await click('Apply activity filters');
    await until("document.querySelector('.task-activity')?.textContent.includes('No matching activity.')", 'activity actor/date filter');
    await click('Clear activity filters');
    await until("document.querySelector('.task-activity')?.textContent.includes('Created task')", 'activity filters cleared');
    await evaluate("document.querySelector('.tf-notification-toggle').click()");
    await until("document.querySelector('.tf-notification-panel')?.textContent.includes('Browser task edited')", 'assignment notification');
    const collaborationHeight = await evaluate('document.documentElement.scrollHeight');
    const collaborationShot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 800, height: collaborationHeight, scale: 1 } });
    writeFileSync(join(profile, 'task-collaboration.png'), Buffer.from(collaborationShot.data, 'base64'));
    console.log('Collaboration screenshot', join(profile, 'task-collaboration.png'));
    await click('Mark as read');
    await until("document.querySelector('.tf-notification-panel') && ![...document.querySelectorAll('.tf-notification-panel button')].some(button => button.textContent === 'Mark as read')", 'notification read state');
    await evaluate("document.querySelector('.tf-notification-filter input').click()");
    await until("document.querySelector('.tf-notification-panel')?.textContent.includes('No notifications yet.')", 'unread-only notification filter');
    await evaluate("document.querySelector('.tf-notification-toggle').click()");
    await click('Delete comment');
    await click('Confirm delete comment');
    await until("document.querySelector('.task-collaboration')?.textContent.includes('No comments yet.')", 'deleted comment');
    await click('Project overview');
    await until("[...document.querySelectorAll('.project-stat dd')].some(value => value.textContent === '1')", 'dashboard task count');
    await until("[...document.querySelectorAll('.project-table a')].some(link => link.textContent === 'Browser task edited')", 'dashboard task link');
    await click('Browser task edited');
    await until("!!document.querySelector('#task-title')", 'dashboard to task');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/tasks/me\"]').click()");
    await until("document.querySelector('h1')?.textContent === 'My Tasks'", "my tasks");
    await until("[...document.querySelectorAll('li a')].some(link => link.textContent === 'Browser task edited')", "assigned task");
    await click('Show calendar');
    await until("!!document.querySelector('.deadline-calendar')", 'assigned calendar');
    await set('.deadline-calendar-toolbar input[type=date]', '2030-01-02');
    await until("document.querySelector('.deadline-calendar-agenda')?.textContent.includes('Browser task edited')", 'assigned deadline agenda');
    assert.equal(await evaluate("document.querySelector('.deadline-calendar h2').textContent"), 'January 2030');
    assert.equal(await evaluate("document.querySelectorAll('.deadline-calendar-day').length"), 42);
    await click('Week');
    assert.equal(await evaluate("document.querySelectorAll('.deadline-calendar-day').length"), 7);
    await click('Next');
    await until("document.querySelector('.deadline-calendar-agenda')?.textContent.includes('No tasks due on this date.')", 'empty following week');
    await click('Previous');
    await until("document.querySelector('.deadline-calendar-agenda')?.textContent.includes('Browser task edited')", 'previous week');
    await click("Browser task edited");
    await until("!!document.querySelector('#task-title')", "return detail");
    await click("Back to tasks");
    await until("!!document.querySelector('.task-filters[aria-label=\"Task filters\"]')", "filters");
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
    await click('Show calendar');
    await until("!!document.querySelector('.deadline-calendar')", 'mobile project calendar');
    await set('.deadline-calendar-toolbar input[type=date]', '2030-01-02');
    await until("document.querySelector('.deadline-calendar-agenda')?.textContent.includes('Browser task edited')", 'project deadline day');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    assert.equal(await evaluate("[...document.querySelectorAll('.deadline-calendar-day')].every(button => button.getBoundingClientRect().height >= 44)"), true);
    const calendarShot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 375, height: await evaluate('document.documentElement.scrollHeight'), scale: 1 } });
    writeFileSync(join(profile, 'deadline-calendar.png'), Buffer.from(calendarShot.data, 'base64'));
    console.log('Calendar screenshot', join(profile, 'deadline-calendar.png'));
    await evaluate("document.querySelector('.tf-notification-toggle').focus(); document.querySelector('.tf-notification-toggle').click()");
    await until("!!document.querySelector('.tf-notification-panel')", 'mobile notifications');
    assert.equal(await evaluate("document.querySelector('.tf-notification-panel').getBoundingClientRect().left >= 0"), true);
    await evaluate("document.querySelector('.tf-notification-toggle').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))");
    assert.equal(await evaluate("document.querySelector('.tf-notification-toggle').getAttribute('aria-expanded')"), 'false');
    await click('Menu');
    assert.equal(await evaluate("document.querySelector('.tf-navigation-toggle').getAttribute('aria-expanded')"), 'true');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/account\"]').click()");
    await until("document.querySelector('#profile-heading') && document.querySelector('[aria-labelledby=profile-heading]')?.textContent.includes('Job title')", 'profile in shared mobile layout');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Edit profile');
    assert.equal(await evaluate("!document.querySelector('#profile-editor [required]') && [...document.querySelectorAll('#profile-editor input, #profile-editor textarea')].every(field => field.labels.length && field.getAttribute('aria-describedby'))"), true);
    await set('#profile-phone', 'invalid');
    await set('#profile-title', 'a'.repeat(81));
    await set('#profile-bio', 'a'.repeat(301));
    await click('Save changes');
    await until("document.activeElement.id === 'profile-phone' && document.querySelectorAll('#profile-editor .tf-field-error').length === 3", 'profile validation and focus');
    await set('#profile-phone', '123');
    await until("document.querySelector('#profile-phone').getAttribute('aria-invalid') === 'true'", 'profile preserves an invalid phone error');
    await set('#profile-phone', '+84 912 345 678');
    await set('#profile-title', 'Điều phối dự án');
    await set('#profile-bio', 'Giới thiệu kiểm thử');
    await mockApiResponse('/api/users/me', () => click('Save changes'), 400,
      { success: false, message: 'Invalid profile data', fields: ['bio', 'phoneNumber'] },
      "document.querySelector('#profile-editor').getAttribute('aria-busy') === 'true'");
    await until("document.activeElement.id === 'profile-phone' && document.querySelectorAll('#profile-editor .tf-field-error').length === 2", 'server errors mapped in form order');
    await set('#profile-phone', '+84912345678');
    await until("document.querySelectorAll('#profile-editor .tf-field-error').length === 1 && document.querySelector('#profile-bio').getAttribute('aria-invalid') === 'true'", 'unrelated server error preserved');
    await set('#profile-bio', 'Giới thiệu kiểm thử ');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Save changes');
    await until("!document.querySelector('#profile-editor') && document.querySelector('.tf-profile-notice')?.textContent.includes('Profile updated')", 'profile saved');
    await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await command('Page.reload');
    await until("performance.getEntriesByType('navigation')[0]?.type === 'reload' && document.querySelector('[aria-labelledby=profile-heading]')?.textContent.includes('+84912345678') && document.querySelector('.tf-profile-bio')?.textContent === 'Giới thiệu kiểm thử' && document.querySelector('[aria-labelledby=access-heading]')?.textContent.includes('Sign-in email') && document.documentElement.scrollWidth <= innerWidth", 'profile and account details persisted after reload');
    await click('Edit profile');
    await set('#profile-phone', '');
    await set('#profile-bio', '');
    await click('Save changes');
    await until("document.querySelector('.tf-profile-bio')?.textContent === 'Not provided' && document.querySelector('.tf-profile-notice')?.textContent.includes('Profile updated')", 'optional fields cleared');
    console.log('Chrome passed private profile editing, validation, persistence and optional field clearing at 375px and 1440px.');
    await until("document.querySelectorAll('.tf-account-sessions li').length === 2", 'current session and another active session');
    const sessionModal = "document.querySelector('dialog:modal[aria-labelledby=confirm-session-revocation]')";
    await evaluate("[...document.querySelectorAll('.tf-account-sessions button')].find(b => b.textContent === 'Revoke session').scrollIntoView({block:'end'})");
    await click('Revoke session');
    assert.equal(await evaluate(`(() => {
      const dialog = ${sessionModal};
      const button = dialog?.querySelector('button');
      if (!button || document.activeElement !== button) return false;
      const bounds = button.getBoundingClientRect();
      return bounds.top >= 0 && bounds.bottom <= innerHeight && button.textContent === 'Cancel';
    })()`), true, 'Selecting a session must reveal and focus its confirmation inside the viewport');
    await click('Cancel');
    await until(`!${sessionModal} && document.querySelectorAll('.tf-account-sessions li').length === 2`, 'cancel preserves both sessions');
    await click('Revoke session');
    await command('Fetch.enable', { patterns: [{ urlPattern: origin + '/api/auth/sessions/*' }] });
    try {
      await click('Confirm');
      await until(`${sessionModal}?.querySelector('button:disabled') && ${sessionModal}.textContent.includes('Working')`, 'in-flight revocation feedback');
      await until(`${sessionModal}?.querySelector('[role=alert]') && !${sessionModal}.querySelector('button:disabled')`, 'stalled DELETE times out and releases confirmation controls');
      await click('Cancel');
    } finally {
      await command('Fetch.disable');
    }
    await click('Revoke session');
    await click('Confirm');
    await until("document.querySelectorAll('.tf-account-sessions li').length === 1 && document.querySelector('[aria-labelledby=sessions-heading] [role=status]')?.textContent.includes('Session revoked')", 'other session revoked without disconnecting the current browser');
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await evaluate("document.querySelector('button[aria-controls=workspace-navigation]').click()");
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/tasks/me\"]').click()");
    await until("document.querySelector('h1')?.textContent === 'My Tasks'", 'mobile menu task navigation');
    await until("[...document.querySelectorAll('.my-tasks a')].some(link => link.textContent === 'Browser task edited')", 'mobile assigned task loaded');
    await click('Browser task edited');
    await until("!!document.querySelector('#task-title')", 'mobile task detail');
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Break down with AI')", 'mobile AI tools');
    await click('Break down with AI');
    assert.equal(await evaluate("document.querySelector('.task-ai-panel textarea').getBoundingClientRect().right <= innerWidth"), true);
    await click('Close AI tools');
    assert.equal(await evaluate("document.querySelectorAll('main').length"), 1);
    await click('Back to tasks');
    await until("!!document.querySelector('.task-filters[aria-label=\"Task filters\"]')", 'mobile task list');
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
    console.log("Chrome passed the four AI previews and confirmed saves, mobile AI controls, shared login, project creation, member invitation, project-to-task navigation, create/edit/assign/status, requirement/result attachments, private drafts, revision requests, second submissions, owner acceptance, preserved versions, comments/activity/notifications, dashboard counts and task links, My Tasks, week/month calendars, title filter, mobile Kanban, and deletion.");

    await command('Page.navigate', { url: origin + '/account' });
    await until("document.querySelector('.tf-account-sessions li')?.textContent.includes('Current session')", 'session list on mobile');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Sign out of all devices');
    await click('Confirm');
    await until("location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('Signed out of all devices')", 'signed out of all sessions');
    await wait(() => evaluate("location.pathname === '/login' && !!document.querySelector('#password')", passwordTabSession), 'revoke all signs out the other password tab');
    await command('Target.closeTarget', { targetId: passwordTab });
    console.log('Chrome passed the active session list, individual revocation and sign-out from all devices.');
    await command('Page.navigate', { url: origin + '/login?qa=admin' });
    await until("location.search === '?qa=admin' && !!document.querySelector('#email')", 'fresh Admin login');
    await set('#email', admin.adminEmail);
    await set('#password', password);
    await evaluate("document.querySelector('#email').form.requestSubmit()");
    await until("location.pathname === '/account' && !!document.querySelector('.tf-sidebar-admin')", 'Admin signed in');
    await click('Menu');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/admin/users\"]').click()");

    const row = (email: string) => `[...document.querySelectorAll('.tf-admin-table tbody tr')].find(row => row.querySelector('.tf-admin-email')?.textContent === ${text(email)})`;
    const rowButton = (email: string, label: string) => `Array.from((${row(email)})?.querySelectorAll('button') ?? []).find(button => button.textContent.trim() === ${text(label)})`;
    const clickRow = (email: string, label: string) => evaluate(`(${rowButton(email, label)}).click()`);
    await until("!!document.querySelector('.tf-admin-search input')", 'Admin user search loaded');
    async function findAdminUser(email: string) {
      await set('.tf-admin-search input', email);
      await until(`!!(${row(email)})`, 'matching Admin user loaded');
    }
    for (const email of [admin.adminEmail, admin.protectedEmail]) {
      await findAdminUser(email);
      assert.equal(await evaluate(`(${rowButton(email, 'Lock')})?.disabled && (${rowButton(email, 'Grant admin access')})?.disabled`), true);
    }
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);

    await findAdminUser(admin.targetEmail);
    await clickRow(admin.targetEmail, 'Lock');
    await click('Confirm');
    await until(`!!(${rowButton(admin.targetEmail, 'Unlock')})`, 'USER locked through Admin UI');
    assert.equal(await evaluate(`(${rowButton(admin.targetEmail, 'Grant admin access')})?.disabled`), true);
    await clickRow(admin.targetEmail, 'Unlock');
    await click('Confirm');
    await until(`!!(${rowButton(admin.targetEmail, 'Lock')})`, 'USER unlocked through Admin UI');

    await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await clickRow(admin.targetEmail, 'Lock');
    await admin.promoteTarget();
    await click('Confirm');
    await until("document.querySelector('dialog [role=alert]')?.textContent.includes('You cannot lock another administrator account.')", 'stale lock dialog reports Admin protection');
    await click('Cancel');
    await until(`(${rowButton(admin.targetEmail, 'Lock')})?.disabled`, 'promoted Admin protected after list refresh');
    console.log('Chrome passed account protection, USER lock and unlock, and the localized server rejection after a concurrent promotion.');
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/admin/projects\"]').click()");
    await until("document.querySelector('h1')?.textContent === 'Project management' && [...document.querySelectorAll('tbody tr')].some(row => row.textContent.includes('Browser integration project'))", 'English project administration');
    await evaluate("[...document.querySelectorAll('tbody tr')].find(row => row.textContent.includes('Browser integration project')).querySelector('a').click()");
    await until("document.querySelector('#task-progress-title')?.textContent === 'Task progress'", 'English admin project detail');
    assert.equal(await evaluate("[...document.querySelectorAll('button')].some(button => button.textContent.includes('Delete project'))"), false);
    await evaluate("document.querySelector('.tf-signout').click()");
    await until("location.pathname === '/login'", 'Admin signed out from the current session');

    const storedSession = await command('Network.setCookie', {
      name: 'taskflow-session', value: passwordChange.token, url: origin, path: '/', httpOnly: true, sameSite: 'Lax',
    });
    assert.equal(storedSession.success, true);
    await command('Page.navigate', { url: origin + '/account' });
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Change password' && !button.disabled)", 'password change available for password account');
    await click('Change password');
    await until("!!document.querySelector('#password-editor')", 'password change form');
    await checkForm('#password-editor', { currentPassword: 'current TaskFlow password', newPassword: 'Different from', confirmNewPassword: 'exactly' });
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await checkForm('#password-editor', { currentPassword: 'current TaskFlow password', newPassword: '72 UTF-8 bytes', confirmNewPassword: 'exactly' });
    await captureForm('auth-change-mobile');
    await command('Emulation.clearDeviceMetricsOverride');
    await evaluate("document.querySelector('#password-editor').requestSubmit()");
    await until("document.activeElement.id === 'currentPassword' && document.querySelector('#currentPassword-message')?.getAttribute('role') === 'alert'", 'password change client-side validation');
    await set('#currentPassword', 'incorrect-fixture-password');
    await set('#newPassword', 'incorrect-fixture-password');
    await until("document.querySelector('#newPassword-message').textContent.includes('different')", 'password reuse error');
    await set('#newPassword', passwordChange.newPassword);
    await set('#confirmNewPassword', passwordChange.newPassword);
    await evaluate("document.querySelector('#password-editor').requestSubmit()");
    await until("document.activeElement.id === 'currentPassword' && document.querySelector('#currentPassword-message')?.textContent.includes('is incorrect')", 'current password rejection shown at the correct field');
    await set('#currentPassword', password);
    await evaluate("document.querySelector('#password-editor').requestSubmit()");
    await until("location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('Password changed')", 'password change forces sign-in again');
    assert.equal(await evaluate("sessionStorage.getItem('taskflow.auth.token')"), null);
    console.log('Chrome passed authenticated password change, field validation, current-password rejection and session clearing.');
  } finally { ws?.close(); chrome.kill(); vite.kill(); }
}
