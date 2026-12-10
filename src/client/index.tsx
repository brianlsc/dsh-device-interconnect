/**
 * Browser half of the device-interconnect bundle.
 *
 * Registers the sidebar row and the main-panel page, then reads the snapshot
 * from the Host's authenticated route. All copy goes through the Client locale
 * service so the row and page follow the active language.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'

/** Locale namespace owned by this bundle. */
const NS = 'device-interconnect'

/** Sidebar row id and the matching main-panel key. */
const PANEL_ID = 'device-interconnect' as MainPanelId

/** Authenticated Host route that serves the snapshot. */
const STATE_PATH = '/api/device-interconnect/state'

/** Host route that checks the public GitHub release. */
const UPDATE_PATH = '/api/device-interconnect/update'

/** Host route for local Agent discovery and session summaries. */
const AGENTS_PATH = '/api/device-interconnect/agents'

/** Client build version shown next to the title. */
const PLUGIN_VERSION = '0.4.0'

const zh = {
  panel: '设备互联',
  title: '设备互联',
  refresh: '刷新',
  refreshing: '刷新中…',
  loading: '正在读取…',
  self: '本机',
  devices: '已连接设备',
  empty: '还没有连接其他设备',
  online: '在线',
  offline: '离线',
  lastSeen: '最近活跃',
  code: '设备码',
  copyHint: '点击复制',
  copied: '设备码已复制',
  copyFailed: '复制失败，请手动选择设备码',
  loadFailed: '读取设备数据失败',
  retry: '重试',
  footer: '这一期只有本机，配对与同步在下一期。',
  footerRelay: '设备状态通过中继同步。',
  relayConnected: '中继已连接',
  relayDisconnected: '中继未连接',
  relayUnconfigured: '中继未配置',
  localNote: '当前显示本地示例数据，还没有连接中继。',
  relayError: '中继错误',
  diag: '诊断信息',
  diagVersion: '插件版本',
  diagSource: '数据来源',
  diagSourceRelay: '中继',
  diagSourceLocal: '本地 fixtures',
  diagDataDir: 'fixtures 目录',
  diagStateDir: '状态目录',
  diagRelayFile: 'relay.json',
  diagExists: '存在',
  diagMissing: '不存在',
  diagRelayStatus: '中继状态',
  diagLastSync: '最后同步',
  hostOldNote: 'Host 没有返回诊断信息，插件 Host 可能仍是旧版本。',
  checkUpdate: '检查更新',
  checkingUpdate: '检查中…',
  updateLatest: '已是最新版本',
  updateAvailable: '发现新版本',
  updateOpen: '打开发布页',
  updateCancel: '取消',
  updateFailed: '检查更新失败',
  updateHint: 'GitHub 安装需要下载后重新安装，重启 DSH 生效。',
  agents: 'Agent 会话',
  agentsLocal: '本机 · 只读',
  agentsNext: '其他设备的会话索引在下一阶段。',
  sessionsUnit: '个会话',
  messagesUnit: '条消息',
  unfiled: '未分组',
  summaryOnly: '仅标题/摘要',
  agentMissing: '未检测到',
  agentsFailed: '读取 Agent 会话失败',
}

