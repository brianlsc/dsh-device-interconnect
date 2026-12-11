/**
 * Host half of the device-interconnect bundle.
 *
 * The browser cannot read the workspace files, so this plugin owns the data:
 * one small JSON snapshot served from an authenticated Web route. The device
 * identity (and the code derived from it) is persisted on first use, so the
 * code survives page reloads and Host restarts.
 *
 * When `data/relay.json` exists, the Host also enrolls this installation with
 * the public relay, keeps an authenticated `/peer` WebSocket open, and exposes
 * the relay's device directory to the page. Without that file the page keeps
 * using the editable local `data/devices.json` fixtures.
 */
import { createHash, generateKeyPairSync, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { chmod, copyFile, mkdir, mkdtemp, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { homedir, hostname, tmpdir, userInfo } from 'node:os'
import * as zlib from 'node:zlib'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-host-webserver'

/** Required services: the HTTP carrier and the browser trust fence. */
export const inject = ['webServer', 'connection']

/** Route the client reads the snapshot from. */
const STATE_PATH = '/api/device-interconnect/state'

/** Route the page asks for the latest GitHub release. */
const UPDATE_PATH = '/api/device-interconnect/update'

/** Route the page asks for locally detected agents and session summaries. */
const AGENTS_PATH = '/api/device-interconnect/agents'

/** Public repository checked for updates. */
const UPDATE_REPO = 'brianlsc/dsh-device-interconnect'

/** Plugin version shown in the page diagnostics. */
const PLUGIN_VERSION = '0.4.2'

/** Package root, so local data stays next to the plugin the user edits. */
const packageRoot = fileURLToPath(new URL('../', import.meta.url))

/** Package data: fixtures and the template relay config. */
const packageDataDir = join(packageRoot, 'data')

/**
 * Per-user state: device identity, relay config and credentials. It lives
 * outside the plugin package so uninstall/reinstall keeps the same device.
 */
const stateDir = process.env.DSH_DEVICE_INTERCONNECT_DIR
  ?? join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'device-interconnect')
const deviceFile = join(stateDir, 'device.json')
const relayFile = join(stateDir, 'relay.json')
const tokenFile = join(stateDir, 'relay-token.json')
const identityFile = join(stateDir, 'relay-identity.json')

/** DSH session store, shared by the macOS and Windows installs. */
const dshHome = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const dshSessionsRoot = join(dshHome, 'sessions')

/** WorkBuddy's per-user root, containing its SQLite index and project JSONL. */
const workbuddyHome = join(homedir(), '.workbuddy')

/** Known Kimi desktop metadata directories, newest layouts first. */
const kimiDirs = [
  join(homedir(), 'Library', 'Application Support', 'kimi-desktop', 'kimi-agent'),
  join(homedir(), 'Library', 'Application Support', 'Kimi'),
  join(homedir(), '.config', 'kimi-desktop', 'kimi-agent'),
  ...(process.env.APPDATA === undefined ? [] : [
    join(process.env.APPDATA, 'kimi-desktop', 'kimi-agent'),
    join(process.env.APPDATA, 'Kimi'),
  ]),
  ...(process.env.LOCALAPPDATA === undefined ? [] : [
    join(process.env.LOCALAPPDATA, 'kimi-desktop', 'kimi-agent'),
    join(process.env.LOCALAPPDATA, 'Kimi'),
  ]),
]

/** Kimi's SQLite index root, which points at each session's wire.jsonl. */
const kimiDaimonDirs = [
  join(homedir(), 'Library', 'Application Support', 'kimi-desktop', 'daimon-share', 'daimon'),
  ...(process.env.APPDATA === undefined ? [] : [join(process.env.APPDATA, 'kimi-desktop', 'daimon-share', 'daimon')]),
  ...(process.env.LOCALAPPDATA === undefined ? [] : [join(process.env.LOCALAPPDATA, 'kimi-desktop', 'daimon-share', 'daimon')]),
]

/** Known WorkBuddy data/application directories. */
const workbuddyDirs = [
  '/Applications/WorkBuddy.app',
  workbuddyHome,
  join(homedir(), 'Library', 'Application Support', 'WorkBuddy'),
  join(homedir(), 'Library', 'Application Support', 'com.tencent.workbuddy.mac'),
  ...(process.env.APPDATA === undefined ? [] : [
    join(process.env.APPDATA, 'WorkBuddy'),
    join(process.env.APPDATA, 'com.tencent.workbuddy.mac'),
  ]),
  ...(process.env.LOCALAPPDATA === undefined ? [] : [
    join(process.env.LOCALAPPDATA, 'WorkBuddy'),
    join(process.env.LOCALAPPDATA, 'com.tencent.workbuddy.mac'),
  ]),
]

/** Persisted identity of this installation, keyed by a stable device id. */
interface DeviceIdentity {
  readonly id: string
  readonly name: string
  readonly platform: string
  readonly code: string
}

/** One device the list shows. */
interface PeerDevice {
  readonly id: string
  readonly name: string
  readonly platform: string
  readonly code: string
  readonly online: boolean
  readonly lastSeen: string | null
}

/** Relay configuration written by the user in data/relay.json. */
interface RelayConfig {
  readonly url: string
  readonly bootstrapToken: string
}

/** Persisted per-device relay credential. */
interface StoredRelayToken {
  readonly url: string
  readonly deviceId: string
  readonly token: string
}

/** Persisted Ed25519 identity for the relay (private key reserved for E2E). */
interface RelayIdentity {
  readonly publicKey: string
  readonly privateKeyPem: string
}

/** One device as returned by the relay directory. */
interface RelayDevice {
  readonly id: string
  readonly name: string
  readonly platform: string
  online: boolean
  lastSeenAt: string | null
}

/** Relay connection state shown to the page. */
interface RelayStatus {
  readonly configured: boolean
  readonly connected: boolean
  readonly url: string | null
  readonly error: string | null
  readonly lastSync: string | null
}

/** Host-side facts the page shows in its diagnostics block. */
interface Diagnostics {
  readonly version: string
  readonly dataDir: string
  readonly stateDir: string
  readonly relayFile: string
  readonly relayFileExists: boolean
  readonly source: 'relay' | 'local'
  readonly packageRoot: string
}

/** Body of the state route. */
interface StatePayload {
  readonly self: DeviceIdentity
  readonly devices: readonly PeerDevice[]
  readonly relay: RelayStatus
  readonly diagnostics: Diagnostics
}

const OFFLINE_STATUS: RelayStatus = {
  configured: false,
  connected: false,
  url: null,
  error: null,
  lastSync: null,
}


/** One locally indexed Agent session. Content stays on this device. */
interface AgentSessionSummary {
  readonly id: string
  readonly title: string
  readonly workspace: string | null
  readonly summary: string | null
  readonly updatedAt: string | null
  readonly messageCount: number
}

/** One detected Agent and the sessions whose metadata can be read locally. */
interface AgentInfo {
  readonly id: 'dsh' | 'kimi' | 'workbuddy'
  readonly name: string
  readonly detected: boolean
  readonly sessions: readonly AgentSessionSummary[]
  readonly note: string | null
  readonly source: string | null
}

/** Body of the local Agent discovery route. */
interface AgentsPayload {
  readonly agents: readonly AgentInfo[]
  readonly scannedAt: string
}

let agentsCache: { readonly at: number; readonly value: AgentsPayload } | undefined

/** Collapse whitespace so one summary never breaks the page layout. */
function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/** Cut a long text without splitting a surrogate pair. */
function truncateText(value: string, max: number): string {
  const text = cleanText(value)
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}

/** Flatten a DSH message content value into readable text. */
function messageText(value: unknown): string {
  if (typeof value === 'string') return value
  if (!Array.isArray(value)) return ''
  return value.map((item) => {
    if (typeof item === 'string') return item
    if (isRecord(item) && typeof item.text === 'string') return item.text
    if (isRecord(item) && typeof item.content === 'string') return item.content
    return ''
  }).join('\n')
}

/** Recursively list regular files, bounded by depth and swallowing permission errors. */
async function listFiles(root: string, depth: number): Promise<string[]> {
  if (depth < 0) return []
  let entries
  try {
    entries = await readdir(root, { withFileTypes: true })
  } catch {
    return []
  }
  const files: string[] = []
  for (const entry of entries) {
    const path = join(root, entry.name)
    if (entry.isDirectory()) files.push(...await listFiles(path, depth - 1))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

/** Decompress a zstd file made of concatenated frames (DSH appends frames). */
function decompressDshZstd(data: Buffer): Buffer {
  const decompress = (zlib as unknown as { zstdDecompressSync?: (value: Buffer) => Buffer }).zstdDecompressSync
  if (decompress === undefined) throw new Error('zstd is not available')
  const magic = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])
  const offsets: number[] = []
  let offset = 0
  while (offset < data.length) {
    const found = data.indexOf(magic, offset)
    if (found < 0) break
    offsets.push(found)
    offset = found + magic.length
  }
  if (offsets.length <= 1) return decompress(data)
  const frames: Buffer[] = []
  for (let index = 0; index < offsets.length; index += 1) {
    const start = offsets[index] ?? 0
    const end = offsets[index + 1] ?? data.length
    frames.push(decompress(data.subarray(start, end)))
  }
  return Buffer.concat(frames)
}

/** Read one compressed DSH session and keep only summary metadata. */
async function readDshSession(file: string): Promise<AgentSessionSummary | null> {
  const info = await stat(file).catch(() => undefined)
  if (info === undefined || info.size > 30 * 1024 * 1024) return null
  let text: string
  try {
    text = decompressDshZstd(await readFile(file)).toString('utf8')
  } catch {
    return null
  }
  let id = basename(dirname(file))
  let cwd: string | null = null
  let title = ''
  let firstUser = ''
  let lastAssistant = ''
  let count = 0
  for (const line of text.split('\n')) {
    if (line.length === 0) continue
    let record: unknown
    try {
      record = JSON.parse(line) as unknown
    } catch {
      continue
    }
    if (!isRecord(record)) continue
    if (record.type === 'session') {
      if (typeof record.id === 'string') id = record.id
      if (typeof record.cwd === 'string') cwd = record.cwd
    } else if (record.type === 'session/title' && isRecord(record.data)) {
      if (typeof record.data.title === 'string') title = record.data.title
    } else if (record.type === 'user/message' && isRecord(record.data)) {
      count += 1
      const textValue = messageText(record.data.content)
      if (firstUser === '' && textValue !== '') firstUser = textValue
    } else if (record.type === 'assistant/message' && isRecord(record.data) && isRecord(record.data.message)) {
      count += 1
      const textValue = messageText(record.data.message.content)
      if (textValue !== '') lastAssistant = textValue
    }
  }
  const summary = lastAssistant !== '' ? lastAssistant : firstUser
  return {
    id,
    title: truncateText(title !== '' ? title : firstUser !== '' ? firstUser : id, 80),
    workspace: cwd,
    summary: summary === '' ? null : truncateText(summary, 220),
    updatedAt: new Date(info.mtimeMs).toISOString(),
    messageCount: count,
  }
}

/** Detect DSH and read the newest sessions' summaries. */
async function readDshAgent(): Promise<AgentInfo> {
  const detected = existsSync(dshSessionsRoot)
  const files = (await listFiles(dshSessionsRoot, 3)).filter((file) => file.endsWith('session.v4.jsonl.zstd'))
  const dated = await Promise.all(files.map(async (file) => ({
    file,
    mtime: (await stat(file).catch(() => undefined))?.mtimeMs ?? 0,
  })))
  dated.sort((left, right) => right.mtime - left.mtime)
  const sessions: AgentSessionSummary[] = []
  for (const item of dated.slice(0, 60)) {
    const session = await readDshSession(item.file).catch(() => null)
    if (session !== null) sessions.push(session)
  }
  const note = detected
    ? sessions.length === 0 ? '发现 DSH 会话目录，但没有可读的会话。' : null
    : '未发现 DSH 会话目录。'
  return { id: 'dsh', name: 'DeepSeek Harness', detected: detected || sessions.length > 0, sessions, note, source: dshSessionsRoot }
}

/** One row from Kimi's conversations index. */
interface KimiRow {
  readonly id: string
  readonly title: string | null
  readonly firstUser: string | null
  readonly firstAssistant: string | null
  readonly workspace: string | null
  readonly updatedAt: string | null
}

/** Read Kimi's conversations SQLite index from a temporary copy. */
async function readKimiRows(): Promise<readonly KimiRow[]> {
  const root = kimiDaimonDirs.find((candidate) => existsSync(join(candidate, 'agents', 'main', 'sessions', 'hosted-logical', 'conversations.sqlite')))
  if (root === undefined) return []
  const sqlite = await loadSqlite()
  if (sqlite === undefined) return []
  const source = join(root, 'agents', 'main', 'sessions', 'hosted-logical', 'conversations.sqlite')
  const temp = await mkdtemp(join(tmpdir(), 'dsh-kimi-'))
  try {
    await copyFile(source, join(temp, 'conversations.sqlite'))
    for (const suffix of ['-wal', '-shm']) {
      await copyFile(`${source}${suffix}`, join(temp, `conversations.sqlite${suffix}`)).catch(() => {})
    }
    const db = new sqlite.DatabaseSync(join(temp, 'conversations.sqlite'), { readOnly: true })
    try {
      const rows = db.prepare(
        'SELECT conversation_id, title, first_user_text, first_assistant_text, workspace_path, updated_at_ms FROM conversations ORDER BY updated_at_ms DESC LIMIT 80',
      ).all()
      return rows.flatMap((raw): KimiRow[] => {
        if (!isRecord(raw) || typeof raw.conversation_id !== 'string') return []
        return [{
          id: raw.conversation_id,
          title: typeof raw.title === 'string' ? raw.title : null,
          firstUser: typeof raw.first_user_text === 'string' ? raw.first_user_text : null,
          firstAssistant: typeof raw.first_assistant_text === 'string' ? raw.first_assistant_text : null,
          workspace: typeof raw.workspace_path === 'string' ? raw.workspace_path : null,
          updatedAt: epochTime(raw.updated_at_ms),
        }]
      })
    } finally {
      db.close()
    }
  } catch {
    return []
  } finally {
    await rm(temp, { recursive: true, force: true }).catch(() => {})
  }
}

/** Detect Kimi and read its SQLite index, falling back to legacy title metadata. */
async function readKimiAgent(): Promise<AgentInfo> {
  const rows = await readKimiRows()
  const root = kimiDaimonDirs.find((candidate) => existsSync(join(candidate, 'agents', 'main', 'sessions', 'hosted-logical', 'conversations.sqlite')))
  if (rows.length > 0) {
    const sessions: AgentSessionSummary[] = rows.map((row) => {
      const summary = row.firstAssistant !== null && row.firstAssistant !== '' ? row.firstAssistant : row.firstUser
      return {
        id: row.id,
        title: truncateText(row.title !== null && row.title !== '' ? row.title : summary ?? row.id, 80),
        workspace: row.workspace,
        summary: summary === null || summary === '' ? null : truncateText(summary, 220),
        updatedAt: row.updatedAt,
        messageCount: 0,
      }
    })
    return {
      id: 'kimi',
      name: 'Kimi',
      detected: true,
      sessions: sessions.slice(0, 60),
      note: '读取 Kimi 本地 conversations.sqlite 的标题与首条/末条摘要；wire.jsonl 正文未展示。',
      source: root === undefined ? null : join(root, 'agents', 'main', 'sessions', 'hosted-logical', 'conversations.sqlite'),
    }
  }
  const dir = kimiDirs.find((candidate) => existsSync(join(candidate, 'conversation-titles.json')))
    ?? kimiDirs.find((candidate) => existsSync(candidate))
    ?? null
  if (dir === null) {
    return { id: 'kimi', name: 'Kimi', detected: root !== undefined, sessions: [], note: root === undefined ? '未检测到 Kimi 本地数据目录。' : '检测到 Kimi 索引，但无法读取会话表。', source: root === undefined ? null : dir }
  }
  const titles = await readJson(join(dir, 'conversation-titles.json'))
  const usage = await readJson(join(dir, 'conversation-context-usage.json'))
  const sessions: AgentSessionSummary[] = []
  if (isRecord(titles)) {
    for (const [key, value] of Object.entries(titles)) {
      if (typeof value !== 'string') continue
      const id = key.slice(key.lastIndexOf(':') + 1)
      const meta = isRecord(usage) && isRecord(usage[key]) ? usage[key] : undefined
      const updatedAt = meta !== undefined && typeof meta.updatedAt === 'string' ? meta.updatedAt : null
      sessions.push({ id, title: truncateText(value, 80), workspace: null, summary: null, updatedAt, messageCount: 0 })
    }
  }
  sessions.sort((left, right) => (right.updatedAt ?? '').localeCompare(left.updatedAt ?? ''))
  return {
    id: 'kimi',
    name: 'Kimi',
    detected: true,
    sessions: sessions.slice(0, 60),
    note: sessions.length === 0 ? '检测到 Kimi，但本地没有可读的会话标题。' : '读取 Kimi 旧版标题元数据；正文未读取。',
    source: dir,
  }
}

/** Read only the tail of a potentially huge JSONL transcript. */
async function readTail(file: string, maxBytes: number): Promise<string> {
  const info = await stat(file)
  if (info.size <= maxBytes) return readFile(file, 'utf8')
  const handle = await open(file, 'r')
  try {
    const start = Math.max(0, info.size - maxBytes)
    const buffer = Buffer.alloc(info.size - start)
    await handle.read(buffer, 0, buffer.length, start)
    const text = buffer.toString('utf8')
    const firstBreak = text.indexOf('\n')
    return firstBreak < 0 ? '' : text.slice(firstBreak + 1)
  } finally {
    await handle.close()
  }
}

/** Convert WorkBuddy's epoch-millisecond timestamps into ISO strings. */
function epochTime(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value).toISOString()
  if (typeof value === 'string' && /^\d+$/.test(value)) return new Date(Number(value)).toISOString()
  return typeof value === 'string' ? value : null
}

