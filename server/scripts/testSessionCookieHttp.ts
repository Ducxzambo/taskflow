import assert from "node:assert/strict";
import { browserHeaders } from "./sessionHttpFixture.js";

export async function verifySessionCookieHttp(
  base: string, projectId: number, tokens: { owner: string; member: string; outsider: string; admin: string }, ownerId: number,
) {
  const origin = process.env.CLIENT_URL!;
  const name = origin.startsWith("https:") || process.env.NODE_ENV === "production" ? "__Host-taskflow-session" : "taskflow-session";
  const cookie = (token: string) => name + "=" + token;
  const { issueAuthSession } = await import("../src/services/authSessionService.js");
  let checks = 0;
  async function check(method: string, path: string, status: number, headers: HeadersInit = {}, body?: object) {
    const response = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", ...headers },
      body: body && JSON.stringify(body), signal: AbortSignal.timeout(8_000),
    });
    assert.equal(response.status, status, method + " " + path);
    checks++;
    return response;
  }

  for (const headers of [{}, { Origin: origin }, browserHeaders("https://foreign.example.test")]) {
    await check("POST", "/auth/login", 403, headers, { email: "untrusted@example.test", password: "irrelevant" });
    await check("PATCH", "/users/me", 403, { ...headers, Cookie: cookie(tokens.owner) }, { fullName: "Untrusted write" });
    await check("POST", "/auth/logout", 403, { ...headers, Cookie: cookie(tokens.owner) });
  }
  await check("POST", "/AUTH/LOGIN/", 403, {}, { email: "untrusted@example.test", password: "irrelevant" });
  await check("GET", "/auth/me", 401, { Cookie: cookie(tokens.owner) + "; " + cookie(tokens.outsider) });
  const current = await check("GET", "/auth/me", 200, { Cookie: cookie(tokens.owner) });
  assert.equal(current.headers.get("Cache-Control"), "no-store");
  const currentUser = await current.json();
  assert.equal(currentUser.data.id, ownerId);
  assert(Number.isFinite(Date.parse(currentUser.expiresAt)));
  await check("GET", "/admin/users", 403, { Cookie: cookie(tokens.owner) });
  await check("GET", "/admin/users", 200, { Cookie: cookie(tokens.admin) });
  const tasks = `/projects/${projectId}/tasks`;
  await check("GET", tasks, 200, { Cookie: cookie(tokens.owner) });
  await check("GET", tasks, 200, { Cookie: cookie(tokens.member) });
  await check("GET", tasks, 404, { Cookie: cookie(tokens.outsider) });
  await check("POST", tasks, 403, { ...browserHeaders(), Cookie: cookie(tokens.member) }, {
    title: "Member cannot assign tasks to another participant", priority: "MEDIUM", assigneeId: ownerId,
  });

  const isolated = await issueAuthSession(ownerId);
  assert(isolated);
  const logout = await check("POST", "/auth/logout", 204, { ...browserHeaders(), Cookie: cookie(isolated.token) });
  assert(logout.headers.getSetCookie().some(value => value.startsWith(name + "=;") && value.includes("HttpOnly")));
  await check("GET", "/auth/me", 401, { Cookie: cookie(isolated.token) });
  await check("GET", "/auth/me", 200, { Cookie: cookie(tokens.owner) });
  console.log(`${checks} cookie HTTP checks passed for CSRF, security headers, role boundaries and session revocation.`);
  return checks;
}