const en: Record<keyof typeof zh, string> = {
  panel: 'Devices',
  title: 'Devices',
  refresh: 'Refresh',
  refreshing: 'Refreshing…',
  loading: 'Loading…',
  self: 'This device',
  devices: 'Connected devices',
  empty: 'No other devices connected yet',
  online: 'Online',
  offline: 'Offline',
  lastSeen: 'Last active',
  code: 'Device code',
  copyHint: 'Click to copy',
  copied: 'Device code copied',
  copyFailed: 'Copy failed, select the code manually',
  loadFailed: 'Could not load device data',
  retry: 'Retry',
  footer: 'This phase covers this device only; pairing and sync come next.',
  footerRelay: 'Device status is synced through the relay.',
  relayConnected: 'Relay connected',
  relayDisconnected: 'Relay disconnected',
  relayUnconfigured: 'Relay not configured',
  localNote: 'Showing local sample data; the relay is not connected.',
  relayError: 'Relay error',
  diag: 'Diagnostics',
  diagVersion: 'Plugin version',
  diagSource: 'Data source',
  diagSourceRelay: 'Relay',
  diagSourceLocal: 'Local fixtures',
  diagDataDir: 'Fixtures directory',
  diagStateDir: 'State directory',
  diagRelayFile: 'relay.json',
  diagExists: 'present',
  diagMissing: 'missing',
  diagRelayStatus: 'Relay status',
  diagLastSync: 'Last sync',
  hostOldNote: 'The Host returned no diagnostics; its plugin code may be older.',
  checkUpdate: 'Check for updates',
  checkingUpdate: 'Checking…',
  updateLatest: 'Up to date',
  updateAvailable: 'New version',
  updateOpen: 'Open release',
  updateCancel: 'Cancel',
  updateFailed: 'Update check failed',
  updateHint: 'GitHub installs need a manual reinstall and a DSH restart.',
  agents: 'Agent sessions',
  agentsLocal: 'This device · read-only',
  agentsNext: 'Session indexes from other devices come next.',
  sessionsUnit: 'sessions',
  messagesUnit: 'messages',
  unfiled: 'Ungrouped',
  summaryOnly: 'Title/summary only',
  agentMissing: 'Not detected',
  agentsFailed: 'Could not read Agent sessions',
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** Copy of the device-interconnect row and page. */
    'device-interconnect': keyof typeof zh
  }
}

/** Identity of this installation, as the Host persists it. */
interface SelfDevice {
  readonly id: string
  readonly name: string
  readonly platform: string
  readonly code: string
}

/** One device in the list. */
interface PeerDevice {
  readonly id: string
  readonly name: string
  readonly platform: string
  readonly code: string
  readonly online: boolean
  readonly lastSeen: string | null
}

/** Relay status reported by the Host. */
interface RelayStatus {
  readonly configured: boolean
  readonly connected: boolean
  readonly url: string | null
  readonly error: string | null
  readonly lastSync: string | null
}

/** Host-side facts shown in the diagnostics block. */
interface Diagnostics {
  readonly version: string
  readonly dataDir: string
  readonly stateDir: string
  readonly relayFile: string
  readonly relayFileExists: boolean
  readonly source: 'relay' | 'local'
}

/** Latest-release answer from the Host. */
interface UpdateInfo {
  readonly current: string
  readonly latest: string | null
  readonly available: boolean
  readonly url: string | null
  readonly publishedAt: string | null
  readonly checkedAt: string
  readonly error: string | null
}

/** One Agent session summary returned by the Host. */
interface AgentSessionSummary {
  readonly id: string
  readonly title: string
  readonly workspace: string | null
  readonly summary: string | null
  readonly updatedAt: string | null
  readonly messageCount: number
}

/** One detected Agent and its local session summaries. */
interface AgentInfo {
  readonly id: string
  readonly name: string
  readonly detected: boolean
  readonly sessions: readonly AgentSessionSummary[]
  readonly note: string | null
  readonly source: string | null
}

/** Local Agent discovery payload. */
interface AgentsPayload {
  readonly agents: readonly AgentInfo[]
  readonly scannedAt: string
}

/** Snapshot the Host returns. */
interface DeviceState {
  readonly self: SelfDevice
  readonly devices: readonly PeerDevice[]
  readonly relay?: RelayStatus
  readonly diagnostics?: Diagnostics
}

/** Page load lifecycle. */
type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly data: DeviceState }
  | { readonly status: 'error' }

/** Whether an unknown value is a record. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Narrow one device row; malformed rows are dropped instead of crashing the page. */
function toPeerDevice(value: unknown): PeerDevice | undefined {
  if (!isRecord(value)) return undefined
  const { id, name, platform, code, online, lastSeen } = value
  if (typeof id !== 'string' || typeof name !== 'string' || typeof platform !== 'string' || typeof code !== 'string') {
    return undefined
  }
  return {
    id,
    name,
    platform,
    code,
    online: online === true,
    lastSeen: typeof lastSeen === 'string' && lastSeen.length > 0 ? lastSeen : null,
  }
}

