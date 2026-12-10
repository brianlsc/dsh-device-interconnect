// src/host/index.ts
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir, hostname, userInfo } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
var inject = ["webServer", "connection"];
var STATE_PATH = "/api/device-interconnect/state";
var UPDATE_PATH = "/api/device-interconnect/update";
var UPDATE_REPO = "brianlsc/dsh-device-interconnect";
var PLUGIN_VERSION = "0.3.2";
var packageRoot = fileURLToPath(new URL("../", import.meta.url));
var packageDataDir = join(packageRoot, "data");
var stateDir = process.env.DSH_DEVICE_INTERCONNECT_DIR ?? join(process.env.DSH_HOME ?? join(homedir(), ".dsh"), "device-interconnect");
var deviceFile = join(stateDir, "device.json");
var relayFile = join(stateDir, "relay.json");
var tokenFile = join(stateDir, "relay-token.json");
var identityFile = join(stateDir, "relay-identity.json");
var OFFLINE_STATUS = {
  configured: false,
  connected: false,
  url: null,
  error: null,
  lastSync: null
};
function defaultDeviceName() {
  try {
    const user = userInfo().username;
    if (user.length > 0) {
      if (process.platform === "darwin") return `${user} \u7684 Mac`;
      if (process.platform === "win32") return `${user} \u7684 PC`;
      return `${user} \u7684\u7535\u8111`;
    }
  } catch {
  }
  return hostname().replace(/\.local$/i, "");
}
function platformLabel() {
  if (process.platform === "darwin") return "macOS";
  if (process.platform === "win32") return "Windows";
  return "Linux";
}
var CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function deriveCode(deviceId) {
  const digest = createHash("sha256").update(`dsh-device-interconnect:${deviceId}`).digest();
  let code = "";
  for (let index = 0; code.length < 8; index += 2) {
    const high = digest[index] ?? 0;
    const low = digest[index + 1] ?? 0;
    code += CODE_ALPHABET[(high * 256 + low) % CODE_ALPHABET.length];
  }
  return code;
}
async function readJson(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return void 0;
    throw error;
  }
}
async function writeJson(file, value) {
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}
`, "utf8");
  await rename(temporary, file);
}
async function writeSecretJson(file, value) {
  await mkdir(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}
`, { encoding: "utf8", mode: 384 });
  await rename(temporary, file);
}
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
var migrationTask;
function migrateLegacyState() {
  migrationTask ??= (async () => {
    await mkdir(stateDir, { recursive: true });
    for (const name of ["device.json", "relay.json", "relay-token.json", "relay-identity.json"]) {
      const target = join(stateDir, name);
      const legacy = join(packageDataDir, name);
      if (existsSync(target) || !existsSync(legacy)) continue;
      await copyFile(legacy, target);
      await chmod(target, 384);
    }
  })();
  return migrationTask;
}
var identityTask;
function identity() {
  identityTask ??= (async () => {
    await migrateLegacyState();
    const stored = await readJson(deviceFile);
    const record = isRecord(stored) ? stored : {};
    const id = typeof record.deviceId === "string" && record.deviceId.length > 0 ? record.deviceId : randomUUID();
    const name = typeof record.name === "string" && record.name.length > 0 ? record.name : defaultDeviceName();
    const code = typeof record.code === "string" && /^[A-Z0-9]{8}$/.test(record.code) ? record.code : deriveCode(id);
    const platform = platformLabel();
    const next = { deviceId: id, name, code, platform };
    const changed = record.deviceId !== id || record.name !== name || record.code !== code;
    if (changed) await writeJson(deviceFile, next);
    return { id, name, platform, code };
  })();
  return identityTask;
}
function toPeerDevice(value) {
  if (!isRecord(value)) return void 0;
  const { id, name, platform, code, online, lastSeen } = value;
  if (typeof id !== "string" || id.length === 0) return void 0;
  if (typeof name !== "string" || name.length === 0) return void 0;
  if (typeof platform !== "string" || platform.length === 0) return void 0;
  if (typeof code !== "string" || code.length === 0) return void 0;
  return {
    id,
    name,
    platform,
    code,
    online: online === true,
    lastSeen: typeof lastSeen === "string" && lastSeen.length > 0 ? lastSeen : null
  };
}
async function readDevices() {
  const stored = await readJson(join(packageDataDir, "devices.json"));
  if (stored === void 0) return [];
  const list = Array.isArray(stored) ? stored : isRecord(stored) ? stored.devices : void 0;
  if (!Array.isArray(list)) {
    throw new Error('data/devices.json must be an array or an object with a "devices" array');
  }
  return list.flatMap((entry) => {
    const device = toPeerDevice(entry);
    return device === void 0 ? [] : [device];
  });
}
async function readRelayConfig() {
  const raw = await readJson(relayFile);
  if (raw === void 0) return void 0;
  if (!isRecord(raw) || typeof raw.url !== "string" || typeof raw.bootstrapToken !== "string") {
    throw new Error('relay.json must contain "url" and "bootstrapToken"');
  }
  const url = raw.url.replace(/\/+$/, "");
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('relay.json "url" is not a valid URL');
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error('relay.json "url" must use http or https');
  }
  if (raw.bootstrapToken.length < 16) {
    throw new Error('relay.json "bootstrapToken" is too short');
  }
  return { url, bootstrapToken: raw.bootstrapToken };
}
async function readRelayToken() {
  const raw = await readJson(tokenFile);
  if (!isRecord(raw)) return void 0;
  const { url, deviceId, token } = raw;
  if (typeof url !== "string" || typeof deviceId !== "string" || typeof token !== "string") return void 0;
  return { url, deviceId, token };
}
async function ensureRelayIdentity() {
  const file = identityFile;
  const stored = await readJson(file);
  if (isRecord(stored) && typeof stored.publicKey === "string" && /^[A-Za-z0-9_-]{32,128}$/.test(stored.publicKey) && typeof stored.privateKeyPem === "string") {
    return { publicKey: stored.publicKey, privateKeyPem: stored.privateKeyPem };
  }
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const spki = publicKey.export({ format: "der", type: "spki" });
  const raw = spki.subarray(spki.length - 32);
  const next = {
    publicKey: raw.toString("base64url"),
    privateKeyPem: privateKey.export({ format: "pem", type: "pkcs8" }).toString()
  };
  await writeSecretJson(file, next);
  return next;
}
function toRelayDevice(value) {
  if (!isRecord(value)) return void 0;
  const { id, name, platform, online, lastSeenAt } = value;
  if (typeof id !== "string" || typeof name !== "string" || typeof platform !== "string") return void 0;
  return {
    id,
    name,
    platform,
    online: online === true,
    lastSeenAt: typeof lastSeenAt === "string" && lastSeenAt.length > 0 ? lastSeenAt : null
  };
}
function peerUrl(relayUrl) {
  const url = new URL("/peer", relayUrl);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}