/** Parse both WorkBuddy's older message records and newer ACP sessionUpdate events. */
function parseWorkbuddyTranscript(text: string): { readonly title: string; readonly summary: string; readonly messages: number } {
  let aiTitle = ''
  let firstUser = ''
  let lastUser = ''
  let lastAgent = ''
  let messages = 0
  for (const line of text.split('\n')) {
    if (line.length === 0) continue
    let record: unknown
    try {
      record = JSON.parse(line) as unknown
    } catch {
      continue
    }
    if (!isRecord(record)) continue
    if (record.type === 'ai-title' && typeof record.title === 'string') {
      aiTitle = record.title
      continue
    }
    if (record.type === 'sessionUpdate' && isRecord(record.update)) {
      const kind = record.update.sessionUpdate
      const textValue = messageText(record.update.content)
      if (kind === 'agent_message_chunk' && textValue !== '') lastAgent = `${lastAgent}${textValue}`.slice(-4000)
      else if (kind === 'user_message_chunk' && textValue !== '') {
        if (firstUser === '') firstUser = textValue
        lastUser = textValue
      }
      continue
    }
    if (record.type === 'message' && typeof record.role === 'string') {
      const textValue = messageText(record.content)
      if (textValue === '') continue
      if (record.role === 'user') {
        messages += 1
        if (firstUser === '') firstUser = textValue
        lastUser = textValue
      } else if (record.role === 'assistant' || record.role === 'agent') {
        messages += 1
        lastAgent = textValue
      }
    }
  }
  const summary = lastAgent !== '' ? lastAgent : lastUser !== '' ? lastUser : firstUser
  return {
    title: truncateText(aiTitle !== '' ? aiTitle : firstUser, 80),
    summary: summary === '' ? '' : truncateText(summary, 220),
    messages,
  }
}

