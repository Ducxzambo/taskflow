import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createServer } from 'node:net';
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
    const set = (selector: string, value: string) => evaluate(`(() => { const input = document.querySelector(${text(selector)}); const proto = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${text(value)}); input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true})); })()`);

    async function mockGoogleResponse(path: string, trigger: () => Promise<unknown>, status: number, response: object, loading: string) {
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
        await until(loading, 'Google loading feedback');
        await command('Fetch.fulfillRequest', {
          requestId, responseCode: status,
          responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
          body: Buffer.from(JSON.stringify(response)).toString('base64'),
        });
      } finally {
        ws!.removeEventListener('message', listener);
        await command('Fetch.disable');
      }
    }

    await command('Page.navigate', { url: origin + '/register' });
    await until("document.querySelector('.tf-google-button img')?.naturalWidth > 0", 'Google button and local brand image on register');
    await mockGoogleResponse('/api/auth/google/start', () => click('Đăng nhập bằng Google'), 503,
      { success: false, code: 'google-unavailable' }, "document.querySelector('.tf-google-button')?.disabled === true");
    await until("document.querySelector('[role=alert]')?.textContent.includes('Đăng nhập bằng Google hiện chưa khả dụng')", 'localized Google error');
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'email' && document.querySelector('#email-error')?.textContent.includes('Nhập địa chỉ email')", 'registration custom validation');
    assert.equal(await evaluate("!!document.querySelector('input[required]') || !!document.querySelector('#password')"), false);
    const registrationEmail = 'browser-verification@example.test';
    await set('#email', registrationEmail);
    await click('Gửi liên kết xác minh');
    await until("location.pathname === '/verify-email' && document.querySelector('h1')?.textContent === 'Kiểm tra email của bạn'", 'verification inbox instructions');
    await click('Gửi lại liên kết');
    await until("document.querySelector('form')?.getAttribute('aria-busy') === 'false' && !!document.querySelector('[role=status]')", 'generic resend feedback');
    const verifiedLinkToken = mail.token('verify-email', registrationEmail);
    assert(verifiedLinkToken, 'The browser verification fixture must capture the mail token');
    const verificationUrl = `${origin}/verify-email#token=${verifiedLinkToken}`;
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 760, deviceScaleFactor: 1, mobile: true });
    await command('Page.navigate', { url: verificationUrl });
    await until("!!document.querySelector('#fullName') && location.hash === ''", 'browser scrubs the verification fragment');
    assert.equal(await evaluate("document.documentElement.scrollWidth === innerWidth && !document.querySelector('input[required]')"), true);
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'fullName' && document.querySelector('#password-message')?.getAttribute('role') === 'alert'", 'setup field errors');
    await set('#fullName', 'Browser Verification');
    await set('#password', 'browser-verification-password');
    await set('#confirmation', 'browser-verification-password');
    await click('Xác minh và tạo tài khoản');
    await until("document.querySelector('h1')?.textContent === 'Xác minh thành công'", 'confirmed browser verification');
    await command('Page.navigate', { url: verificationUrl });
    await until("!!document.querySelector('#fullName') && location.hash === ''", 'browser verification replay form');
    await set('#fullName', 'Browser Verification');
    await set('#password', 'browser-verification-password');
    await set('#confirmation', 'browser-verification-password');
    await click('Xác minh và tạo tài khoản');
    await until("[...document.querySelectorAll('[role=status]')].some(element => element.textContent.includes('đã được sử dụng'))", 'browser replay feedback');
    await command('Emulation.clearDeviceMetricsOverride');
    console.log('Chrome passed email registration, resend, fragment removal, mobile validation, verification and replay feedback.');
    await command('Page.navigate', { url: origin + '/auth/google/callback?error=access_denied' });
    await until("location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('Bạn đã hủy đăng nhập bằng Google')", 'localized cancellation');
    assert.equal(await evaluate("!!document.querySelector('.tf-google-button')"), true);
    await mockGoogleResponse('/api/auth/google/complete', () => command('Page.navigate', { url: origin + '/auth/google/callback?code=qa-code&state=qa-state' }), 200,
      { success: true, data: googleSession }, "document.querySelector('#google-title')?.textContent.includes('Đang xác thực với Google') && !location.search");
    await until("location.pathname === '/account' && document.body.textContent.includes('Tài khoản này chưa có mật khẩu TaskFlow')", 'Google session and Google-only account UI');
    await until("document.body.textContent.includes('Đã xác minh')", 'read-only verification status for Google profile');
    await evaluate("document.querySelector('.tf-signout').click()");
    await until("location.pathname === '/login'", 'Google session logout');
    console.log('Chrome passed Google buttons, loading, localized error and cancellation, callback session handoff and Google-only account UI.');

    await click('Quên mật khẩu?');
    await until("location.pathname === '/forgot-password' && document.querySelector('h1')?.textContent === 'Quên mật khẩu'", 'forgot password from login');
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'email' && !!document.querySelector('#email-error')", 'recovery email validation');
    assert.equal(await evaluate("!!document.querySelector('input[required]')"), false);
    await set('#email', mail.recoveryEmail);
    await click('Gửi liên kết đặt lại mật khẩu');
    await until("document.querySelector('[role=status]')?.textContent.includes('Nếu địa chỉ đủ điều kiện')", 'generic recovery request feedback');
    await click('Gửi lại liên kết');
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
      await click('Lưu mật khẩu mới');
    }
    await openResetLink(resetToken);
    assert.equal(await evaluate("document.documentElement.scrollWidth === innerWidth && !document.querySelector('input[required]')"), true);
    await evaluate("document.querySelector('form').requestSubmit()");
    await until("document.activeElement.id === 'new-password' && document.querySelector('#new-password-message')?.getAttribute('role') === 'alert'", 'reset password field validation');
    await fillResetPasswords('incorrect-confirmation');
    await until("document.activeElement.id === 'confirm-password' && document.querySelector('#confirm-password-message')?.textContent.includes('chưa khớp')", 'reset confirmation mismatch');
    await fillResetPasswords();
    await until("document.querySelector('h1')?.textContent === 'Đặt lại mật khẩu thành công'", 'successful password reset');
    assert.equal(await evaluate("sessionStorage.getItem('taskflow.auth.token')"), null);
    await openResetLink(resetToken);
    await fillResetPasswords();
    await until("document.querySelector('[role=status]')?.textContent.includes('đã được sử dụng')", 'reset replay feedback');
    await openResetLink(mail.expiredResetToken);
    await fillResetPasswords();
    await until("document.querySelector('[role=alert]')?.textContent.includes('đã hết hạn')", 'expired reset feedback');
    await click('Yêu cầu liên kết mới');
    await until("location.pathname === '/forgot-password' && !!document.querySelector('#email')", 'return from expired reset to resend');
    await command('Emulation.clearDeviceMetricsOverride');
    console.log('Chrome passed forgot password, resend, mobile validation, fragment removal, reset without sign-in, replay and expiry.');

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
    await set("#task-deadline-input", "2030-01-02T10:30");
    await click("Save changes");
    await until("document.querySelector('#task-title')?.textContent === 'Browser task edited' && !document.querySelector('#task-title-input')", "saved detail");
    await until("document.querySelector('.task-collaboration')?.textContent.includes('Status changed from')", 'activity after task update');
    await until("document.querySelector('.task-attachments')?.textContent.includes('No attachments yet.')", 'empty attachments');
    const pdfPath = join(profile, 'browser-report.pdf');
    writeFileSync(pdfPath, '%PDF-1.7\n1 0 obj <<>> endobj\n%%EOF');
    await command('DOM.enable');
    const document = await command('DOM.getDocument');
    const fileInput = await command('DOM.querySelector', { nodeId: document.root.nodeId, selector: '#task-attachment-file' });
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
    await set('#task-comment-body', '<img src=x onerror=alert(1)> Browser comment');
    await click('Post comment');
    await until("document.querySelector('.task-comment-text')?.textContent.includes('Browser comment')", 'posted comment');
    assert.equal(await evaluate("document.querySelectorAll('.task-comment-text img').length"), 0);
    await click('Edit comment');
    await set('#task-comment-body', 'Browser comment edited');
    await click('Save comment');
    await until("document.querySelector('.task-comment-text')?.textContent === 'Browser comment edited'", 'edited comment');
    await evaluate("document.querySelector('.tf-notification-toggle').click()");
    await until("document.querySelector('.tf-notification-panel')?.textContent.includes('Browser task edited')", 'assignment notification');
    const collaborationHeight = await evaluate('document.documentElement.scrollHeight');
    const collaborationShot = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 800, height: collaborationHeight, scale: 1 } });
    writeFileSync(join(profile, 'task-collaboration.png'), Buffer.from(collaborationShot.data, 'base64'));
    console.log('Collaboration screenshot', join(profile, 'task-collaboration.png'));
    await click('Đánh dấu đã đọc');
    await until("document.querySelector('.tf-notification-panel') && ![...document.querySelectorAll('.tf-notification-panel button')].some(button => button.textContent === 'Đánh dấu đã đọc')", 'notification read state');
    await evaluate("document.querySelector('.tf-notification-filter input').click()");
    await until("document.querySelector('.tf-notification-panel')?.textContent.includes('Chưa có thông báo.')", 'unread-only notification filter');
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
    await until("document.querySelector('#profile-heading') && document.querySelector('[aria-labelledby=profile-heading]')?.textContent.includes('Chức danh')", 'profile in shared mobile layout');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Chỉnh sửa hồ sơ');
    assert.equal(await evaluate("!document.querySelector('#profile-editor [required]') && [...document.querySelectorAll('#profile-editor input, #profile-editor textarea')].every(field => field.labels.length && field.getAttribute('aria-describedby'))"), true);
    await set('#profile-phone', 'invalid');
    await set('#profile-title', 'a'.repeat(81));
    await set('#profile-bio', 'a'.repeat(301));
    await click('Lưu thay đổi');
    await until("document.activeElement.id === 'profile-phone' && document.querySelectorAll('#profile-editor .tf-field-error').length === 3", 'profile validation and focus');
    await set('#profile-phone', '+84 912 345 678');
    await set('#profile-title', 'Điều phối dự án');
    await set('#profile-bio', 'Giới thiệu kiểm thử');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Lưu thay đổi');
    await until("!document.querySelector('#profile-editor') && document.querySelector('.tf-profile-notice')?.textContent.includes('Đã cập nhật hồ sơ')", 'profile saved');
    await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await command('Page.reload');
    await until("document.querySelector('[aria-labelledby=profile-heading]')?.textContent.includes('+84912345678') && document.querySelector('.tf-profile-bio')?.textContent === 'Giới thiệu kiểm thử'", 'profile values persisted after reload');
    assert.equal(await evaluate("document.querySelector('[aria-labelledby=access-heading]')?.textContent.includes('Email đăng nhập') && document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Chỉnh sửa hồ sơ');
    await set('#profile-phone', '');
    await set('#profile-bio', '');
    await click('Lưu thay đổi');
    await until("document.querySelector('.tf-profile-bio')?.textContent === 'Chưa điền' && document.querySelector('.tf-profile-notice')?.textContent.includes('Đã cập nhật hồ sơ')", 'optional fields cleared');
    console.log('Chrome passed private profile editing, validation, persistence and optional field clearing at 375px and 1440px.');
    await until("document.querySelectorAll('.tf-account-sessions li').length === 2", 'current session and another active session');
    const sessionModal = "document.querySelector('dialog:modal[aria-labelledby=confirm-session-revocation]')";
    await evaluate("[...document.querySelectorAll('.tf-account-sessions button')].find(b => b.textContent === 'Thu hồi phiên').scrollIntoView({block:'end'})");
    await click('Thu hồi phiên');
    assert.equal(await evaluate(`(() => {
      const dialog = ${sessionModal};
      const button = dialog?.querySelector('button');
      if (!button || document.activeElement !== button) return false;
      const bounds = button.getBoundingClientRect();
      return bounds.top >= 0 && bounds.bottom <= innerHeight && button.textContent === 'Hủy';
    })()`), true, 'Selecting a session must reveal and focus its confirmation inside the viewport');
    await click('Hủy');
    await until(`!${sessionModal} && document.querySelectorAll('.tf-account-sessions li').length === 2`, 'cancel preserves both sessions');
    await click('Thu hồi phiên');
    await command('Fetch.enable', { patterns: [{ urlPattern: origin + '/api/auth/sessions/*' }] });
    try {
      await click('Xác nhận');
      await until(`${sessionModal}?.querySelector('button:disabled') && ${sessionModal}.textContent.includes('Đang xử lý')`, 'in-flight revocation feedback');
      await until(`${sessionModal}?.querySelector('[role=alert]') && !${sessionModal}.querySelector('button:disabled')`, 'stalled DELETE times out and releases confirmation controls');
      await click('Hủy');
    } finally {
      await command('Fetch.disable');
    }
    await click('Thu hồi phiên');
    await click('Xác nhận');
    await until("document.querySelectorAll('.tf-account-sessions li').length === 1 && document.querySelector('[aria-labelledby=sessions-heading] [role=status]')?.textContent.includes('Đã thu hồi phiên')", 'other session revoked without disconnecting the current browser');
    await command('Emulation.setDeviceMetricsOverride', { width: 375, height: 812, deviceScaleFactor: 1, mobile: true });
    await evaluate("document.querySelector('button[aria-controls=workspace-navigation]').click()");
    await evaluate("document.querySelector('.tf-sidebar a[href=\"/tasks/me\"]').click()");
    await until("document.querySelector('h1')?.textContent === 'My Tasks'", 'mobile menu task navigation');
    await until("[...document.querySelectorAll('.my-tasks a')].some(link => link.textContent === 'Browser task edited')", 'mobile assigned task loaded');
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
    console.log("Chrome passed shared login, project creation, member invitation, project-to-task navigation, create/edit/assign/status, attachment upload/download/delete, comments/activity/notifications, dashboard counts and task links, My Tasks, week/month calendars and agendas, title filter, mobile Kanban, and deletion.");

    await command('Page.navigate', { url: origin + '/account' });
    await until("document.querySelector('.tf-account-sessions li')?.textContent.includes('Phiên hiện tại')", 'session list on mobile');
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
    await click('Đăng xuất khỏi tất cả thiết bị');
    await click('Xác nhận');
    await until("location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('Đã đăng xuất khỏi tất cả thiết bị')", 'signed out of all sessions');
    console.log('Chrome passed the active session list, individual revocation and sign-out from all devices.');
    await command('Page.navigate', { url: origin + '/login?qa=admin' });
    await until("location.search === '?qa=admin' && !!document.querySelector('#email')", 'fresh Admin login');
    await set('#email', admin.adminEmail);
    await set('#password', password);
    await evaluate("document.querySelector('#email').form.requestSubmit()");
    await until("location.pathname === '/account' && !!document.querySelector('.tf-sidebar-admin')", 'Admin signed in');
    await click('Điều hướng');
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
      assert.equal(await evaluate(`(${rowButton(email, 'Khóa')})?.disabled && (${rowButton(email, 'Cấp quyền quản trị')})?.disabled`), true);
    }
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);

    await findAdminUser(admin.targetEmail);
    await clickRow(admin.targetEmail, 'Khóa');
    await click('Xác nhận');
    await until(`!!(${rowButton(admin.targetEmail, 'Mở khóa')})`, 'USER locked through Admin UI');
    assert.equal(await evaluate(`(${rowButton(admin.targetEmail, 'Cấp quyền quản trị')})?.disabled`), true);
    await clickRow(admin.targetEmail, 'Mở khóa');
    await click('Xác nhận');
    await until(`!!(${rowButton(admin.targetEmail, 'Khóa')})`, 'USER unlocked through Admin UI');

    await command('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await clickRow(admin.targetEmail, 'Khóa');
    await admin.promoteTarget();
    await click('Xác nhận');
    await until("document.querySelector('dialog [role=alert]')?.textContent.includes('Bạn không thể khóa tài khoản quản trị viên khác.')", 'stale lock dialog reports Admin protection in Vietnamese');
    await click('Hủy');
    await until(`(${rowButton(admin.targetEmail, 'Khóa')})?.disabled`, 'promoted Admin protected after list refresh');
    console.log('Chrome passed account protection, USER lock and unlock, and the localized server rejection after a concurrent promotion.');
    await evaluate("document.querySelector('.tf-signout').click()");
    await until("location.pathname === '/login'", 'Admin signed out from the current session');

    await evaluate(`sessionStorage.setItem('taskflow.auth.token', ${text(passwordChange.token)})`);
    await command('Page.navigate', { url: origin + '/account' });
    await until("[...document.querySelectorAll('button')].some(button => button.textContent === 'Đổi mật khẩu' && !button.disabled)", 'password change available for password account');
    await click('Đổi mật khẩu');
    await until("!!document.querySelector('#password-editor')", 'password change form');
    assert.equal(await evaluate("!!document.querySelector('#password-editor input[required]')"), false);
    await evaluate("document.querySelector('#password-editor').requestSubmit()");
    await until("document.activeElement.id === 'currentPassword' && document.querySelector('#currentPassword-message')?.getAttribute('role') === 'alert'", 'password change client-side validation');
    await set('#currentPassword', 'incorrect-fixture-password');
    await set('#newPassword', passwordChange.newPassword);
    await set('#confirmNewPassword', passwordChange.newPassword);
    await evaluate("document.querySelector('#password-editor').requestSubmit()");
    await until("document.activeElement.id === 'currentPassword' && document.querySelector('#currentPassword-message')?.textContent.includes('không đúng')", 'current password rejection shown at the correct field');
    await set('#currentPassword', password);
    await evaluate("document.querySelector('#password-editor').requestSubmit()");
    await until("location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('Đổi mật khẩu thành công')", 'password change forces sign-in again');
    assert.equal(await evaluate("sessionStorage.getItem('taskflow.auth.token')"), null);
    console.log('Chrome passed authenticated password change, field validation, current-password rejection and session clearing.');
  } finally { ws?.close(); chrome.kill(); vite.kill(); }
}