/** Validate the Host payload before rendering it. */
function toDeviceState(value: unknown): DeviceState | undefined {
  if (!isRecord(value) || !isRecord(value.self) || !Array.isArray(value.devices)) return undefined
  const { id, name, platform, code } = value.self
  if (typeof id !== 'string' || typeof name !== 'string' || typeof platform !== 'string' || typeof code !== 'string') {
    return undefined
  }
  const devices = value.devices.flatMap((entry) => {
    const device = toPeerDevice(entry)
    return device === undefined ? [] : [device]
  })
  const rawRelay = value.relay
  const relay: RelayStatus | undefined = isRecord(rawRelay)
    ? {
      configured: rawRelay.configured === true,
      connected: rawRelay.connected === true,
      url: typeof rawRelay.url === 'string' ? rawRelay.url : null,
      error: typeof rawRelay.error === 'string' ? rawRelay.error : null,
      lastSync: typeof rawRelay.lastSync === 'string' ? rawRelay.lastSync : null,
    }
    : undefined
  const rawDiagnostics = value.diagnostics
  const diagnostics: Diagnostics | undefined = isRecord(rawDiagnostics)
    ? {
      version: typeof rawDiagnostics.version === 'string' ? rawDiagnostics.version : PLUGIN_VERSION,
      dataDir: typeof rawDiagnostics.dataDir === 'string' ? rawDiagnostics.dataDir : '',
      stateDir: typeof rawDiagnostics.stateDir === 'string' ? rawDiagnostics.stateDir : '',
      relayFile: typeof rawDiagnostics.relayFile === 'string' ? rawDiagnostics.relayFile : '',
      relayFileExists: rawDiagnostics.relayFileExists === true,
      source: rawDiagnostics.source === 'relay' ? 'relay' : 'local',
    }
    : undefined
  return {
    self: { id, name, platform, code },
    devices,
    ...(relay === undefined ? {} : { relay }),
    ...(diagnostics === undefined ? {} : { diagnostics }),
  }
}

/** Validate the Host update payload before rendering it. */
function toUpdateInfo(value: unknown): UpdateInfo | undefined {
  if (!isRecord(value) || typeof value.current !== 'string') return undefined
  return {
    current: value.current,
    latest: typeof value.latest === 'string' ? value.latest : null,
    available: value.available === true,
    url: typeof value.url === 'string' ? value.url : null,
    publishedAt: typeof value.publishedAt === 'string' ? value.publishedAt : null,
    checkedAt: typeof value.checkedAt === 'string' ? value.checkedAt : '',
    error: typeof value.error === 'string' ? value.error : null,
  }
}