/** Minimal shape of the Node SQLite driver, loaded dynamically for older runtimes. */
interface SqliteStatement {
  all(): unknown[]
}
interface SqliteDatabase {
  prepare(sql: string): SqliteStatement
  close(): void
}
interface SqliteModule {
  DatabaseSync: new (path: string, options?: { readOnly?: boolean }) => SqliteDatabase
}

/** Load `node:sqlite` when the running Node provides it. */
async function loadSqlite(): Promise<SqliteModule | undefined> {
  try {
    const name = 'node:sqlite'
    const module = await import(name) as unknown
    if (isRecord(module) && typeof module.DatabaseSync === 'function') return module as unknown as SqliteModule
  } catch {
    return undefined
  }
  return undefined
}

/** One row from WorkBuddy's session index. */
interface WorkbuddyRow {
  readonly id: string
  readonly cwd: string | null
  readonly title: string | null
  readonly updatedAt: string | null
}

/** Read session index rows from a copied WorkBuddy database. */
async function readWorkbuddyRows(): Promise<readonly WorkbuddyRow[]> {
  const sqlite = await loadSqlite()
  if (sqlite === undefined) return []
  const temp = await mkdtemp(join(tmpdir(), 'dsh-wb-'))
  try {
    await copyFile(join(workbuddyHome, 'workbuddy.db'), join(temp, 'workbuddy.db'))
    for (const suffix of ['-wal', '-shm']) {
      await copyFile(join(workbuddyHome, `workbuddy.db${suffix}`), join(temp, `workbuddy.db${suffix}`)).catch(() => {})
    }
    const db = new sqlite.DatabaseSync(join(temp, 'workbuddy.db'), { readOnly: true })
    try {
      const rows = db.prepare(
        'SELECT id, cwd, title, custom_title, last_activity_at FROM sessions WHERE deleted_at IS NULL ORDER BY last_activity_at DESC LIMIT 80',
      ).all()
      return rows.flatMap((raw): WorkbuddyRow[] => {
        if (!isRecord(raw) || typeof raw.id !== 'string') return []
        const title = typeof raw.custom_title === 'string' && raw.custom_title !== ''
          ? raw.custom_title
          : typeof raw.title === 'string' ? raw.title : null
        return [{
          id: raw.id,
          cwd: typeof raw.cwd === 'string' ? raw.cwd : null,
          title,
          updatedAt: epochTime(raw.last_activity_at),
        }]
      })
    } finally {
      db.close()
    }
  } catch {
    return []
  } finally {
    await rm(temp, { recursive: true, force: true }).catch(() => {})
  }
}

