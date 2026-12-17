import assert from "node:assert/strict";

export function browserHeaders(origin = process.env.CLIENT_URL ?? "http://localhost:5173") {
  return { Origin: origin, "X-TaskFlow-Request": "1" };
}

export function issuedCookie(headers: Headers) {
  const cookie = headers.getSetCookie().find(value => /^(?:__Host-)?taskflow-session=ey/.test(value));
  assert(cookie, "Login must issue a TaskFlow session cookie");
  return cookie;
}

export function issuedJwt(headers: Headers) {
  return issuedCookie(headers).match(/^[^=]+=([^;]+)/)![1];
}