/** Validate the local Agent payload before rendering it. */
function toAgentsPayload(value: unknown): AgentsPayload | undefined {
  if (!isRecord(value) || !Array.isArray(value.agents)) return undefined
  const agents: AgentInfo[] = []
  for (const raw of value.agents) {
    if (!isRecord(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string') continue
    const sessions: AgentSessionSummary[] = []
    if (Array.isArray(raw.sessions)) {
      for (const item of raw.sessions) {
        if (!isRecord(item) || typeof item.id !== 'string' || typeof item.title !== 'string') continue
        sessions.push({
          id: item.id,
          title: item.title,
          workspace: typeof item.workspace === 'string' ? item.workspace : null,
          summary: typeof item.summary === 'string' ? item.summary : null,
          updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : null,
          messageCount: typeof item.messageCount === 'number' ? item.messageCount : 0,
        })
      }
    }
    agents.push({
      id: raw.id,
      name: raw.name,
      detected: raw.detected === true,
      sessions,
      note: typeof raw.note === 'string' ? raw.note : null,
      source: typeof raw.source === 'string' ? raw.source : null,
    })
  }
  return { agents, scannedAt: typeof value.scannedAt === 'string' ? value.scannedAt : '' }
}

/** Group sessions by workspace while preserving the Host's order. */
function groupSessions(sessions: readonly AgentSessionSummary[]): readonly [string, readonly AgentSessionSummary[]][] {
  const groups = new Map<string, AgentSessionSummary[]>()
  for (const session of sessions) {
    const key = session.workspace ?? ''
    const list = groups.get(key)
    if (list === undefined) groups.set(key, [session])
    else list.push(session)
  }
  return [...groups.entries()]
}

/** Two-digit zero padding. */
function pad(value: number): string {
  return value < 10 ? `0${value}` : String(value)
}

/**
 * Format a stored timestamp in the reader's local time, or return null when
 * the value is not a valid date.
 * @param value - ISO timestamp from the data file.
 * @returns `MM-DD HH:mm`, or null.
 */
function formatLastSeen(value: string | null): string | null {
  if (value === null) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** Decorative glyph for the sidebar row. */
function InterconnectGlyph({ size, active }: PropsRuntime<'sidebar.panellist'>): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={active ? 1.9 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="2.75" y="4.5" width="12.5" height="8.5" rx="1.75" />
      <path d="M6.5 16.5h5.5" />
      <rect x="16" y="11.5" width="5.25" height="8" rx="1.4" />
      <path d="M15.25 8.75h3.5" />
    </svg>
  )
}

/** Small refresh glyph used by the page button. */
function RefreshGlyph(): React.ReactElement {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M20 11a8 8 0 1 0-2.34 5.66" />
      <path d="M20 4v7h-7" />
    </svg>
  )
}

/** Page-level styles, rendered as an element so unmounting removes them. */
function Styles(): React.ReactElement {
  return (
    <style>{`
      .di-root {
        height: 100%;
        overflow-y: auto;
        background: var(--dsw-alias-bg-base);
        color: var(--dsw-alias-label-primary);
      }
      .di-inner {
        width: 100%;
        max-width: 760px;
        margin: 0 auto;
        padding: 28px 32px 40px;
        box-sizing: border-box;
      }
      .di-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
      }
      .di-actions {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .di-headerLeading {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
        flex-wrap: wrap;
      }
      .di-title {
        margin: 0;
        font-size: 20px;
        font-weight: 600;
        letter-spacing: -0.01em;
        line-height: 1.3;
      }
      .di-relay {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary);
        white-space: nowrap;
      }
      .di-relayDot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: var(--dsw-alias-state-warn-primary);
      }
      .di-relayDot[data-state="connected"] { background: var(--dsw-alias-state-success-primary); }
      .di-relayDot[data-state="off"] { background: var(--dsw-alias-state-idle-primary); }
      .di-version {
        flex: none;
        padding: 1px 7px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 999px;
        font-size: 11px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-1);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      }
      .di-updateCard {
        margin-top: 12px;
        padding: 12px 14px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        font-size: 13px;
      }
      .di-updateHint {
        margin-top: 4px;
        font-size: 12px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-errorDetail {
        margin-top: 12px;
        padding: 10px 12px;
        border: 1px solid var(--dsw-alias-state-error-primary);
        border-radius: 8px;
        color: var(--dsw-alias-state-error-primary);
        font-size: 12px;
        line-height: 1.6;
        word-break: break-word;
      }
      .di-note {
        margin-top: 12px;
        font-size: 12px;
        line-height: 1.6;
        color: var(--dsw-alias-label-secondary);
      }
      .di-diag {
        margin-top: 26px;
        padding-top: 12px;
        border-top: 1px solid var(--dsw-alias-border-l1);
        font-size: 12px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-diag summary {
        cursor: pointer;
        user-select: none;
      }
      .di-diagGrid {
        display: grid;
        grid-template-columns: 96px minmax(0, 1fr);
        gap: 6px 12px;
        margin-top: 10px;
        line-height: 1.6;
      }
      .di-diagGrid span { color: var(--dsw-alias-label-secondary); }
      .di-diagGrid code {
        color: var(--dsw-alias-label-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 11px;
        word-break: break-all;
      }
      .di-refresh {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        flex: none;
        padding: 6px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 8px;
        background: var(--dsw-alias-bg-layer-1);
        color: var(--dsw-alias-label-primary);
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }
      .di-refresh:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .di-refresh:disabled { opacity: 0.55; cursor: default; }
      .di-card {
        margin-top: 18px;
        padding: 18px 20px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .di-kicker {
        font-size: 12px;
        line-height: 1.4;
        color: var(--dsw-alias-label-secondary);
      }
      .di-headRow {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 4px;
        flex-wrap: wrap;
      }
      .di-deviceName {
        font-size: 17px;
        font-weight: 600;
        line-height: 1.5;
        word-break: break-word;
      }
      .di-platform {
        flex: none;
        padding: 1px 8px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 999px;
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary);
        background: var(--dsw-alias-bg-layer-2);
      }
      .di-codeRow {
        display: flex;
        align-items: center;
        gap: 10px;
        margin-top: 14px;
        flex-wrap: wrap;
      }
      .di-code {
        display: inline-flex;
        align-items: center;
        padding: 6px 12px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 8px;
        background: var(--dsw-alias-bg-layer-2);
        color: var(--dsw-alias-label-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        font-size: 22px;
        font-weight: 600;
        letter-spacing: 4px;
        line-height: 30px;
        cursor: pointer;
      }
      .di-code:hover { border-color: var(--dsw-alias-border-l2); }
      .di-hint {
        font-size: 12px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-copied {
        font-size: 12px;
        color: var(--dsw-alias-state-success-primary);
      }
      .di-section {
        margin-top: 28px;
      }
      .di-sectionHead {
        display: flex;
        align-items: baseline;
        gap: 8px;
      }
      .di-sectionTitle {
        margin: 0;
        font-size: 13px;
        font-weight: 600;
        color: var(--dsw-alias-label-secondary);
      }
      .di-count {
        font-size: 12px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 12px;
      }
      .di-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        padding: 12px 14px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
        flex-wrap: wrap;
      }
      .di-left {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      .di-avatar {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        flex: none;
        border-radius: 8px;
        background: var(--dsw-alias-bg-layer-2);
        font-size: 13px;
        font-weight: 600;
        text-transform: uppercase;
      }
      .di-rowName {
        font-size: 14px;
        font-weight: 500;
        line-height: 1.5;
      }
      .di-meta {
        font-size: 12px;
        line-height: 1.6;
        color: var(--dsw-alias-label-secondary);
      }
      .di-mono {
        font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        letter-spacing: 1px;
      }
      .di-right {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .di-status {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        font-size: 12px;
        line-height: 18px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-dot {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--dsw-alias-state-idle-primary);
      }
      .di-dot[data-online="true"] { background: var(--dsw-alias-state-success-primary); }
      .di-lastSeen {
        font-size: 12px;
        color: var(--dsw-alias-label-secondary);
        min-width: 0;
      }
      .di-empty {
        margin-top: 12px;
        padding: 34px 20px;
        border: 1px dashed var(--dsw-alias-border-l2);
        border-radius: 12px;
        text-align: center;
        font-size: 13px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-error {
        margin-top: 18px;
        padding: 20px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 12px;
        background: var(--dsw-alias-bg-layer-1);
        font-size: 13px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-errorRow {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .di-agents {
        margin-top: 28px;
      }
      .di-agentList {
        display: flex;
        flex-direction: column;
        gap: 10px;
        margin-top: 12px;
      }
      .di-agent {
        padding: 12px 14px;
        border: 1px solid var(--dsw-alias-border-l1);
        border-radius: 10px;
        background: var(--dsw-alias-bg-layer-1);
      }
      .di-agent[data-detected="false"] { opacity: 0.72; }
      .di-agentHead {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .di-agentName {
        font-size: 13px;
        font-weight: 600;
        color: var(--dsw-alias-label-primary);
      }
      .di-agentMeta {
        font-size: 12px;
        color: var(--dsw-alias-label-secondary);
        white-space: nowrap;
      }
      .di-agentNote {
        margin-top: 4px;
        font-size: 12px;
        line-height: 1.6;
        color: var(--dsw-alias-label-secondary);
      }
      .di-sessionList {
        margin-top: 10px;
        max-height: 420px;
        overflow: auto;
        border-top: 1px solid var(--dsw-alias-border-l1);
        padding-top: 8px;
      }
      .di-sessionGroup + .di-sessionGroup { margin-top: 10px; }
      .di-sessionGroupTitle {
        margin: 4px 0 6px;
        font-size: 11px;
        color: var(--dsw-alias-label-secondary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .di-session {
        padding: 8px 0;
        border-top: 1px dashed var(--dsw-alias-border-l1);
      }
      .di-sessionTop {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
      }
      .di-sessionTitle {
        font-size: 12px;
        line-height: 1.6;
        color: var(--dsw-alias-label-primary);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .di-sessionTime {
        flex: none;
        font-size: 11px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-sessionSummary {
        margin-top: 3px;
        font-size: 12px;
        line-height: 1.6;
        color: var(--dsw-alias-label-secondary);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }
      .di-sessionMeta {
        margin-top: 3px;
        font-size: 11px;
        color: var(--dsw-alias-label-secondary);
      }
      .di-footer {
        margin-top: 30px;
        padding-top: 14px;
        border-top: 1px solid var(--dsw-alias-border-l1);
        font-size: 12px;
        line-height: 1.6;
        color: var(--dsw-alias-label-secondary);
      }
    `}</style>
  )
}

/** One row in the connected-device list. */
function DeviceRow({ device, onlineLabel, offlineLabel, lastSeenLabel }: {
  readonly device: PeerDevice
  readonly onlineLabel: string
  readonly offlineLabel: string
  readonly lastSeenLabel: string
}): React.ReactElement {
  const seen = formatLastSeen(device.lastSeen)
  return (
    <div className="di-row">
      <div className="di-left">
        <span className="di-avatar" aria-hidden="true">{device.name.slice(0, 1)}</span>
        <div>
          <div className="di-rowName">{device.name}</div>
          <div className="di-meta">
            {device.platform} · <span className="di-mono">{device.code}</span>
          </div>
        </div>
      </div>
      <div className="di-right">
        <span className="di-status">
          <span className="di-dot" data-online={device.online ? 'true' : 'false'} aria-hidden="true" />
          {device.online ? onlineLabel : offlineLabel}
        </span>
        <span className="di-lastSeen">
          {seen === null ? '' : `${lastSeenLabel} ${seen}`}
        </span>
      </div>
    </div>
  )
}

/** Page props: the standard main-slot runtime share plus this namespace's `t`. */
export type DeviceInterconnectPageProps = PropsRuntime<'main'> & PropsLocale<'device-interconnect'>

/**
 * The main-panel page: this device's card, the connected-device list, and the
 * phase note. Data is fetched on mount and on every refresh.
 * @param props - slot runtime props, including the bound translator.
 * @returns the page.
 */
export function DeviceInterconnectPage({ t }: DeviceInterconnectPageProps): React.ReactElement {
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [update, setUpdate] = useState<{ status: 'idle' | 'checking' | 'done' | 'error'; info?: UpdateInfo }>({ status: 'idle' })
  const [agents, setAgents] = useState<AgentsPayload | undefined>(undefined)
  const [agentsError, setAgentsError] = useState(false)
  const [copied, setCopied] = useState(false)
  const controller = useRef<AbortController | null>(null)
  const copyTimer = useRef<number | undefined>(undefined)

  const load = useCallback(async (): Promise<void> => {
    controller.current?.abort()
    const current = new AbortController()
    controller.current = current
    setState((previous) => (previous.status === 'ready' ? previous : { status: 'loading' }))
    try {
      const response = await fetch(STATE_PATH, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
        signal: current.signal,
      })
      if (!response.ok) throw new Error(`state request failed: ${response.status}`)
      const data = toDeviceState(await response.json() as unknown)
      if (data === undefined) throw new Error('unexpected state payload')
      if (current.signal.aborted) return
      setState({ status: 'ready', data })
    } catch (error) {
      if (current.signal.aborted) return
      setState({ status: 'error' })
    }
  }, [])

  const loadAgents = useCallback(async (): Promise<void> => {
    setAgentsError(false)
    try {
      const response = await fetch(AGENTS_PATH, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      })
      if (!response.ok) throw new Error(`agents request failed: ${response.status}`)
      const payload = toAgentsPayload(await response.json() as unknown)
      if (payload === undefined) throw new Error('unexpected agents payload')
      setAgents(payload)
    } catch {
      setAgentsError(true)
    }
  }, [])

  useEffect(() => {
    void load()
    void loadAgents()
    return () => {
      controller.current?.abort()
      if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current)
    }
  }, [load, loadAgents])

  const runUpdateCheck = useCallback(async (): Promise<void> => {
    setUpdate({ status: 'checking' })
    try {
      const response = await fetch(UPDATE_PATH, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      })
      if (!response.ok) throw new Error(`update request failed: ${response.status}`)
      const info = toUpdateInfo(await response.json() as unknown)
      if (info === undefined) throw new Error('unexpected update payload')
      setUpdate({ status: 'done', info })
    } catch {
      setUpdate({ status: 'error' })
    }
  }, [])

  const copyCode = useCallback(async (code: string): Promise<void> => {
    if (copyTimer.current !== undefined) window.clearTimeout(copyTimer.current)
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch {
      setCopied(false)
    }
    copyTimer.current = window.setTimeout(() => setCopied(false), 1800)
  }, [])

  const busy = state.status === 'loading'
  const data = state.status === 'ready' ? state.data : undefined

  return (
    <div
      className="di-root"
      data-dsh-device-interconnect=""
      style={{ fontFamily: 'inherit' }}
    >
      <Styles />
      <div className="di-inner">
        <header className="di-header">
          <div className="di-headerLeading">
            <h1 className="di-title">{t('title')}</h1>
            {data === undefined ? null : (
              <span className="di-relay" title={data.relay?.error ?? undefined}>
                <span
                  className="di-relayDot"
                  data-state={data.relay?.configured ? (data.relay.connected ? 'connected' : 'configured') : 'off'}
                  aria-hidden="true"
                />
                {data.relay?.configured
                  ? data.relay.connected ? t('relayConnected') : t('relayDisconnected')
                  : t('relayUnconfigured')}
              </span>
            )}
            <span className="di-version">v{data?.diagnostics?.version ?? PLUGIN_VERSION}</span>
          </div>
          <div className="di-actions">
            <button
              type="button"
              className="di-refresh"
              onClick={() => { void runUpdateCheck() }}
              disabled={update.status === 'checking'}
            >
              {update.status === 'checking' ? t('checkingUpdate') : t('checkUpdate')}
            </button>
            <button type="button" className="di-refresh" onClick={() => { void load(); void loadAgents() }} disabled={busy}>
              <RefreshGlyph />
              {busy ? t('refreshing') : t('refresh')}
            </button>
          </div>
        </header>

        {update.status === 'done' && update.info ? (
          update.info.error ? (
            <div className="di-errorDetail" role="alert">
              {t('updateFailed')}: {update.info.error}
            </div>
          ) : update.info.available ? (
            <div className="di-updateCard">
              <div>
                <strong>{t('updateAvailable')} v{update.info.latest}</strong>
                <div className="di-updateHint">{t('updateHint')}</div>
              </div>
              <div className="di-actions">
                <a
                  className="di-refresh"
                  href={update.info.url ?? 'https://github.com'}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('updateOpen')}
                </a>
                <button type="button" className="di-refresh" onClick={() => setUpdate({ status: 'idle' })}>
                  {t('updateCancel')}
                </button>
              </div>
            </div>
          ) : (
            <div className="di-note">{t('updateLatest')} v{update.info.current}</div>
          )
        ) : null}

        {update.status === 'error' ? (
          <div className="di-errorDetail" role="alert">{t('updateFailed')}</div>
        ) : null}

        {data?.relay?.error ? (
          <div className="di-errorDetail" role="alert">
            {t('relayError')}: {data.relay.error}
          </div>
        ) : null}

        {data?.diagnostics?.source === 'local' ? (
          <div className="di-note">{t('localNote')}</div>
        ) : null}

        {data === undefined ? null : (
          <section className="di-card" aria-label={t('self')}>
            <div className="di-kicker">{t('self')}</div>
            <div className="di-headRow">
              <span className="di-deviceName">{data.self.name}</span>
              <span className="di-platform">{data.self.platform}</span>
            </div>
            <div className="di-codeRow">
              <button
                type="button"
                className="di-code"
                title={t('copyHint')}
                aria-label={`${t('copyHint')}: ${data.self.code}`}
                onClick={() => { void copyCode(data.self.code) }}
              >
                {data.self.code}
              </button>
              {copied
                ? <span className="di-copied" role="status">{t('copied')}</span>
                : <span className="di-hint">{t('copyHint')}</span>}
            </div>
          </section>
        )}

        {state.status === 'loading' ? (
          <div className="di-empty" role="status">{t('loading')}</div>
        ) : null}

        {state.status === 'error' ? (
          <div className="di-error">
            <div className="di-errorRow">
              <span>{t('loadFailed')}</span>
              <button type="button" className="di-refresh" onClick={() => { void load() }}>{t('retry')}</button>
            </div>
          </div>
        ) : null}

        {data === undefined ? null : (
          <section className="di-section" aria-label={t('devices')}>
            <div className="di-sectionHead">
              <h2 className="di-sectionTitle">{t('devices')}</h2>
              <span className="di-count">{data.devices.length}</span>
            </div>
            {data.devices.length === 0 ? (
              <div className="di-empty">{t('empty')}</div>
            ) : (
              <div className="di-list">
                {data.devices.map((device) => (
                  <DeviceRow
                    key={device.id}
                    device={device}
                    onlineLabel={t('online')}
                    offlineLabel={t('offline')}
                    lastSeenLabel={t('lastSeen')}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {agentsError ? (
          <div className="di-errorDetail" role="alert">{t('agentsFailed')}</div>
        ) : null}

        {agents === undefined ? null : (
          <section className="di-section di-agents" aria-label={t('agents')}>
            <div className="di-sectionHead">
              <h2 className="di-sectionTitle">{t('agents')}</h2>
              <span className="di-count">{agents.agents.filter((agent) => agent.detected).length}</span>
            </div>
            <div className="di-agentNote">{t('agentsLocal')} · {t('agentsNext')}</div>
            <div className="di-agentList">
              {agents.agents.map((agent) => (
                <div className="di-agent" key={agent.id} data-detected={agent.detected ? 'true' : 'false'}>
                  <div className="di-agentHead">
                    <span className="di-agentName">{agent.name}</span>
                    <span className="di-agentMeta">
                      {agent.detected
                        ? `${agent.sessions.length} ${t('sessionsUnit')}`
                        : t('agentMissing')}
                    </span>
                  </div>
                  {agent.note === null ? null : <div className="di-agentNote">{agent.note}</div>}
                  {agent.sessions.length === 0 ? null : (
                    <div className="di-sessionList">
                      {groupSessions(agent.sessions).map(([workspace, sessions]) => (
                        <div className="di-sessionGroup" key={`${agent.id}:${workspace}`}>
                          <div className="di-sessionGroupTitle">
                            {workspace === '' ? t('unfiled') : workspace}
                          </div>
                          {sessions.map((session) => {
                            const seen = formatLastSeen(session.updatedAt)
                            return (
                              <div className="di-session" key={`${agent.id}:${session.id}`}>
                                <div className="di-sessionTop">
                                  <span className="di-sessionTitle">{session.title}</span>
                                  <span className="di-sessionTime">{seen ?? ''}</span>
                                </div>
                                {session.summary === null ? null : (
                                  <div className="di-sessionSummary">{session.summary}</div>
                                )}
                                <div className="di-sessionMeta">
                                  {session.messageCount > 0
                                    ? `${session.messageCount} ${t('messagesUnit')}`
                                    : t('summaryOnly')}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {data === undefined ? null : (
          <details className="di-diag">
            <summary>{t('diag')}</summary>
            {data.diagnostics === undefined ? (
              <div className="di-note">{t('hostOldNote')}</div>
            ) : (
              <div className="di-diagGrid">
                <span>{t('diagVersion')}</span>
                <code>{data.diagnostics.version}</code>
                <span>{t('diagSource')}</span>
                <code>{data.diagnostics.source === 'relay' ? t('diagSourceRelay') : t('diagSourceLocal')}</code>
                <span>{t('diagStateDir')}</span>
                <code>{data.diagnostics.stateDir || '-'}</code>
                <span>{t('diagDataDir')}</span>
                <code>{data.diagnostics.dataDir || '-'}</code>
                <span>{t('diagRelayFile')}</span>
                <code>
                  {data.diagnostics.relayFile || '-'} ({data.diagnostics.relayFileExists ? t('diagExists') : t('diagMissing')})
                </code>
                <span>{t('diagRelayStatus')}</span>
                <code>
                  {data.relay?.configured
                    ? data.relay.connected ? t('relayConnected') : t('relayDisconnected')
                    : t('relayUnconfigured')}
                </code>
                <span>{t('diagLastSync')}</span>
                <code>{data.relay?.lastSync ?? '-'}</code>
                {data.relay?.error ? (
                  <>
                    <span>{t('relayError')}</span>
                    <code>{data.relay.error}</code>
                  </>
                ) : null}
              </div>
            )}
          </details>
        )}

        <footer className="di-footer">{data?.relay?.configured ? t('footerRelay') : t('footer')}</footer>
      </div>
    </div>
  )
}

/** Required client services. */
export const inject = ['slots', 'locale']

/**
 * Register the dictionaries, the main page, and the sidebar row. The sidebar
 * owns the row's button, active state, and rail tooltip; this plugin supplies
 * only the icon and the label.
 * @param ctx - Client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'device-interconnect: dictionaries')
  const t = ctx.locale.bind(NS)

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
    locale: NS,
  }, DeviceInterconnectPage))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 5,
    locale: NS,
    label: () => t('panel'),
  }, InterconnectGlyph))
}