/** Find each WorkBuddy session's JSONL by session id, independent of cwd encoding. */
async function workbuddyFiles(): Promise<ReadonlyMap<string, string>> {
  const files = (await listFiles(join(workbuddyHome, 'projects'), 3)).filter((file) => file.endsWith('.jsonl'))
  const map = new Map<string, string>()
  for (const file of files) map.set(basename(file, '.jsonl'), file)
  return map
}

/** Detect WorkBuddy and summarize its session index plus recent transcript tail. */
async function readWorkbuddyAgent(): Promise<AgentInfo> {
  const source = workbuddyDirs.find((candidate) => existsSync(candidate)) ?? null
  if (source === null) {
    return { id: 'workbuddy', name: 'WorkBuddy', detected: false, sessions: [], note: '未检测到 WorkBuddy。', source: null }
  }
  const files = await workbuddyFiles()
  const rows = await readWorkbuddyRows()
  const sessions: AgentSessionSummary[] = []
  if (rows.length > 0) {
    for (const row of rows) {
      const file = files.get(row.id)
      const parsed = file === undefined ? undefined : parseWorkbuddyTranscript(await readTail(file, 500_000).catch(() => ''))
      sessions.push({
        id: row.id,
        title: truncateText(row.title !== null && row.title !== '' ? row.title : parsed?.title !== undefined && parsed.title !== '' ? parsed.title : 'WorkBuddy 会话', 80),
        workspace: row.cwd,
        summary: parsed?.summary === undefined || parsed.summary === '' ? null : parsed.summary,
        updatedAt: row.updatedAt,
        messageCount: parsed?.messages ?? 0,
      })
    }
  } else {
    const dated = await Promise.all([...files.entries()].map(async ([id, file]) => ({
      id,
      file,
      mtime: (await stat(file).catch(() => undefined))?.mtimeMs ?? 0,
    })))
    dated.sort((left, right) => right.mtime - left.mtime)
    for (const item of dated.slice(0, 60)) {
      const parsed = parseWorkbuddyTranscript(await readTail(item.file, 500_000).catch(() => ''))
      sessions.push({
        id: item.id,
        title: parsed.title !== '' ? parsed.title : 'WorkBuddy 会话',
        workspace: dirname(dirname(item.file)),
        summary: parsed.summary === '' ? null : parsed.summary,
        updatedAt: new Date(item.mtime).toISOString(),
        messageCount: parsed.messages,
      })
    }
  }
  return {
    id: 'workbuddy',
    name: 'WorkBuddy',
    detected: true,
    sessions: sessions.slice(0, 60),
    note: sessions.length === 0
      ? '检测到 WorkBuddy，但没有读到会话索引。'
      : '读取 WorkBuddy 本地 SQLite 索引和 JSONL 摘要；正文仍留在本机。',
    source: join(workbuddyHome, 'workbuddy.db'),
  }
}

