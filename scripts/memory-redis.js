// In-memory stand-in for the @upstash/redis client, for tests and `npm run dev:local`
// only. Never imported by api/ or server/: production state lives in Upstash.
//
// It mimics Upstash's serialization (objects are stored as JSON, and every value that
// parses as JSON comes back parsed) and counts commands like Upstash bills them.

const serialize = (v) => (typeof v === "string" ? v : JSON.stringify(v));
const parse = (s) => {
  if (s === null || s === undefined) return null;
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
};

const UNLOCK = /redis\.call\("get", KEYS\[1\]\) == ARGV\[1\]/;

export class MemoryRedis {
  constructor() {
    this.data = new Map(); // key → { type, value, expiresAt }
    this.commands = 0;
    this.log = [];
  }

  #count(name) {
    this.commands += 1;
    this.log.push(name);
  }

  #entry(key) {
    const e = this.data.get(key);
    if (e && e.expiresAt !== null && e.expiresAt <= Date.now()) {
      this.data.delete(key);
      return undefined;
    }
    return e;
  }

  #typed(key, type, create) {
    let e = this.#entry(key);
    if (e && e.type !== type) throw new Error(`WRONGTYPE ${key} is a ${e.type}, not a ${type}`);
    if (!e && create) {
      e = { type, value: type === "set" ? new Set() : new Map(), expiresAt: null };
      this.data.set(key, e);
    }
    return e;
  }

  resetCount() {
    this.commands = 0;
    this.log = [];
  }

  ttl(key) {
    const e = this.#entry(key);
    if (!e) return -2;
    return e.expiresAt === null ? -1 : Math.ceil((e.expiresAt - Date.now()) / 1000);
  }

  async ping() {
    this.#count("ping");
    return "PONG";
  }

  async get(key) {
    this.#count("get");
    const e = this.#entry(key);
    if (e && e.type !== "string") throw new Error(`WRONGTYPE ${key}`);
    return e ? parse(e.value) : null;
  }

  async set(key, value, opts = {}) {
    this.#count("set");
    if (opts.nx && this.#entry(key)) return null;
    const ms = opts.px ?? (opts.ex !== undefined ? opts.ex * 1000 : null);
    this.data.set(key, { type: "string", value: serialize(value), expiresAt: ms === null ? null : Date.now() + ms });
    return "OK";
  }

  async mget(...keys) {
    this.#count("mget");
    return keys.flat().map((k) => {
      const e = this.#entry(k);
      return e && e.type === "string" ? parse(e.value) : null;
    });
  }

  async del(...keys) {
    this.#count("del");
    let n = 0;
    for (const k of keys.flat()) if (this.#entry(k) && this.data.delete(k)) n += 1;
    return n;
  }

  async expire(key, seconds) {
    this.#count("expire");
    const e = this.#entry(key);
    if (!e) return 0;
    e.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  async sadd(key, ...members) {
    this.#count("sadd");
    const set = this.#typed(key, "set", true).value;
    let n = 0;
    for (const m of members.flat()) if (!set.has(serialize(m)) && set.add(serialize(m))) n += 1;
    return n;
  }

  async srem(key, ...members) {
    this.#count("srem");
    const e = this.#typed(key, "set", false);
    if (!e) return 0;
    let n = 0;
    for (const m of members.flat()) if (e.value.delete(serialize(m))) n += 1;
    if (e.value.size === 0) this.data.delete(key);
    return n;
  }

  async smembers(key) {
    this.#count("smembers");
    const e = this.#typed(key, "set", false);
    return e ? [...e.value].map(parse) : [];
  }

  async scard(key) {
    this.#count("scard");
    return this.#typed(key, "set", false)?.value.size ?? 0;
  }

  async hsetnx(key, field, value) {
    this.#count("hsetnx");
    const hash = this.#typed(key, "hash", true).value;
    if (hash.has(field)) return 0;
    hash.set(field, serialize(value));
    return 1;
  }

  async incr(key) {
    this.#count("incr");
    const e = this.#entry(key);
    if (e && e.type !== "string") throw new Error(`WRONGTYPE ${key}`);
    const n = Number(e ? parse(e.value) : 0) + 1;
    this.data.set(key, { type: "string", value: String(n), expiresAt: e?.expiresAt ?? null });
    return n;
  }

  async hset(key, values) {
    this.#count("hset");
    const hash = this.#typed(key, "hash", true).value;
    let n = 0;
    for (const [field, value] of Object.entries(values)) {
      if (!hash.has(field)) n += 1;
      hash.set(field, serialize(value));
    }
    return n;
  }

  async hget(key, field) {
    this.#count("hget");
    const e = this.#typed(key, "hash", false);
    return e && e.value.has(field) ? parse(e.value.get(field)) : null;
  }

  async hdel(key, ...fields) {
    this.#count("hdel");
    const e = this.#typed(key, "hash", false);
    if (!e) return 0;
    let n = 0;
    for (const f of fields.flat()) if (e.value.delete(f)) n += 1;
    if (e.value.size === 0) this.data.delete(key);
    return n;
  }

  async hkeys(key) {
    this.#count("hkeys");
    const e = this.#typed(key, "hash", false);
    return e ? [...e.value.keys()] : [];
  }

  async hgetall(key) {
    this.#count("hgetall");
    const e = this.#typed(key, "hash", false);
    if (!e || e.value.size === 0) return null;
    return Object.fromEntries([...e.value].map(([f, v]) => [f, parse(v)]));
  }

  async eval(script, keys, args) {
    this.#count("eval");
    if (!UNLOCK.test(script)) throw new Error("MemoryRedis only supports the unlock script.");
    const e = this.#entry(keys[0]);
    if (e && e.value === serialize(args[0])) {
      this.data.delete(keys[0]);
      return 1;
    }
    return 0;
  }

  pipeline() {
    const queue = [];
    const pipe = new Proxy(
      {},
      {
        get: (_, name) => {
          if (name === "exec") {
            return async () => {
              const out = [];
              for (const [method, args] of queue) out.push(await this[method](...args));
              return out;
            };
          }
          if (name === "length") return () => queue.length;
          if (typeof this[name] !== "function") return undefined;
          return (...args) => {
            queue.push([name, args]);
            return pipe;
          };
        },
      },
    );
    return pipe;
  }

  // Single process: a pipeline is already atomic here.
  multi() {
    return this.pipeline();
  }
}