function errorText(error) {
  return error instanceof Error ? error.message : String(error);
}
var RelayClient = class {
  constructor(log) {
    this.log = log;
  }
  config;
  token;
  identity;
  devices = [];
  status = OFFLINE_STATUS;
  socket;
  disposed = false;
  refreshing = false;
  attempt = 0;
  retryTimer;
  pollTimer;
  /** Begin enrollment without blocking plugin activation. */
  start() {
    void this.bootstrap();
  }
  /** Close timers and sockets; safe to call more than once. */
  dispose() {
    this.disposed = true;
    if (this.retryTimer !== void 0) clearTimeout(this.retryTimer);
    if (this.pollTimer !== void 0) clearInterval(this.pollTimer);
    this.retryTimer = void 0;
    this.pollTimer = void 0;
    this.closeSocket();
  }
  /** Current relay state for the HTTP route. */
  getStatus() {
    return { ...this.status };
  }
  /** Relay devices mapped for the page, or undefined when no relay is configured. */
  peerDevices() {
    if (!this.status.configured) return void 0;
    return this.devices.map((device) => ({
      id: device.id,
      name: device.name,
      platform: device.platform,
      code: deriveCode(`relay:${device.id}`),
      online: device.online,
      lastSeen: device.lastSeenAt
    }));
  }
  async bootstrap() {
    if (this.disposed) return;
    try {
      await migrateLegacyState();
      const config = await readRelayConfig();
      if (config === void 0) {
        this.status = OFFLINE_STATUS;
        return;
      }
      this.config = config;
      this.status = {
        configured: true,
        connected: false,
        url: config.url,
        error: null,
        lastSync: null
      };
      this.identity = await identity();
      await this.ensureToken();
      if (this.disposed || this.config !== config) return;
      this.connect();
      void this.refresh();
    } catch (error) {
      this.status = {
        configured: this.config !== void 0,
        connected: false,
        url: this.config?.url ?? null,
        error: errorText(error),
        lastSync: null
      };
      this.log(`device-interconnect relay: ${errorText(error)}`);
      this.scheduleRetry();
    }
  }
  async ensureToken() {
    if (this.config === void 0 || this.identity === void 0) return void 0;
    if (this.token !== void 0) return this.token;
    const stored = await readRelayToken();
    if (stored !== void 0 && stored.url === this.config.url && stored.deviceId === this.identity.id) {
      this.token = stored.token;
      return this.token;
    }
    await this.register();
    return this.token;
  }
  async register() {
    if (this.config === void 0 || this.identity === void 0) return;
    const relayIdentity = await ensureRelayIdentity();
    const response = await fetch(new URL("/api/v1/devices/register", this.config.url), {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.config.bootstrapToken}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({
        deviceId: this.identity.id,
        name: this.identity.name,
        platform: this.identity.platform,
        publicKey: relayIdentity.publicKey,
        role: "host",
        version: PLUGIN_VERSION
      }),
      signal: AbortSignal.timeout(15e3)
    });
    if (!response.ok) throw new Error(`relay register failed: HTTP ${response.status}`);
    const body = await response.json();
    if (!isRecord(body) || typeof body.token !== "string" || body.token.length === 0) {
      throw new Error("relay register returned no device token");
    }
    this.token = body.token;
    await writeSecretJson(tokenFile, {
      url: this.config.url,
      deviceId: this.identity.id,
      token: body.token
    });
  }
  async fetchDevices(token) {
    if (this.config === void 0) throw new Error("relay is not configured");
    return fetch(new URL("/api/v1/devices", this.config.url), {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15e3)
    });
  }
  async refresh() {
    if (this.disposed || this.config === void 0 || this.refreshing) return;
    this.refreshing = true;
    try {
      let token = await this.ensureToken();
      if (token === void 0) return;
      let response = await this.fetchDevices(token);
      if (response.status === 401) {
        this.token = void 0;
        await this.register();
        token = this.token;
        if (token === void 0) return;
        response = await this.fetchDevices(token);
      }
      if (!response.ok) throw new Error(`relay list failed: HTTP ${response.status}`);
      const body = await response.json();
      const list = isRecord(body) && Array.isArray(body.devices) ? body.devices : [];
      this.devices = list.flatMap((entry) => {
        const device = toRelayDevice(entry);
        return device === void 0 ? [] : [device];
      });
      this.status = {
        ...this.status,
        configured: true,
        error: null,
        lastSync: (/* @__PURE__ */ new Date()).toISOString()
      };
    } catch (error) {
      this.status = { ...this.status, error: errorText(error) };
      this.log(`device-interconnect relay: ${errorText(error)}`);
    } finally {
      this.refreshing = false;
    }
  }
  connect() {
    if (this.disposed || this.config === void 0 || this.token === void 0) return;
    if (typeof WebSocket === "undefined") {
      this.status = { ...this.status, error: "WebSocket is unavailable in this Host" };
      this.scheduleRetry();
      return;
    }
    this.closeSocket();
    let socket;
    try {
      socket = new WebSocket(peerUrl(this.config.url));
    } catch (error) {
      this.status = { ...this.status, error: errorText(error) };
      this.scheduleRetry();
      return;
    }
    this.socket = socket;
    socket.onmessage = (event) => {
      this.handleFrame(event.data);
    };
    socket.onerror = () => {
      this.status = { ...this.status, error: "relay WebSocket error" };
    };
    socket.onclose = () => {
      if (this.socket === socket) this.socket = void 0;
      this.status = { ...this.status, connected: false };
      if (this.pollTimer !== void 0) clearInterval(this.pollTimer);
      this.pollTimer = void 0;
      this.scheduleRetry();
    };
  }
  closeSocket() {
    const socket = this.socket;
    this.socket = void 0;
    if (socket === void 0) return;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    socket.close();
  }
  handleFrame(data) {
    let message;
    try {
      message = JSON.parse(String(data));
    } catch {
      return;
    }
    if (!isRecord(message) || typeof message.type !== "string") return;
    switch (message.type) {
      case "hello":
        this.send({ type: "hello", deviceId: this.identity?.id, token: this.token });
        break;
      case "hello.ack":
        this.status = { ...this.status, connected: true, error: null };
        this.attempt = 0;
        this.startPolling();
        void this.refresh();
        break;
      case "presence":
        this.applyPresence(message);
        break;
      case "ping":
        this.send({ type: "pong" });
        break;
      case "error":
        this.status = {
          ...this.status,
          error: typeof message.code === "string" ? message.code : "relay error"
        };
        break;
      default:
        break;
    }
  }
  applyPresence(message) {
    const id = typeof message.deviceId === "string" ? message.deviceId : void 0;
    if (id === void 0) return;
    const existing = this.devices.find((device) => device.id === id);
    if (existing === void 0) {
      void this.refresh();
      return;
    }
    existing.online = message.online === true;
    if (typeof message.lastSeenAt === "string") existing.lastSeenAt = message.lastSeenAt;
  }
  send(value) {
    const socket = this.socket;
    if (socket !== void 0 && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value));
  }
  startPolling() {
    if (this.pollTimer !== void 0) clearInterval(this.pollTimer);
    this.pollTimer = setInterval(() => {
      void this.refresh();
    }, 3e4);
    this.pollTimer.unref();
  }
  scheduleRetry() {
    if (this.disposed || this.retryTimer !== void 0) return;
    const delay = Math.min(3e4, 1e3 * 2 ** Math.min(this.attempt, 5));
    this.attempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = void 0;
      void this.bootstrap();
    }, delay);
    this.retryTimer.unref();
  }
};
var relayClient;
var updateCache;
function versionParts(value) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value);
  if (match === null) return [0, 0, 0];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