/** Scan the three local Agents, caching the result briefly. */
async function scanAgents(): Promise<AgentsPayload> {
  const now = Date.now()
  if (agentsCache !== undefined && now - agentsCache.at < 30_000) return agentsCache.value
  const agents = await Promise.all([
    readDshAgent().catch((): AgentInfo => ({ id: 'dsh', name: 'DeepSeek Harness', detected: false, sessions: [], note: '扫描 DSH 会话失败。', source: null })),
    readKimiAgent().catch((): AgentInfo => ({ id: 'kimi', name: 'Kimi', detected: false, sessions: [], note: '扫描 Kimi 数据失败。', source: null })),
    readWorkbuddyAgent().catch((): AgentInfo => ({ id: 'workbuddy', name: 'WorkBuddy', detected: false, sessions: [], note: '扫描 WorkBuddy 失败。', source: null })),
  ])
  const value: AgentsPayload = { agents, scannedAt: new Date(now).toISOString() }
  agentsCache = { at: now, value }
  return value
}

/** Friendly default name for this machine, used only when no name is persisted. */
function defaultDeviceName(): string {
  try {
    const user = userInfo().username
    if (user.length > 0) {
      if (process.platform === 'darwin') return `${user} 的 Mac`
      if (process.platform === 'win32') return `${user} 的 PC`
      return `${user} 的电脑`
    }
  } catch {
    // A missing user record falls through to the hostname.
  }
  return hostname().replace(/\.local$/i, '')
}

/** Human platform label matching what the page shows. */
function platformLabel(): string {
  if (process.platform === 'darwin') return 'macOS'
  if (process.platform === 'win32') return 'Windows'
  return 'Linux'
}

/** Code alphabet: uppercase letters and digits, no separators. */
const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

/**
 * Derive the stable 8-character device code from the device id. Only this
 * derivation produces the code; the result is then persisted with the identity.
 * @param deviceId - stable installation id.
 * @returns eight uppercase letters or digits.
 */
function deriveCode(deviceId: string): string {
  const digest = createHash('sha256').update(`dsh-device-interconnect:${deviceId}`).digest()
  let code = ''
  for (let index = 0; code.length < 8; index += 2) {
    const high = digest[index] ?? 0
    const low = digest[index + 1] ?? 0
    code += CODE_ALPHABET[(high * 256 + low) % CODE_ALPHABET.length]
  }
  return code
}

/** Read JSON, treating a missing file as `undefined`. */
async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as unknown
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/** Write JSON through a sibling temporary file, then rename it into place. */
async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8')
  await rename(temporary, file)
}

