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
import { chmod, copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { homedir, hostname, userInfo } from 'node:os'
import { dirname, join } from 'node:path'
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

/** Public repository checked for updates. */
const UPDATE_REPO = 'brianlsc/dsh-device-interconnect'

/** Plugin version shown in the page diagnostics. */
const PLUGIN_VERSION = '0.3.2'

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
