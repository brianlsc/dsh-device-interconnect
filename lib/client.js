window.__ModuleLoader__.load({
  id: "@brianlsc/dsh-device-interconnect",
  factory(require) {
    var module = { exports: {} };
    var exports = module.exports;
    "use strict";
    var __create = Object.create;
    var __defProp = Object.defineProperty;
    var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
    var __getOwnPropNames = Object.getOwnPropertyNames;
    var __getProtoOf = Object.getPrototypeOf;
    var __hasOwnProp = Object.prototype.hasOwnProperty;
    var __export = (target, all) => {
      for (var name in all)
        __defProp(target, name, { get: all[name], enumerable: true });
    };
    var __copyProps = (to, from, except, desc) => {
      if (from && typeof from === "object" || typeof from === "function") {
        for (let key of __getOwnPropNames(from))
          if (!__hasOwnProp.call(to, key) && key !== except)
            __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
      }
      return to;
    };
    var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
      // If the importer is in node compatibility mode or this is not an ESM
      // file that has been converted to a CommonJS file using a Babel-
      // compatible transform (i.e. "__esModule" has not been set), then set
      // "default" to the CommonJS "module.exports" for node compatibility.
      isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
      mod
    ));
    var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

    // src/client/index.tsx
    var index_exports = {};
    __export(index_exports, {
      DeviceInterconnectPage: () => DeviceInterconnectPage,
      apply: () => apply,
      inject: () => inject
    });
    module.exports = __toCommonJS(index_exports);
    var import_react = __toESM(require("react"), 1);
    var NS = "device-interconnect";
    var PANEL_ID = "device-interconnect";
    var STATE_PATH = "/api/device-interconnect/state";
    var UPDATE_PATH = "/api/device-interconnect/update";
    var AGENTS_PATH = "/api/device-interconnect/agents";
    var PLUGIN_VERSION = "0.4.1";
    var zh = {
      panel: "\u8BBE\u5907\u4E92\u8054",
      title: "\u8BBE\u5907\u4E92\u8054",
      refresh: "\u5237\u65B0",
      refreshing: "\u5237\u65B0\u4E2D\u2026",
      loading: "\u6B63\u5728\u8BFB\u53D6\u2026",
      self: "\u672C\u673A",
      devices: "\u5DF2\u8FDE\u63A5\u8BBE\u5907",
      empty: "\u8FD8\u6CA1\u6709\u8FDE\u63A5\u5176\u4ED6\u8BBE\u5907",
      online: "\u5728\u7EBF",
      offline: "\u79BB\u7EBF",
      lastSeen: "\u6700\u8FD1\u6D3B\u8DC3",
      code: "\u8BBE\u5907\u7801",
      copyHint: "\u70B9\u51FB\u590D\u5236",
      copied: "\u8BBE\u5907\u7801\u5DF2\u590D\u5236",
      copyFailed: "\u590D\u5236\u5931\u8D25\uFF0C\u8BF7\u624B\u52A8\u9009\u62E9\u8BBE\u5907\u7801",
      loadFailed: "\u8BFB\u53D6\u8BBE\u5907\u6570\u636E\u5931\u8D25",
      retry: "\u91CD\u8BD5",
      footer: "\u8FD9\u4E00\u671F\u53EA\u6709\u672C\u673A\uFF0C\u914D\u5BF9\u4E0E\u540C\u6B65\u5728\u4E0B\u4E00\u671F\u3002",
      footerRelay: "\u8BBE\u5907\u72B6\u6001\u901A\u8FC7\u4E2D\u7EE7\u540C\u6B65\u3002",
      relayConnected: "\u4E2D\u7EE7\u5DF2\u8FDE\u63A5",
      relayDisconnected: "\u4E2D\u7EE7\u672A\u8FDE\u63A5",
      relayUnconfigured: "\u4E2D\u7EE7\u672A\u914D\u7F6E",
      localNote: "\u5F53\u524D\u663E\u793A\u672C\u5730\u793A\u4F8B\u6570\u636E\uFF0C\u8FD8\u6CA1\u6709\u8FDE\u63A5\u4E2D\u7EE7\u3002",
      relayError: "\u4E2D\u7EE7\u9519\u8BEF",
      diag: "\u8BCA\u65AD\u4FE1\u606F",
      diagVersion: "\u63D2\u4EF6\u7248\u672C",
      diagSource: "\u6570\u636E\u6765\u6E90",
      diagSourceRelay: "\u4E2D\u7EE7",
      diagSourceLocal: "\u672C\u5730 fixtures",
      diagDataDir: "fixtures \u76EE\u5F55",
      diagStateDir: "\u72B6\u6001\u76EE\u5F55",
      diagRelayFile: "relay.json",
      diagExists: "\u5B58\u5728",
      diagMissing: "\u4E0D\u5B58\u5728",
      diagRelayStatus: "\u4E2D\u7EE7\u72B6\u6001",
      diagLastSync: "\u6700\u540E\u540C\u6B65",
      hostOldNote: "Host \u6CA1\u6709\u8FD4\u56DE\u8BCA\u65AD\u4FE1\u606F\uFF0C\u63D2\u4EF6 Host \u53EF\u80FD\u4ECD\u662F\u65E7\u7248\u672C\u3002",
      checkUpdate: "\u68C0\u67E5\u66F4\u65B0",
      checkingUpdate: "\u68C0\u67E5\u4E2D\u2026",
      updateLatest: "\u5DF2\u662F\u6700\u65B0\u7248\u672C",
      updateAvailable: "\u53D1\u73B0\u65B0\u7248\u672C",
      updateOpen: "\u6253\u5F00\u53D1\u5E03\u9875",
      updateCancel: "\u53D6\u6D88",
      updateFailed: "\u68C0\u67E5\u66F4\u65B0\u5931\u8D25",
      updateHint: "GitHub \u5B89\u88C5\u9700\u8981\u4E0B\u8F7D\u540E\u91CD\u65B0\u5B89\u88C5\uFF0C\u91CD\u542F DSH \u751F\u6548\u3002",
      agents: "Agent \u4F1A\u8BDD",
      agentsLocal: "\u672C\u673A \xB7 \u53EA\u8BFB",
      agentsNext: "\u5176\u4ED6\u8BBE\u5907\u7684\u4F1A\u8BDD\u7D22\u5F15\u5728\u4E0B\u4E00\u9636\u6BB5\u3002",
      sessionsUnit: "\u4E2A\u4F1A\u8BDD",
      messagesUnit: "\u6761\u6D88\u606F",
      unfiled: "\u672A\u5206\u7EC4",
      summaryOnly: "\u4EC5\u6807\u9898/\u6458\u8981",
      agentMissing: "\u672A\u68C0\u6D4B\u5230",
      agentsFailed: "\u8BFB\u53D6 Agent \u4F1A\u8BDD\u5931\u8D25"
    };
    var en = {
      panel: "Devices",
      title: "Devices",
      refresh: "Refresh",
      refreshing: "Refreshing\u2026",
      loading: "Loading\u2026",
      self: "This device",
      devices: "Connected devices",
      empty: "No other devices connected yet",
      online: "Online",
      offline: "Offline",
      lastSeen: "Last active",
      code: "Device code",
      copyHint: "Click to copy",
      copied: "Device code copied",
      copyFailed: "Copy failed, select the code manually",
      loadFailed: "Could not load device data",
      retry: "Retry",
      footer: "This phase covers this device only; pairing and sync come next.",
      footerRelay: "Device status is synced through the relay.",
      relayConnected: "Relay connected",
      relayDisconnected: "Relay disconnected",
      relayUnconfigured: "Relay not configured",
      localNote: "Showing local sample data; the relay is not connected.",
      relayError: "Relay error",
      diag: "Diagnostics",
      diagVersion: "Plugin version",
      diagSource: "Data source",
      diagSourceRelay: "Relay",
      diagSourceLocal: "Local fixtures",
      diagDataDir: "Fixtures directory",
      diagStateDir: "State directory",
      diagRelayFile: "relay.json",
      diagExists: "present",
      diagMissing: "missing",
      diagRelayStatus: "Relay status",
      diagLastSync: "Last sync",
      hostOldNote: "The Host returned no diagnostics; its plugin code may be older.",
      checkUpdate: "Check for updates",
      checkingUpdate: "Checking\u2026",
      updateLatest: "Up to date",
      updateAvailable: "New version",
      updateOpen: "Open release",
      updateCancel: "Cancel",
      updateFailed: "Update check failed",
      updateHint: "GitHub installs need a manual reinstall and a DSH restart.",
      agents: "Agent sessions",
      agentsLocal: "This device \xB7 read-only",
      agentsNext: "Session indexes from other devices come next.",
      sessionsUnit: "sessions",
      messagesUnit: "messages",
      unfiled: "Ungrouped",
      summaryOnly: "Title/summary only",
      agentMissing: "Not detected",
      agentsFailed: "Could not read Agent sessions"
    };
    function isRecord(value) {
      return typeof value === "object" && value !== null;
    }
    function toPeerDevice(value) {
      if (!isRecord(value)) return void 0;
      const { id, name, platform, code, online, lastSeen } = value;
      if (typeof id !== "string" || typeof name !== "string" || typeof platform !== "string" || typeof code !== "string") {
        return void 0;
      }
      return {
        id,
        name,
        platform,
        code,
        online: online === true,
        lastSeen: typeof lastSeen === "string" && lastSeen.length > 0 ? lastSeen : null
      };
    }
    function toDeviceState(value) {
      if (!isRecord(value) || !isRecord(value.self) || !Array.isArray(value.devices)) return void 0;
      const { id, name, platform, code } = value.self;
      if (typeof id !== "string" || typeof name !== "string" || typeof platform !== "string" || typeof code !== "string") {
        return void 0;
      }
      const devices = value.devices.flatMap((entry) => {
        const device = toPeerDevice(entry);
        return device === void 0 ? [] : [device];
      });
      const rawRelay = value.relay;
      const relay = isRecord(rawRelay) ? {
        configured: rawRelay.configured === true,
        connected: rawRelay.connected === true,
        url: typeof rawRelay.url === "string" ? rawRelay.url : null,
        error: typeof rawRelay.error === "string" ? rawRelay.error : null,
        lastSync: typeof rawRelay.lastSync === "string" ? rawRelay.lastSync : null
      } : void 0;
      const rawDiagnostics = value.diagnostics;
      const diagnostics = isRecord(rawDiagnostics) ? {
        version: typeof rawDiagnostics.version === "string" ? rawDiagnostics.version : PLUGIN_VERSION,
        dataDir: typeof rawDiagnostics.dataDir === "string" ? rawDiagnostics.dataDir : "",
        stateDir: typeof rawDiagnostics.stateDir === "string" ? rawDiagnostics.stateDir : "",
        relayFile: typeof rawDiagnostics.relayFile === "string" ? rawDiagnostics.relayFile : "",
        relayFileExists: rawDiagnostics.relayFileExists === true,
        source: rawDiagnostics.source === "relay" ? "relay" : "local"
      } : void 0;
      return {
        self: { id, name, platform, code },
        devices,
        ...relay === void 0 ? {} : { relay },
        ...diagnostics === void 0 ? {} : { diagnostics }
      };
    }
    function toUpdateInfo(value) {
      if (!isRecord(value) || typeof value.current !== "string") return void 0;
      return {
        current: value.current,
        latest: typeof value.latest === "string" ? value.latest : null,
        available: value.available === true,
        url: typeof value.url === "string" ? value.url : null,
        publishedAt: typeof value.publishedAt === "string" ? value.publishedAt : null,
        checkedAt: typeof value.checkedAt === "string" ? value.checkedAt : "",
        error: typeof value.error === "string" ? value.error : null
      };
    }
    function toAgentsPayload(value) {
      if (!isRecord(value) || !Array.isArray(value.agents)) return void 0;
      const agents = [];
      for (const raw of value.agents) {
        if (!isRecord(raw) || typeof raw.id !== "string" || typeof raw.name !== "string") continue;
        const sessions = [];
        if (Array.isArray(raw.sessions)) {
          for (const item of raw.sessions) {
            if (!isRecord(item) || typeof item.id !== "string" || typeof item.title !== "string") continue;
            sessions.push({
              id: item.id,
              title: item.title,
              workspace: typeof item.workspace === "string" ? item.workspace : null,
              summary: typeof item.summary === "string" ? item.summary : null,
              updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : null,
              messageCount: typeof item.messageCount === "number" ? item.messageCount : 0
            });
          }
        }
        agents.push({
          id: raw.id,
          name: raw.name,
          detected: raw.detected === true,
          sessions,
          note: typeof raw.note === "string" ? raw.note : null,
          source: typeof raw.source === "string" ? raw.source : null
        });
      }
      return { agents, scannedAt: typeof value.scannedAt === "string" ? value.scannedAt : "" };
    }
    function groupSessions(sessions) {
      const groups = /* @__PURE__ */ new Map();
      for (const session of sessions) {
        const key = session.workspace ?? "";
        const list = groups.get(key);
        if (list === void 0) groups.set(key, [session]);
        else list.push(session);
      }
      return [...groups.entries()];
    }
    function pad(value) {
      return value < 10 ? `0${value}` : String(value);
    }
    function formatLastSeen(value) {
      if (value === null) return null;
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return null;
      return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
    }
    function InterconnectGlyph({ size, active }) {
      return /* @__PURE__ */ import_react.default.createElement(
        "svg",
        {
          width: size,
          height: size,
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: active ? 1.9 : 1.6,
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
          focusable: "false"
        },
        /* @__PURE__ */ import_react.default.createElement("rect", { x: "2.75", y: "4.5", width: "12.5", height: "8.5", rx: "1.75" }),
        /* @__PURE__ */ import_react.default.createElement("path", { d: "M6.5 16.5h5.5" }),
        /* @__PURE__ */ import_react.default.createElement("rect", { x: "16", y: "11.5", width: "5.25", height: "8", rx: "1.4" }),
        /* @__PURE__ */ import_react.default.createElement("path", { d: "M15.25 8.75h3.5" })
      );
    }
    function RefreshGlyph() {
      return /* @__PURE__ */ import_react.default.createElement(
        "svg",
        {
          width: "14",
          height: "14",
          viewBox: "0 0 24 24",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: "1.8",
          strokeLinecap: "round",
          strokeLinejoin: "round",
          "aria-hidden": "true",
          focusable: "false"
        },
        /* @__PURE__ */ import_react.default.createElement("path", { d: "M20 11a8 8 0 1 0-2.34 5.66" }),
        /* @__PURE__ */ import_react.default.createElement("path", { d: "M20 4v7h-7" })
      );
    }
    function Styles() {
      return /* @__PURE__ */ import_react.default.createElement("style", null, `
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
        `);
    }
    function DeviceRow({ device, onlineLabel, offlineLabel, lastSeenLabel }) {
      const seen = formatLastSeen(device.lastSeen);
      return /* @__PURE__ */ import_react.default.createElement("div", { className: "di-row" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-left" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "di-avatar", "aria-hidden": "true" }, device.name.slice(0, 1)), /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-rowName" }, device.name), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-meta" }, device.platform, " \xB7 ", /* @__PURE__ */ import_react.default.createElement("span", { className: "di-mono" }, device.code)))), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-right" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "di-status" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "di-dot", "data-online": device.online ? "true" : "false", "aria-hidden": "true" }), device.online ? onlineLabel : offlineLabel), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-lastSeen" }, seen === null ? "" : `${lastSeenLabel} ${seen}`)));
    }
    function DeviceInterconnectPage({ t }) {
      const [state, setState] = (0, import_react.useState)({ status: "loading" });
      const [update, setUpdate] = (0, import_react.useState)({ status: "idle" });
      const [agents, setAgents] = (0, import_react.useState)(void 0);
      const [agentsError, setAgentsError] = (0, import_react.useState)(false);
      const [copied, setCopied] = (0, import_react.useState)(false);
      const controller = (0, import_react.useRef)(null);
      const copyTimer = (0, import_react.useRef)(void 0);
      const load = (0, import_react.useCallback)(async () => {
        controller.current?.abort();
        const current = new AbortController();
        controller.current = current;
        setState((previous) => previous.status === "ready" ? previous : { status: "loading" });
        try {
          const response = await fetch(STATE_PATH, {
            credentials: "same-origin",
            cache: "no-store",
            headers: { accept: "application/json" },
            signal: current.signal
          });
          if (!response.ok) throw new Error(`state request failed: ${response.status}`);
          const data2 = toDeviceState(await response.json());
          if (data2 === void 0) throw new Error("unexpected state payload");
          if (current.signal.aborted) return;
          setState({ status: "ready", data: data2 });
        } catch (error) {
          if (current.signal.aborted) return;
          setState({ status: "error" });
        }
      }, []);
      const loadAgents = (0, import_react.useCallback)(async () => {
        setAgentsError(false);
        try {
          const response = await fetch(AGENTS_PATH, {
            credentials: "same-origin",
            cache: "no-store",
            headers: { accept: "application/json" }
          });
          if (!response.ok) throw new Error(`agents request failed: ${response.status}`);
          const payload = toAgentsPayload(await response.json());
          if (payload === void 0) throw new Error("unexpected agents payload");
          setAgents(payload);
        } catch {
          setAgentsError(true);
        }
      }, []);
      (0, import_react.useEffect)(() => {
        void load();
        void loadAgents();
        return () => {
          controller.current?.abort();
          if (copyTimer.current !== void 0) window.clearTimeout(copyTimer.current);
        };
      }, [load, loadAgents]);
      const runUpdateCheck = (0, import_react.useCallback)(async () => {
        setUpdate({ status: "checking" });
        try {
          const response = await fetch(UPDATE_PATH, {
            credentials: "same-origin",
            cache: "no-store",
            headers: { accept: "application/json" }
          });
          if (!response.ok) throw new Error(`update request failed: ${response.status}`);
          const info = toUpdateInfo(await response.json());
          if (info === void 0) throw new Error("unexpected update payload");
          setUpdate({ status: "done", info });
        } catch {
          setUpdate({ status: "error" });
        }
      }, []);
      const copyCode = (0, import_react.useCallback)(async (code) => {
        if (copyTimer.current !== void 0) window.clearTimeout(copyTimer.current);
        try {
          await navigator.clipboard.writeText(code);
          setCopied(true);
        } catch {
          setCopied(false);
        }
        copyTimer.current = window.setTimeout(() => setCopied(false), 1800);
      }, []);
      const busy = state.status === "loading";
      const data = state.status === "ready" ? state.data : void 0;
      return /* @__PURE__ */ import_react.default.createElement(
        "div",
        {
          className: "di-root",
          "data-dsh-device-interconnect": "",
          style: { fontFamily: "inherit" }
        },
        /* @__PURE__ */ import_react.default.createElement(Styles, null),
        /* @__PURE__ */ import_react.default.createElement("div", { className: "di-inner" }, /* @__PURE__ */ import_react.default.createElement("header", { className: "di-header" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-headerLeading" }, /* @__PURE__ */ import_react.default.createElement("h1", { className: "di-title" }, t("title")), data === void 0 ? null : /* @__PURE__ */ import_react.default.createElement("span", { className: "di-relay", title: data.relay?.error ?? void 0 }, /* @__PURE__ */ import_react.default.createElement(
          "span",
          {
            className: "di-relayDot",
            "data-state": data.relay?.configured ? data.relay.connected ? "connected" : "configured" : "off",
            "aria-hidden": "true"
          }
        ), data.relay?.configured ? data.relay.connected ? t("relayConnected") : t("relayDisconnected") : t("relayUnconfigured")), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-version" }, "v", data?.diagnostics?.version ?? PLUGIN_VERSION)), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-actions" }, /* @__PURE__ */ import_react.default.createElement(
          "button",
          {
            type: "button",
            className: "di-refresh",
            onClick: () => {
              void runUpdateCheck();
            },
            disabled: update.status === "checking"
          },
          update.status === "checking" ? t("checkingUpdate") : t("checkUpdate")
        ), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "di-refresh", onClick: () => {
          void load();
          void loadAgents();
        }, disabled: busy }, /* @__PURE__ */ import_react.default.createElement(RefreshGlyph, null), busy ? t("refreshing") : t("refresh")))), update.status === "done" && update.info ? update.info.error ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-errorDetail", role: "alert" }, t("updateFailed"), ": ", update.info.error) : update.info.available ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-updateCard" }, /* @__PURE__ */ import_react.default.createElement("div", null, /* @__PURE__ */ import_react.default.createElement("strong", null, t("updateAvailable"), " v", update.info.latest), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-updateHint" }, t("updateHint"))), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-actions" }, /* @__PURE__ */ import_react.default.createElement(
          "a",
          {
            className: "di-refresh",
            href: update.info.url ?? "https://github.com",
            target: "_blank",
            rel: "noreferrer"
          },
          t("updateOpen")
        ), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "di-refresh", onClick: () => setUpdate({ status: "idle" }) }, t("updateCancel")))) : /* @__PURE__ */ import_react.default.createElement("div", { className: "di-note" }, t("updateLatest"), " v", update.info.current) : null, update.status === "error" ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-errorDetail", role: "alert" }, t("updateFailed")) : null, data?.relay?.error ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-errorDetail", role: "alert" }, t("relayError"), ": ", data.relay.error) : null, data?.diagnostics?.source === "local" ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-note" }, t("localNote")) : null, data === void 0 ? null : /* @__PURE__ */ import_react.default.createElement("section", { className: "di-card", "aria-label": t("self") }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-kicker" }, t("self")), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-headRow" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "di-deviceName" }, data.self.name), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-platform" }, data.self.platform)), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-codeRow" }, /* @__PURE__ */ import_react.default.createElement(
          "button",
          {
            type: "button",
            className: "di-code",
            title: t("copyHint"),
            "aria-label": `${t("copyHint")}: ${data.self.code}`,
            onClick: () => {
              void copyCode(data.self.code);
            }
          },
          data.self.code
        ), copied ? /* @__PURE__ */ import_react.default.createElement("span", { className: "di-copied", role: "status" }, t("copied")) : /* @__PURE__ */ import_react.default.createElement("span", { className: "di-hint" }, t("copyHint")))), state.status === "loading" ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-empty", role: "status" }, t("loading")) : null, state.status === "error" ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-error" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-errorRow" }, /* @__PURE__ */ import_react.default.createElement("span", null, t("loadFailed")), /* @__PURE__ */ import_react.default.createElement("button", { type: "button", className: "di-refresh", onClick: () => {
          void load();
        } }, t("retry")))) : null, data === void 0 ? null : /* @__PURE__ */ import_react.default.createElement("section", { className: "di-section", "aria-label": t("devices") }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sectionHead" }, /* @__PURE__ */ import_react.default.createElement("h2", { className: "di-sectionTitle" }, t("devices")), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-count" }, data.devices.length)), data.devices.length === 0 ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-empty" }, t("empty")) : /* @__PURE__ */ import_react.default.createElement("div", { className: "di-list" }, data.devices.map((device) => /* @__PURE__ */ import_react.default.createElement(
          DeviceRow,
          {
            key: device.id,
            device,
            onlineLabel: t("online"),
            offlineLabel: t("offline"),
            lastSeenLabel: t("lastSeen")
          }
        )))), agentsError ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-errorDetail", role: "alert" }, t("agentsFailed")) : null, agents === void 0 ? null : /* @__PURE__ */ import_react.default.createElement("section", { className: "di-section di-agents", "aria-label": t("agents") }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sectionHead" }, /* @__PURE__ */ import_react.default.createElement("h2", { className: "di-sectionTitle" }, t("agents")), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-count" }, agents.agents.filter((agent) => agent.detected).length)), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-agentNote" }, t("agentsLocal"), " \xB7 ", t("agentsNext")), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-agentList" }, agents.agents.map((agent) => /* @__PURE__ */ import_react.default.createElement("div", { className: "di-agent", key: agent.id, "data-detected": agent.detected ? "true" : "false" }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-agentHead" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "di-agentName" }, agent.name), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-agentMeta" }, agent.detected ? `${agent.sessions.length} ${t("sessionsUnit")}` : t("agentMissing"))), agent.note === null ? null : /* @__PURE__ */ import_react.default.createElement("div", { className: "di-agentNote" }, agent.note), agent.sessions.length === 0 ? null : /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sessionList" }, groupSessions(agent.sessions).map(([workspace, sessions]) => /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sessionGroup", key: `${agent.id}:${workspace}` }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sessionGroupTitle" }, workspace === "" ? t("unfiled") : workspace), sessions.map((session) => {
          const seen = formatLastSeen(session.updatedAt);
          return /* @__PURE__ */ import_react.default.createElement("div", { className: "di-session", key: `${agent.id}:${session.id}` }, /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sessionTop" }, /* @__PURE__ */ import_react.default.createElement("span", { className: "di-sessionTitle" }, session.title), /* @__PURE__ */ import_react.default.createElement("span", { className: "di-sessionTime" }, seen ?? "")), session.summary === null ? null : /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sessionSummary" }, session.summary), /* @__PURE__ */ import_react.default.createElement("div", { className: "di-sessionMeta" }, session.messageCount > 0 ? `${session.messageCount} ${t("messagesUnit")}` : t("summaryOnly")));
        })))))))), data === void 0 ? null : /* @__PURE__ */ import_react.default.createElement("details", { className: "di-diag" }, /* @__PURE__ */ import_react.default.createElement("summary", null, t("diag")), data.diagnostics === void 0 ? /* @__PURE__ */ import_react.default.createElement("div", { className: "di-note" }, t("hostOldNote")) : /* @__PURE__ */ import_react.default.createElement("div", { className: "di-diagGrid" }, /* @__PURE__ */ import_react.default.createElement("span", null, t("diagVersion")), /* @__PURE__ */ import_react.default.createElement("code", null, data.diagnostics.version), /* @__PURE__ */ import_react.default.createElement("span", null, t("diagSource")), /* @__PURE__ */ import_react.default.createElement("code", null, data.diagnostics.source === "relay" ? t("diagSourceRelay") : t("diagSourceLocal")), /* @__PURE__ */ import_react.default.createElement("span", null, t("diagStateDir")), /* @__PURE__ */ import_react.default.createElement("code", null, data.diagnostics.stateDir || "-"), /* @__PURE__ */ import_react.default.createElement("span", null, t("diagDataDir")), /* @__PURE__ */ import_react.default.createElement("code", null, data.diagnostics.dataDir || "-"), /* @__PURE__ */ import_react.default.createElement("span", null, t("diagRelayFile")), /* @__PURE__ */ import_react.default.createElement("code", null, data.diagnostics.relayFile || "-", " (", data.diagnostics.relayFileExists ? t("diagExists") : t("diagMissing"), ")"), /* @__PURE__ */ import_react.default.createElement("span", null, t("diagRelayStatus")), /* @__PURE__ */ import_react.default.createElement("code", null, data.relay?.configured ? data.relay.connected ? t("relayConnected") : t("relayDisconnected") : t("relayUnconfigured")), /* @__PURE__ */ import_react.default.createElement("span", null, t("diagLastSync")), /* @__PURE__ */ import_react.default.createElement("code", null, data.relay?.lastSync ?? "-"), data.relay?.error ? /* @__PURE__ */ import_react.default.createElement(import_react.default.Fragment, null, /* @__PURE__ */ import_react.default.createElement("span", null, t("relayError")), /* @__PURE__ */ import_react.default.createElement("code", null, data.relay.error)) : null)), /* @__PURE__ */ import_react.default.createElement("footer", { className: "di-footer" }, data?.relay?.configured ? t("footerRelay") : t("footer")))
      );
    }
    var inject = ["slots", "locale"];
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), "device-interconnect: dictionaries");
      const t = ctx.locale.bind(NS);
      ctx.slots.inject("main", () => ctx.slots.register({
        name: "main",
        key: PANEL_ID,
        locale: NS
      }, DeviceInterconnectPage));
      ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
        name: "sidebar.panellist",
        id: PANEL_ID,
        order: 5,
        locale: NS,
        label: () => t("panel")
      }, InterconnectGlyph));
    }

    return module.exports;
  },
});