/** Write JSON that contains a secret with owner-only permissions. */
async function writeSecretJson(file: string, value: unknown): Promise<void> {
  await mkdir(dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.tmp`
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
  await rename(temporary, file)
}

/** Whether a parsed value is an object record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** One-time migration from the old package-local data directory. */
let migrationTask: Promise<void> | undefined

/**
 * Copy identity/relay files from the package's data directory into the stable
 * per-user state directory, once. An existing stable file always wins.
 */
function migrateLegacyState(): Promise<void> {
  migrationTask ??= (async () => {
    await mkdir(stateDir, { recursive: true })
    for (const name of ['device.json', 'relay.json', 'relay-token.json', 'relay-identity.json']) {
      const target = join(stateDir, name)
      const legacy = join(packageDataDir, name)
      if (existsSync(target) || !existsSync(legacy)) continue
      await copyFile(legacy, target)
      await chmod(target, 0o600)
    }
  })()
  return migrationTask
}

/** One shared identity read: concurrent first requests must not mint two ids. */
let identityTask: Promise<DeviceIdentity> | undefined

/**
 * Read the persisted identity, minting and persisting it on first use. An
 * existing id is never replaced; a missing or malformed code is derived again
 * from that same id, so the displayed code stays stable.
 * @returns the persisted identity.
 */
function identity(): Promise<DeviceIdentity> {
  identityTask ??= (async () => {
    await migrateLegacyState()
    const stored = await readJson(deviceFile)
    const record = isRecord(stored) ? stored : {}
    const id = typeof record.deviceId === 'string' && record.deviceId.length > 0 ? record.deviceId : randomUUID()
    const name = typeof record.name === 'string' && record.name.length > 0 ? record.name : defaultDeviceName()
    const code = typeof record.code === 'string' && /^[A-Z0-9]{8}$/.test(record.code) ? record.code : deriveCode(id)
    const platform = platformLabel()
    const next = { deviceId: id, name, code, platform }
    const changed = record.deviceId !== id || record.name !== name || record.code !== code
    if (changed) await writeJson(deviceFile, next)
    return { id, name, platform, code }
  })()
  return identityTask
}

/** Whether an unknown value is a usable local fixture entry. */
function toPeerDevice(value: unknown): PeerDevice | undefined {
  if (!isRecord(value)) return undefined
  const { id, name, platform, code, online, lastSeen } = value
  if (typeof id !== 'string' || id.length === 0) return undefined
  if (typeof name !== 'string' || name.length === 0) return undefined
  if (typeof platform !== 'string' || platform.length === 0) return undefined
  if (typeof code !== 'string' || code.length === 0) return undefined
  return {
    id,
    name,
    platform,
    code,
    online: online === true,
    lastSeen: typeof lastSeen === 'string' && lastSeen.length > 0 ? lastSeen : null,
  }
}

/**
 * Read the editable device list. The file accepts either a top-level array or
 * `{ "devices": [...] }`; a missing file is an empty list, and unusable rows
 * are skipped so one typo does not hide every other device.
 * @returns the devices to show.
 */
async function readDevices(): Promise<readonly PeerDevice[]> {
  const stored = await readJson(join(packageDataDir, 'devices.json'))
  if (stored === undefined) return []
  const list = Array.isArray(stored) ? stored : isRecord(stored) ? stored.devices : undefined
  if (!Array.isArray(list)) {
    throw new Error('data/devices.json must be an array or an object with a "devices" array')
  }
  return list.flatMap((entry) => {
    const device = toPeerDevice(entry)
    return device === undefined ? [] : [device]
  })
}

/** Read the optional relay configuration. */
async function readRelayConfig(): Promise<RelayConfig | undefined> {
  const raw = await readJson(relayFile)
  if (raw === undefined) return undefined
  if (!isRecord(raw) || typeof raw.url !== 'string' || typeof raw.bootstrapToken !== 'string') {
    throw new Error('relay.json must contain "url" and "bootstrapToken"')
  }
  const url = raw.url.replace(/\/+$/, '')
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new Error('relay.json "url" is not a valid URL')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('relay.json "url" must use http or https')
  }
  if (raw.bootstrapToken.length < 16) {
    throw new Error('relay.json "bootstrapToken" is too short')
  }
  return { url, bootstrapToken: raw.bootstrapToken }
}

/** Read the persisted device token, if it belongs to the current relay URL. */
async function readRelayToken(): Promise<StoredRelayToken | undefined> {
  const raw = await readJson(tokenFile)
  if (!isRecord(raw)) return undefined
  const { url, deviceId, token } = raw
  if (typeof url !== 'string' || typeof deviceId !== 'string' || typeof token !== 'string') return undefined
  return { url, deviceId, token }
}

/**
 * Read or mint the Ed25519 key used for relay enrollment. The private key is
 * stored for the future E2E handshake; the relay only sees the public key.
 */
async function ensureRelayIdentity(): Promise<RelayIdentity> {
  const file = identityFile
  const stored = await readJson(file)
  if (isRecord(stored)
    && typeof stored.publicKey === 'string'
    && /^[A-Za-z0-9_-]{32,128}$/.test(stored.publicKey)
    && typeof stored.privateKeyPem === 'string') {
    return { publicKey: stored.publicKey, privateKeyPem: stored.privateKeyPem }
  }
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const spki = publicKey.export({ format: 'der', type: 'spki' })
  const raw = spki.subarray(spki.length - 32)
  const next: RelayIdentity = {
    publicKey: raw.toString('base64url'),
    privateKeyPem: privateKey.export({ format: 'pem', type: 'pkcs8' }).toString(),
  }
  await writeSecretJson(file, next)
  return next
}

/** Map a relay directory row to the page's peer shape. */
function toRelayDevice(value: unknown): RelayDevice | undefined {
  if (!isRecord(value)) return undefined
  const { id, name, platform, online, lastSeenAt } = value
  if (typeof id !== 'string' || typeof name !== 'string' || typeof platform !== 'string') return undefined
  return {
    id,
    name,
    platform,
    online: online === true,
    lastSeenAt: typeof lastSeenAt === 'string' && lastSeenAt.length > 0 ? lastSeenAt : null,
  }
}

/** Convert a relay URL to its WebSocket peer endpoint. */
function peerUrl(relayUrl: string): string {
  const url = new URL('/peer', relayUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  return url.toString()
}

/** Error text that is safe to show in the page. */
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * One relay connection: enrollment, directory refresh, authenticated peer
 * socket, presence updates and reconnect/backoff. Owned by the plugin effect.
 */
class RelayClient {
  private config: RelayConfig | undefined
  private token: string | undefined
  private identity: DeviceIdentity | undefined
  private devices: RelayDevice[] = []
  private status: RelayStatus = OFFLINE_STATUS
  private socket: WebSocket | undefined
  private disposed = false
  private refreshing = false
  private attempt = 0
  private retryTimer: NodeJS.Timeout | undefined
  private pollTimer: NodeJS.Timeout | undefined

  constructor(private readonly log: (message: string) => void) {}

  /** Begin enrollment without blocking plugin activation. */
  start(): void {
    void this.bootstrap()
  }

  /** Close timers and sockets; safe to call more than once. */
  dispose(): void {
    this.disposed = true
    if (this.retryTimer !== undefined) clearTimeout(this.retryTimer)
    if (this.pollTimer !== undefined) clearInterval(this.pollTimer)
    this.retryTimer = undefined
    this.pollTimer = undefined
    this.closeSocket()
  }

  /** Current relay state for the HTTP route. */
  getStatus(): RelayStatus {
    return { ...this.status }
  }

  /** Relay devices mapped for the page, or undefined when no relay is configured. */
  peerDevices(): PeerDevice[] | undefined {
    if (!this.status.configured) return undefined
    return this.devices.map((device) => ({
      id: device.id,
      name: device.name,
      platform: device.platform,
      code: deriveCode(`relay:${device.id}`),
      online: device.online,
      lastSeen: device.lastSeenAt,
    }))
  }

  private async bootstrap(): Promise<void> {
    if (this.disposed) return
    try {
      await migrateLegacyState()
      const config = await readRelayConfig()
      if (config === undefined) {
        this.status = OFFLINE_STATUS
        return
      }
      this.config = config
      this.status = {
        configured: true,
        connected: false,
        url: config.url,
        error: null,
        lastSync: null,
      }
      this.identity = await identity()
      await this.ensureToken()
      if (this.disposed || this.config !== config) return
      this.connect()
      void this.refresh()
    } catch (error) {
      this.status = {
        configured: this.config !== undefined,
        connected: false,
        url: this.config?.url ?? null,
        error: errorText(error),
        lastSync: null,
      }
      this.log(`device-interconnect relay: ${errorText(error)}`)
      this.scheduleRetry()
    }
  }

  private async ensureToken(): Promise<string | undefined> {
    if (this.config === undefined || this.identity === undefined) return undefined
    if (this.token !== undefined) return this.token
    const stored = await readRelayToken()
    if (stored !== undefined && stored.url === this.config.url && stored.deviceId === this.identity.id) {
      this.token = stored.token
      return this.token
    }
    await this.register()
    return this.token
  }

  private async register(): Promise<void> {
    if (this.config === undefined || this.identity === undefined) return
    const relayIdentity = await ensureRelayIdentity()
    const response = await fetch(new URL('/api/v1/devices/register', this.config.url), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${this.config.bootstrapToken}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        deviceId: this.identity.id,
        name: this.identity.name,
        platform: this.identity.platform,
        publicKey: relayIdentity.publicKey,
        role: 'host',
        version: PLUGIN_VERSION,
      }),
      signal: AbortSignal.timeout(15_000),
    })
    if (!response.ok) throw new Error(`relay register failed: HTTP ${response.status}`)
    const body = await response.json() as unknown
    if (!isRecord(body) || typeof body.token !== 'string' || body.token.length === 0) {
      throw new Error('relay register returned no device token')
    }
    this.token = body.token
    await writeSecretJson(tokenFile, {
      url: this.config.url,
      deviceId: this.identity.id,
      token: body.token,
    })
  }

  private async fetchDevices(token: string): Promise<Response> {
    if (this.config === undefined) throw new Error('relay is not configured')
    return fetch(new URL('/api/v1/devices', this.config.url), {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    })
  }

  private async refresh(): Promise<void> {
    if (this.disposed || this.config === undefined || this.refreshing) return
    this.refreshing = true
    try {
      let token = await this.ensureToken()
      if (token === undefined) return
      let response = await this.fetchDevices(token)
      if (response.status === 401) {
        this.token = undefined
        await this.register()
        token = this.token
        if (token === undefined) return
        response = await this.fetchDevices(token)
      }
      if (!response.ok) throw new Error(`relay list failed: HTTP ${response.status}`)
      const body = await response.json() as unknown
      const list = isRecord(body) && Array.isArray(body.devices) ? body.devices : []
      this.devices = list.flatMap((entry) => {
        const device = toRelayDevice(entry)
        return device === undefined ? [] : [device]
      })
      this.status = {
        ...this.status,
        configured: true,
        error: null,
        lastSync: new Date().toISOString(),
      }
    } catch (error) {
      this.status = { ...this.status, error: errorText(error) }
      this.log(`device-interconnect relay: ${errorText(error)}`)
    } finally {
      this.refreshing = false
    }
  }

  private connect(): void {
    if (this.disposed || this.config === undefined || this.token === undefined) return
    if (typeof WebSocket === 'undefined') {
      this.status = { ...this.status, error: 'WebSocket is unavailable in this Host' }
      this.scheduleRetry()
      return
    }
    this.closeSocket()
    let socket: WebSocket
    try {
      socket = new WebSocket(peerUrl(this.config.url))
    } catch (error) {
      this.status = { ...this.status, error: errorText(error) }
      this.scheduleRetry()
      return
    }
    this.socket = socket
    socket.onmessage = (event) => {
      this.handleFrame(event.data)
    }
    socket.onerror = () => {
      this.status = { ...this.status, error: 'relay WebSocket error' }
    }
    socket.onclose = () => {
      if (this.socket === socket) this.socket = undefined
      this.status = { ...this.status, connected: false }
      if (this.pollTimer !== undefined) clearInterval(this.pollTimer)
      this.pollTimer = undefined
      this.scheduleRetry()
    }
  }

  private closeSocket(): void {
    const socket = this.socket
    this.socket = undefined
    if (socket === undefined) return
    socket.onmessage = null
    socket.onerror = null
    socket.onclose = null
    socket.close()
  }

  private handleFrame(data: unknown): void {
    let message: unknown
    try {
      message = JSON.parse(String(data))
    } catch {
      return
    }
    if (!isRecord(message) || typeof message.type !== 'string') return
    switch (message.type) {
      case 'hello':
        this.send({ type: 'hello', deviceId: this.identity?.id, token: this.token })
        break
      case 'hello.ack':
        this.status = { ...this.status, connected: true, error: null }
        this.attempt = 0
        this.startPolling()
        void this.refresh()
        break
      case 'presence':
        this.applyPresence(message)
        break
      case 'ping':
        this.send({ type: 'pong' })
        break
      case 'error':
        this.status = {
          ...this.status,
          error: typeof message.code === 'string' ? message.code : 'relay error',
        }
        break
      default:
        break
    }
  }

  private applyPresence(message: Record<string, unknown>): void {
    const id = typeof message.deviceId === 'string' ? message.deviceId : undefined
    if (id === undefined) return
    const existing = this.devices.find((device) => device.id === id)
    if (existing === undefined) {
      void this.refresh()
      return
    }
    existing.online = message.online === true
    if (typeof message.lastSeenAt === 'string') existing.lastSeenAt = message.lastSeenAt
  }

  private send(value: unknown): void {
    const socket = this.socket
    if (socket !== undefined && socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value))
  }

  private startPolling(): void {
    if (this.pollTimer !== undefined) clearInterval(this.pollTimer)
    this.pollTimer = setInterval(() => {
      void this.refresh()
    }, 30_000)
    this.pollTimer.unref()
  }

  private scheduleRetry(): void {
    if (this.disposed || this.retryTimer !== undefined) return
    const delay = Math.min(30_000, 1_000 * 2 ** Math.min(this.attempt, 5))
    this.attempt += 1
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      void this.bootstrap()
    }, delay)
    this.retryTimer.unref()
  }

}

/** The live relay client, if the plugin activated with one. */
let relayClient: RelayClient | undefined

/** Latest-release answer for the page's check-update button. */
interface UpdateInfo {
  readonly current: string
  readonly latest: string | null
  readonly available: boolean
  readonly url: string | null
  readonly publishedAt: string | null
  readonly checkedAt: string
  readonly error: string | null
}

/** One-minute cache so repeated clicks do not exhaust the anonymous GitHub quota. */
let updateCache: { readonly at: number; readonly value: UpdateInfo } | undefined

/** Numeric major.minor.patch of a tag, ignoring a leading v and prerelease suffix. */
function versionParts(value: string): readonly [number, number, number] {
  const match = /^v?(\d+)\.(\d+)\.(\d+)/.exec(value)
  if (match === null) return [0, 0, 0]
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** Whether `latest` is strictly newer than `current`. */
function isNewerVersion(latest: string, current: string): boolean {
  const left = versionParts(latest)
  const right = versionParts(current)
  for (let index = 0; index < 3; index += 1) {
    const a = left[index] ?? 0
    const b = right[index] ?? 0
    if (a !== b) return a > b
  }
  return false
}

/**
 * Read the latest public release. Anonymous GitHub API access is rate limited,
 * so a successful answer is cached briefly; failures are returned to the page
 * instead of thrown, because the rest of the device page must keep working.
 */
async function checkUpdate(): Promise<UpdateInfo> {
  const now = Date.now()
  if (updateCache !== undefined && now - updateCache.at < 60_000) return updateCache.value
  const checkedAt = new Date(now).toISOString()
  const headers = {
    accept: 'application/vnd.github+json',
    'user-agent': 'dsh-device-interconnect',
  }
  try {
    let response = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    })
    let tag: string | undefined
    let url: string | undefined
    let publishedAt: string | null = null
    if (response.ok) {
      const body = await response.json() as unknown
      if (isRecord(body)) {
        tag = typeof body.tag_name === 'string' ? body.tag_name : undefined
        url = typeof body.html_url === 'string' ? body.html_url : undefined
        publishedAt = typeof body.published_at === 'string' ? body.published_at : null
      }
    } else if (response.status === 404) {
      response = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/tags?per_page=1`, {
        headers,
        signal: AbortSignal.timeout(10_000),
      })
      if (response.ok) {
        const body = await response.json() as unknown
        const first = Array.isArray(body) ? body[0] : undefined
        if (isRecord(first) && typeof first.name === 'string') tag = first.name
      }
    }
    if (tag === undefined) throw new Error(`GitHub update check failed: HTTP ${response.status}`)
    const latest = tag.replace(/^v/, '')
    const value: UpdateInfo = {
      current: PLUGIN_VERSION,
      latest,
      available: isNewerVersion(latest, PLUGIN_VERSION),
      url: url ?? `https://github.com/${UPDATE_REPO}/releases/tag/${tag}`,
      publishedAt,
      checkedAt,
      error: null,
    }
    updateCache = { at: now, value }
    return value
  } catch (error) {
    return {
      current: PLUGIN_VERSION,
      latest: null,
      available: false,
      url: `https://github.com/${UPDATE_REPO}/releases`,
      publishedAt: null,
      checkedAt,
      error: errorText(error),
    }
  }
}

