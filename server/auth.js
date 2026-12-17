// Admin sign-in with an email and a password (ADMIN_EMAIL, ADMIN_PASSWORD).
// A successful sign-in returns a session token signed with HMAC-SHA256, so checking
// it costs no Redis command. The signing key is derived from the email, the password
// and SESSION_SECRET: changing any of them signs everyone out.

import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { SESSION_MS } from "./config.js";

const sha = (text) => createHash("sha256").update(text, "utf8").digest();
const b64 = (data) => Buffer.from(data).toString("base64url");

// → { email, password }, or null when the server isn't configured.
export function adminConfig() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  return email && password ? { email, password } : null;
}

function signingKey(config) {
  return sha(`knowlers-session\n${process.env.SESSION_SECRET || ""}\n${config.email}\n${config.password}`);
}

function sign(config, payload) {
  return createHmac("sha256", signingKey(config)).update(payload).digest();
}

// Compares both fields in constant time; the email ignores case and spaces around it.
export function checkLogin(config, email, password) {
  const givenEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const givenPassword = typeof password === "string" ? password : "";
  const emailOk = timingSafeEqual(sha(givenEmail), sha(config.email));
  const passwordOk = timingSafeEqual(sha(givenPassword), sha(config.password));
  return emailOk && passwordOk;
}

export function createSession(config, now) {
  const expiresAt = now + SESSION_MS;
  const payload = b64(JSON.stringify({ e: config.email, x: expiresAt }));
  return { token: `${payload}.${b64(sign(config, payload))}`, email: config.email, expiresAt };
}

// → { email, expiresAt } for a valid, unexpired token; otherwise null.
export function verifySession(config, token, now) {
  if (typeof token !== "string" || token.length > 512) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expected = sign(config, payload);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (data?.e !== config.email || !(Number(data.x) > now)) return null;
  return { email: data.e, expiresAt: data.x };
}
