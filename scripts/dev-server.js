// Local development without the Vercel CLI: `npm run dev:local`.
//
// Serves the React app (Vite, with hot reload) and the API function on one port,
// rewriting /api/<path> to /api?route=<path> like vercel.json does.
//
// Redis: uses Upstash when KV_REST_API_URL and KV_REST_API_TOKEN are set (for example
// in .env.local after `vercel env pull`); otherwise an in-memory stand-in, so you can
// try the app with no accounts at all. Pass --memory to force the in-memory one.
// This script is for development only and is never deployed.

import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { createServer as createVite } from "vite";

try {
  process.loadEnvFile(".env.local");
} catch {
  // no .env.local: fine
}

const { setRedis } = await import("../server/store.js");
const { default: api } = await import("../api/index.js");

const memory = process.argv.includes("--memory") || !(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
if (memory) {
  const { MemoryRedis } = await import("./memory-redis.js");
  setRedis(new MemoryRedis());
}
if (!process.env.ADMIN_EMAIL) process.env.ADMIN_EMAIL = "admin@example.com";
if (!process.env.ADMIN_PASSWORD) process.env.ADMIN_PASSWORD = "dev";

const port = Number(process.env.PORT) || 3000;

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function handleApi(req, res) {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const route = url.pathname.replace(/^\/api\/?/, "");
  if (route) url.searchParams.set("route", route);
  url.pathname = "/api";

  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  }
  headers.set("x-real-ip", req.socket.remoteAddress || ""); // as Vercel does
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const request = new Request(url, { method: req.method, headers, body: hasBody ? await readBody(req) : undefined });

  const response = await api.fetch(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

let vite;
const server = createServer((req, res) => {
  if (req.url === "/api" || req.url.startsWith("/api/") || req.url.startsWith("/api?")) {
    handleApi(req, res).catch((err) => {
      console.error(err);
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Dev server error.", code: "server_error", serverNow: Date.now() }));
    });
    return;
  }
  vite.middlewares(req, res);
});
// Hot reload runs on this same port (several dev servers can run side by side).
vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: "spa" });

server.listen(port, "0.0.0.0", () => {
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === "IPv4" && !i.internal)
    .map((i) => i.address);
  console.log(`\n  Knowlers (local dev)\n`);
  console.log(`  Players:    http://localhost:${port}/`);
  console.log(`  Dashboard:  http://localhost:${port}/host`);
  for (const ip of lan) console.log(`  On Wi-Fi:   http://${ip}:${port}/host  (open the dashboard here so the QR code works for phones)`);
  console.log(`\n  Redis:      ${memory ? "in memory (resets when this server stops)" : "Upstash (from .env.local)"}`);
  const local = process.env.ADMIN_PASSWORD === "dev";
  console.log(`  Admin:      ${process.env.ADMIN_EMAIL} / ${local ? '"dev" (set ADMIN_EMAIL and ADMIN_PASSWORD to change them)' : "ADMIN_PASSWORD from the environment"}`);
  console.log(`  Key prefix: ${process.env.QUIZ_KEY_PREFIX || "quiz"}\n`);
});