/**
 * Read one snapshot for the page. The device list is re-read on every call so
 * the page's refresh button observes edits without restarting the Host.
 * @returns the current identity and connected devices.
 */
async function readState(): Promise<StatePayload> {
  const [self, localDevices] = await Promise.all([identity(), readDevices()])
  const relayDevices = relayClient?.peerDevices()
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
      source: relayDevices === undefined ? 'local' : 'relay',
      packageRoot,
    },
  }
}

/**
 * Register the authenticated state route and start the optional relay client.
 * No data is read at activation time: a missing `devices.json` or `relay.json`
 * simply yields the local/empty state on first request.
 * @param ctx - Host context.
 */
export function apply(ctx: Context): void {
  const client = new RelayClient((message) => ctx.logger?.warn?.(message))
  relayClient = client
  ctx.effect(() => {
    client.start()
    return () => {
      client.dispose()
      if (relayClient === client) relayClient = undefined
    }
  }, 'device-interconnect: relay client')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: UPDATE_PATH,
    handler: async (req, res) => {
      const rejection = ctx.connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('allow', 'GET, HEAD')
        res.statusCode = 405
        res.end()
        return
      }
      const body = JSON.stringify(await checkUpdate())
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(req.method === 'HEAD' ? undefined : body)
    },
  }), 'device-interconnect: GET /api/device-interconnect/update')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: AGENTS_PATH,
    handler: async (req, res) => {
      const rejection = ctx.connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('allow', 'GET, HEAD')
        res.statusCode = 405
        res.end()
        return
      }
      const body = JSON.stringify(await scanAgents())
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(req.method === 'HEAD' ? undefined : body)
    },
  }), 'device-interconnect: GET /api/device-interconnect/agents')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: STATE_PATH,
    handler: async (req, res) => {
      const rejection = ctx.connection.requestRejection(req)
      if (rejection !== undefined) {
        res.statusCode = rejection
        res.end()
        return
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.setHeader('allow', 'GET, HEAD')
        res.statusCode = 405
        res.end()
        return
      }
      try {
        const body = JSON.stringify(await readState())
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.setHeader('cache-control', 'no-store')
        res.end(req.method === 'HEAD' ? undefined : body)
      } catch (error) {
        ctx.logger?.warn?.(`device-interconnect: cannot read data: ${String(error)}`)
        res.setHeader('content-type', 'application/json; charset=utf-8')
        res.statusCode = 500
        res.end(JSON.stringify({ code: 'read-failed', message: String(error) }))
      }
    },
  }), 'device-interconnect: GET /api/device-interconnect/state')
}