function isNewerVersion(latest, current) {
  const left = versionParts(latest);
  const right = versionParts(current);
  for (let index = 0; index < 3; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    if (a !== b) return a > b;
  }
  return false;
}
async function checkUpdate() {
  const now = Date.now();
  if (updateCache !== void 0 && now - updateCache.at < 6e4) return updateCache.value;
  const checkedAt = new Date(now).toISOString();
  const headers = {
    accept: "application/vnd.github+json",
    "user-agent": "dsh-device-interconnect"
  };
  try {
    let response = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(1e4)
    });
    let tag;
    let url;
    let publishedAt = null;
    if (response.ok) {
      const body = await response.json();
      if (isRecord(body)) {
        tag = typeof body.tag_name === "string" ? body.tag_name : void 0;
        url = typeof body.html_url === "string" ? body.html_url : void 0;
        publishedAt = typeof body.published_at === "string" ? body.published_at : null;
      }
    } else if (response.status === 404) {
      response = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/tags?per_page=1`, {
        headers,
        signal: AbortSignal.timeout(1e4)
      });
      if (response.ok) {
        const body = await response.json();
        const first = Array.isArray(body) ? body[0] : void 0;
        if (isRecord(first) && typeof first.name === "string") tag = first.name;
      }
    }
    if (tag === void 0) throw new Error(`GitHub update check failed: HTTP ${response.status}`);
    const latest = tag.replace(/^v/, "");
    const value = {
      current: PLUGIN_VERSION,
      latest,
      available: isNewerVersion(latest, PLUGIN_VERSION),
      url: url ?? `https://github.com/${UPDATE_REPO}/releases/tag/${tag}`,
      publishedAt,
      checkedAt,
      error: null
    };
    updateCache = { at: now, value };
    return value;
  } catch (error) {
    return {
      current: PLUGIN_VERSION,
      latest: null,
      available: false,
      url: `https://github.com/${UPDATE_REPO}/releases`,
      publishedAt: null,
      checkedAt,
      error: errorText(error)
    };
  }
}
async function readState() {
  const [self, localDevices] = await Promise.all([identity(), readDevices()]);
  const relayDevices = relayClient?.peerDevices();
  return {
    self,
    devices: relayDevices ?? localDevices,
    relay: relayClient?.getStatus() ?? OFFLINE_STATUS,
    diagnostics: {
      version: PLUGIN_VERSION,
      dataDir: packageDataDir,
      stateDir,
      relayFile,
      relayFileExists: existsSync(relayFile),
      source: relayDevices === void 0 ? "local" : "relay",
      packageRoot
    }
  };
}
function apply(ctx) {
  const client = new RelayClient((message) => ctx.logger?.warn?.(message));
  relayClient = client;
  ctx.effect(() => {
    client.start();
    return () => {
      client.dispose();
      if (relayClient === client) relayClient = void 0;
    };
  }, "device-interconnect: relay client");
  ctx.effect(() => ctx.webServer.register({
    kind: "exact",
    path: UPDATE_PATH,
    handler: async (req, res) => {
      const rejection = ctx.connection.requestRejection(req);
      if (rejection !== void 0) {
        res.statusCode = rejection;
        res.end();
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.setHeader("allow", "GET, HEAD");
        res.statusCode = 405;
        res.end();
        return;
      }
      const body = JSON.stringify(await checkUpdate());
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(req.method === "HEAD" ? void 0 : body);
    }
  }), "device-interconnect: GET /api/device-interconnect/update");
  ctx.effect(() => ctx.webServer.register({
    kind: "exact",
    path: STATE_PATH,
    handler: async (req, res) => {
      const rejection = ctx.connection.requestRejection(req);
      if (rejection !== void 0) {
        res.statusCode = rejection;
        res.end();
        return;
      }
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.setHeader("allow", "GET, HEAD");
        res.statusCode = 405;
        res.end();
        return;
      }
      try {
        const body = JSON.stringify(await readState());
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.setHeader("cache-control", "no-store");
        res.end(req.method === "HEAD" ? void 0 : body);
      } catch (error) {
        ctx.logger?.warn?.(`device-interconnect: cannot read data: ${String(error)}`);
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.statusCode = 500;
        res.end(JSON.stringify({ code: "read-failed", message: String(error) }));
      }
    }
  }), "device-interconnect: GET /api/device-interconnect/state");
}
export {
  apply,
  inject
};
