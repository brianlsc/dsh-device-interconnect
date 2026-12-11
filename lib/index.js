// src/host/index.ts
import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, copyFile, mkdir, mkdtemp, open, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { homedir, hostname, tmpdir, userInfo } from "node:os";
import * as zlib from "node:zlib";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
var inject = ["webServer", "connection"];
var STATE_PATH = "/api/device-interconnect/state";
var UPDATE_PATH = "/api/device-interconnect/update";
var AGENTS_PATH = "/api/device-interconnect/agents";
var UPDATE_REPO = "brianlsc/dsh-device-interconnect";
var PLUGIN_VERSION = "0.4.2";
var packageRoot = fileURLToPath(new URL("../", import.meta.url));
var packageDataDir = join(packageRoot, "data");
var stateDir = process.env.DSH_DEVICE_INTERCONNECT_DIR ?? join(process.env.DSH_HOME ?? join(homedir(), ".dsh"), "device-interconnect");
var deviceFile = join(stateDir, "device.json");
var relayFile = join(stateDir, "relay.json");
var tokenFile = join(stateDir, "relay-token.json");
var identityFile = join(stateDir, "relay-identity.json");
var dshHome = process.env.DSH_HOME ?? join(homedir(), ".dsh");
var dshSessionsRoot = join(dshHome, "sessions");
var workbuddyHome = join(homedir(), ".workbuddy");
var kimiDirs = [
  join(homedir(), "Library", "Application Support", "kimi-desktop", "kimi-agent"),
  join(homedir(), "Library", "Application Support", "Kimi"),
  join(homedir(), ".config", "kimi-desktop", "kimi-agent"),
  ...process.env.APPDATA === void 0 ? [] : [
    join(process.env.APPDATA, "kimi-desktop", "kimi-agent"),
    join(process.env.APPDATA, "Kimi")
  ],
  ...process.env.LOCALAPPDATA === void 0 ? [] : [
    join(process.env.LOCALAPPDATA, "kimi-desktop", "kimi-agent"),
    join(process.env.LOCALAPPDATA, "Kimi")
  ]
];
var kimiDaimonDirs = [
  join(homedir(), "Library", "Application Support", "kimi-desktop", "daimon-share", "daimon"),
  ...process.env.APPDATA === void 0 ? [] : [join(process.env.APPDATA, "kimi-desktop", "daimon-share", "daimon")],
  ...process.env.LOCALAPPDATA === void 0 ? [] : [join(process.env.LOCALAPPDATA, "kimi-desktop", "daimon-share", "daimon")]
];
var workbuddyDirs = [
  "/Applications/WorkBuddy.app",
  workbuddyHome,
  join(homedir(), "Library", "Application Support", "WorkBuddy"),
  join(homedir(), "Library", "Application Support", "com.tencent.workbuddy.mac"),
  ...process.env.APPDATA === void 0 ? [] : [
    join(process.env.APPDATA, "WorkBuddy"),
    join(process.env.APPDATA, "com.tencent.workbuddy.mac")
  ],
  ...process.env.LOCALAPPDATA === void 0 ? [] : [
    join(process.env.LOCALAPPDATA, "WorkBuddy"),
    join(process.env.LOCALAPPDATA, "com.tencent.workbuddy.mac")
  ]
];
var OFFLINE_STATUS = {
  configured: false,
  connected: false,
  url: null,
  error: null,
  lastSync: null
};
var agentsCache;
function cleanText(value) {
  return value.replace(/\s+/g, " ").trim();
}
function truncateText(value, max) {
  const text = cleanText(value);
  return text.length <= max ? text : `${text.slice(0, max - 1)}\u2026`;
}
function messageText(value) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.map((item) => {
    if (typeof item === "string") return item;
    if (isRecord(item) && typeof item.text === "string") return item.text;
    if (isRecord(item) && typeof item.content === "string") return item.content;
    return "";
  }).join("\n");
}
async function listFiles(root, depth) {
  if (depth < 0) return [];
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(path, depth - 1));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}
function decompressDshZstd(data) {
  const decompress = zlib.zstdDecompressSync;
  if (decompress === void 0) throw new Error("zstd is not available");
  const magic = Buffer.from([40, 181, 47, 253]);
  const offsets = [];
  let offset = 0;
  while (offset < data.length) {
    const found = data.indexOf(magic, offset);
    if (found < 0) break;
    offsets.push(found);
    offset = found + magic.length;
  }
  if (offsets.length <= 1) return decompress(data);
  const frames = [];
  for (let index = 0; index < offsets.length; index += 1) {
    const start = offsets[index] ?? 0;
    const end = offsets[index + 1] ?? data.length;
    frames.push(decompress(data.subarray(start, end)));
  }
  return Buffer.concat(frames);
}
async function readDshSession(file) {
  const info = await stat(file).catch(() => void 0);
  if (info === void 0 || info.size > 30 * 1024 * 1024) return null;
  let text;
  try {
    text = decompressDshZstd(await readFile(file)).toString("utf8");
  } catch {
    return null;
  }
  let id = basename(dirname(file));
  let cwd = null;
  let title = "";
  let firstUser = "";
  let lastAssistant = "";
  let count = 0;
  for (const line of text.split("\n")) {
    if (line.length === 0) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isRecord(record)) continue;
    if (record.type === "session") {
      if (typeof record.id === "string") id = record.id;
      if (typeof record.cwd === "string") cwd = record.cwd;
    } else if (record.type === "session/title" && isRecord(record.data)) {
      if (typeof record.data.title === "string") title = record.data.title;
    } else if (record.type === "user/message" && isRecord(record.data)) {
      count += 1;
      const textValue = messageText(record.data.content);
      if (firstUser === "" && textValue !== "") firstUser = textValue;
    } else if (record.type === "assistant/message" && isRecord(record.data) && isRecord(record.data.message)) {
      count += 1;
      const textValue = messageText(record.data.message.content);
      if (textValue !== "") lastAssistant = textValue;
    }
  }
  const summary = lastAssistant !== "" ? lastAssistant : firstUser;
  return {
    id,
    title: truncateText(title !== "" ? title : firstUser !== "" ? firstUser : id, 80),
    workspace: cwd,
    summary: summary === "" ? null : truncateText(summary, 220),
    updatedAt: new Date(info.mtimeMs).toISOString(),
    messageCount: count
  };
}
async function readDshAgent() {
  const detected = existsSync(dshSessionsRoot);
  const files = (await listFiles(dshSessionsRoot, 3)).filter((file) => file.endsWith("session.v4.jsonl.zstd"));
  const dated = await Promise.all(files.map(async (file) => ({
    file,
    mtime: (await stat(file).catch(() => void 0))?.mtimeMs ?? 0
  })));
  dated.sort((left, right) => right.mtime - left.mtime);
  const sessions = [];
  for (const item of dated.slice(0, 60)) {
    const session = await readDshSession(item.file).catch(() => null);
    if (session !== null) sessions.push(session);
  }
  const note = detected ? sessions.length === 0 ? "\u53D1\u73B0 DSH \u4F1A\u8BDD\u76EE\u5F55\uFF0C\u4F46\u6CA1\u6709\u53EF\u8BFB\u7684\u4F1A\u8BDD\u3002" : null : "\u672A\u53D1\u73B0 DSH \u4F1A\u8BDD\u76EE\u5F55\u3002";
  return { id: "dsh", name: "DeepSeek Harness", detected: detected || sessions.length > 0, sessions, note, source: dshSessionsRoot };
}
async function readKimiRows() {
  const root = kimiDaimonDirs.find((candidate) => existsSync(join(candidate, "agents", "main", "sessions", "hosted-logical", "conversations.sqlite")));
  if (root === void 0) return [];
  const sqlite = await loadSqlite();
  if (sqlite === void 0) return [];
  const source = join(root, "agents", "main", "sessions", "hosted-logical", "conversations.sqlite");
  const temp = await mkdtemp(join(tmpdir(), "dsh-kimi-"));
  try {
    await copyFile(source, join(temp, "conversations.sqlite"));
    for (const suffix of ["-wal", "-shm"]) {
      await copyFile(`${source}${suffix}`, join(temp, `conversations.sqlite${suffix}`)).catch(() => {
      });
    }
    const db = new sqlite.DatabaseSync(join(temp, "conversations.sqlite"), { readOnly: true });
    try {
      const rows = db.prepare(
        "SELECT conversation_id, title, first_user_text, first_assistant_text, workspace_path, updated_at_ms FROM conversations ORDER BY updated_at_ms DESC LIMIT 80"
      ).all();
      return rows.flatMap((raw) => {
        if (!isRecord(raw) || typeof raw.conversation_id !== "string") return [];
        return [{
          id: raw.conversation_id,
          title: typeof raw.title === "string" ? raw.title : null,
          firstUser: typeof raw.first_user_text === "string" ? raw.first_user_text : null,
          firstAssistant: typeof raw.first_assistant_text === "string" ? raw.first_assistant_text : null,
          workspace: typeof raw.workspace_path === "string" ? raw.workspace_path : null,
          updatedAt: epochTime(raw.updated_at_ms)
        }];
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  } finally {
    await rm(temp, { recursive: true, force: true }).catch(() => {
    });
  }
}
async function readKimiAgent() {
  const rows = await readKimiRows();
  const root = kimiDaimonDirs.find((candidate) => existsSync(join(candidate, "agents", "main", "sessions", "hosted-logical", "conversations.sqlite")));
  if (rows.length > 0) {
    const sessions2 = rows.map((row) => {
      const summary = row.firstAssistant !== null && row.firstAssistant !== "" ? row.firstAssistant : row.firstUser;
      return {
        id: row.id,
        title: truncateText(row.title !== null && row.title !== "" ? row.title : summary ?? row.id, 80),
        workspace: row.workspace,
        summary: summary === null || summary === "" ? null : truncateText(summary, 220),
        updatedAt: row.updatedAt,
        messageCount: 0
      };
    });
    return {
      id: "kimi",
      name: "Kimi",
      detected: true,
      sessions: sessions2.slice(0, 60),
      note: "\u8BFB\u53D6 Kimi \u672C\u5730 conversations.sqlite \u7684\u6807\u9898\u4E0E\u9996\u6761/\u672B\u6761\u6458\u8981\uFF1Bwire.jsonl \u6B63\u6587\u672A\u5C55\u793A\u3002",
      source: root === void 0 ? null : join(root, "agents", "main", "sessions", "hosted-logical", "conversations.sqlite")
    };
  }
  const dir = kimiDirs.find((candidate) => existsSync(join(candidate, "conversation-titles.json"))) ?? kimiDirs.find((candidate) => existsSync(candidate)) ?? null;
  if (dir === null) {
    return { id: "kimi", name: "Kimi", detected: root !== void 0, sessions: [], note: root === void 0 ? "\u672A\u68C0\u6D4B\u5230 Kimi \u672C\u5730\u6570\u636E\u76EE\u5F55\u3002" : "\u68C0\u6D4B\u5230 Kimi \u7D22\u5F15\uFF0C\u4F46\u65E0\u6CD5\u8BFB\u53D6\u4F1A\u8BDD\u8868\u3002", source: root === void 0 ? null : dir };
  }
  const titles = await readJson(join(dir, "conversation-titles.json"));
  const usage = await readJson(join(dir, "conversation-context-usage.json"));
  const sessions = [];
  if (isRecord(titles)) {
    for (const [key, value] of Object.entries(titles)) {
      if (typeof value !== "string") continue;
      const id = key.slice(key.lastIndexOf(":") + 1);
      const meta = isRecord(usage) && isRecord(usage[key]) ? usage[key] : void 0;
      const updatedAt = meta !== void 0 && typeof meta.updatedAt === "string" ? meta.updatedAt : null;
      sessions.push({ id, title: truncateText(value, 80), workspace: null, summary: null, updatedAt, messageCount: 0 });
    }
  }
  sessions.sort((left, right) => (right.updatedAt ?? "").localeCompare(left.updatedAt ?? ""));
  return {
    id: "kimi",
    name: "Kimi",
    detected: true,
    sessions: sessions.slice(0, 60),
    note: sessions.length === 0 ? "\u68C0\u6D4B\u5230 Kimi\uFF0C\u4F46\u672C\u5730\u6CA1\u6709\u53EF\u8BFB\u7684\u4F1A\u8BDD\u6807\u9898\u3002" : "\u8BFB\u53D6 Kimi \u65E7\u7248\u6807\u9898\u5143\u6570\u636E\uFF1B\u6B63\u6587\u672A\u8BFB\u53D6\u3002",
    source: dir
  };
}
async function readTail(file, maxBytes) {
  const info = await stat(file);
  if (info.size <= maxBytes) return readFile(file, "utf8");
  const handle = await open(file, "r");
  try {
    const start = Math.max(0, info.size - maxBytes);
    const buffer = Buffer.alloc(info.size - start);
    await handle.read(buffer, 0, buffer.length, start);
    const text = buffer.toString("utf8");
    const firstBreak = text.indexOf("\n");
    return firstBreak < 0 ? "" : text.slice(firstBreak + 1);
  } finally {
    await handle.close();
  }
}
function epochTime(value) {
  if (typeof value === "number" && Number.isFinite(value)) return new Date(value).toISOString();
  if (typeof value === "string" && /^\d+$/.test(value)) return new Date(Number(value)).toISOString();
  return typeof value === "string" ? value : null;
}
function parseWorkbuddyTranscript(text) {
  let aiTitle = "";
  let firstUser = "";
  let lastUser = "";
  let lastAgent = "";
  let messages = 0;
  for (const line of text.split("\n")) {
    if (line.length === 0) continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isRecord(record)) continue;
    if (record.type === "ai-title" && typeof record.title === "string") {
      aiTitle = record.title;
      continue;
    }
    if (record.type === "sessionUpdate" && isRecord(record.update)) {
      const kind = record.update.sessionUpdate;
      const textValue = messageText(record.update.content);
      if (kind === "agent_message_chunk" && textValue !== "") lastAgent = `${lastAgent}${textValue}`.slice(-4e3);
      else if (kind === "user_message_chunk" && textValue !== "") {
        if (firstUser === "") firstUser = textValue;
        lastUser = textValue;
      }
      continue;
    }
    if (record.type === "message" && typeof record.role === "string") {
      const textValue = messageText(record.content);
      if (textValue === "") continue;
      if (record.role === "user") {
        messages += 1;
        if (firstUser === "") firstUser = textValue;
        lastUser = textValue;
      } else if (record.role === "assistant" || record.role === "agent") {
        messages += 1;
        lastAgent = textValue;
      }
    }
  }
  const summary = lastAgent !== "" ? lastAgent : lastUser !== "" ? lastUser : firstUser;
  return {
    title: truncateText(aiTitle !== "" ? aiTitle : firstUser, 80),
    summary: summary === "" ? "" : truncateText(summary, 220),
    messages
  };
}
async function loadSqlite() {
  try {
    const name = "node:sqlite";
    const module = await import(name);
    if (isRecord(module) && typeof module.DatabaseSync === "function") return module;
  } catch {
    return void 0;
  }
  return void 0;
}
async function readWorkbuddyRows() {
  const sqlite = await loadSqlite();
  if (sqlite === void 0) return [];
  const temp = await mkdtemp(join(tmpdir(), "dsh-wb-"));
  try {
    await copyFile(join(workbuddyHome, "workbuddy.db"), join(temp, "workbuddy.db"));
    for (const suffix of ["-wal", "-shm"]) {
      await copyFile(join(workbuddyHome, `workbuddy.db${suffix}`), join(temp, `workbuddy.db${suffix}`)).catch(() => {
      });
    }
    const db = new sqlite.DatabaseSync(join(temp, "workbuddy.db"), { readOnly: true });
    try {
      const rows = db.prepare(
        "SELECT id, cwd, title, custom_title, last_activity_at FROM sessions WHERE deleted_at IS NULL ORDER BY last_activity_at DESC LIMIT 80"
      ).all();
      return rows.flatMap((raw) => {
        if (!isRecord(raw) || typeof raw.id !== "string") return [];
        const title = typeof raw.custom_title === "string" && raw.custom_title !== "" ? raw.custom_title : typeof raw.title === "string" ? raw.title : null;
        return [{
          id: raw.id,
          cwd: typeof raw.cwd === "string" ? raw.cwd : null,
          title,
          updatedAt: epochTime(raw.last_activity_at)
        }];
      });
    } finally {
      db.close();
    }
  } catch {
    return [];
  } finally {
    await rm(temp, { recursive: true, force: true }).catch(() => {
    });
  }
}
async function workbuddyFiles() {
  const files = (await listFiles(join(workbuddyHome, "projects"), 3)).filter((file) => file.endsWith(".jsonl"));
  const map = /* @__PURE__ */ new Map();
  for (const file of files) map.set(basename(file, ".jsonl"), file);
  return map;
}
async function readWorkbuddyAgent() {
  const source = workbuddyDirs.find((candidate) => existsSync(candidate)) ?? null;
  if (source === null) {
    return { id: "workbuddy", name: "WorkBuddy", detected: false, sessions: [], note: "\u672A\u68C0\u6D4B\u5230 WorkBuddy\u3002", source: null };
  }
  const files = await workbuddyFiles();
  const rows = await readWorkbuddyRows();
  const sessions = [];
  if (rows.length > 0) {
    for (const row of rows) {
      const file = files.get(row.id);
      const parsed = file === void 0 ? void 0 : parseWorkbuddyTranscript(await readTail(file, 5e5).catch(() => ""));
      sessions.push({
        id: row.id,
        title: truncateText(row.title !== null && row.title !== "" ? row.title : parsed?.title !== void 0 && parsed.title !== "" ? parsed.title : "WorkBuddy \u4F1A\u8BDD", 80),
        workspace: row.cwd,
        summary: parsed?.summary === void 0 || parsed.summary === "" ? null : parsed.summary,
        updatedAt: row.updatedAt,
        messageCount: parsed?.messages ?? 0
      });
    }
  } else {
    const dated = await Promise.all([...files.entries()].map(async ([id, file]) => ({
      id,
      file,
      mtime: (await stat(file).catch(() => void 0))?.mtimeMs ?? 0
    })));
    dated.sort((left, right) => right.mtime - left.mtime);
    for (const item of dated.slice(0, 60)) {
      const parsed = parseWorkbuddyTranscript(await readTail(item.file, 5e5).catch(() => ""));
      sessions.push({
        id: item.id,
        title: parsed.title !== "" ? parsed.title : "WorkBuddy \u4F1A\u8BDD",
        workspace: dirname(dirname(item.file)),
        summary: parsed.summary === "" ? null : parsed.summary,
        updatedAt: new Date(item.mtime).toISOString(),
        messageCount: parsed.messages
      });
    }
  }
  return {
    id: "workbuddy",
    name: "WorkBuddy",
    detected: true,
    sessions: sessions.slice(0, 60),
    note: sessions.length === 0 ? "\u68C0\u6D4B\u5230 WorkBuddy\uFF0C\u4F46\u6CA1\u6709\u8BFB\u5230\u4F1A\u8BDD\u7D22\u5F15\u3002" : "\u8BFB\u53D6 WorkBuddy \u672C\u5730 SQLite \u7D22\u5F15\u548C JSONL \u6458\u8981\uFF1B\u6B63\u6587\u4ECD\u7559\u5728\u672C\u673A\u3002",
    source: join(workbuddyHome, "workbuddy.db")
  };
}
async function scanAgents() {
  const now = Date.now();
  if (agentsCache !== void 0 && now - agentsCache.at < 3e4) return agentsCache.value;
  const agents = await Promise.all([
    readDshAgent().catch(() => ({ id: "dsh", name: "DeepSeek Harness", detected: false, sessions: [], note: "\u626B\u63CF DSH \u4F1A\u8BDD\u5931\u8D25\u3002", source: null })),
    readKimiAgent().catch(() => ({ id: "kimi", name: "Kimi", detected: false, sessions: [], note: "\u626B\u63CF Kimi \u6570\u636E\u5931\u8D25\u3002", source: null })),
    readWorkbuddyAgent().catch(() => ({ id: "workbuddy", name: "WorkBuddy", detected: false, sessions: [], note: "\u626B\u63CF WorkBuddy \u5931\u8D25\u3002", source: null }))
  ]);
  const value = { agents, scannedAt: new Date(now).toISOString() };
  agentsCache = { at: now, value };
  return value;
}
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
    path: AGENTS_PATH,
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
      const body = JSON.stringify(await scanAgents());
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.end(req.method === "HEAD" ? void 0 : body);
    }
  }), "device-interconnect: GET /api/device-interconnect/agents");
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
