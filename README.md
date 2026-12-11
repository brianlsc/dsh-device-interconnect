# 设备互联（DSH 插件）

左侧栏「设备互联」入口：本机设备码、已连接设备列表，通过 relay 同步同账号设备状态。

当前版本：`0.4.1`。完整诊断（版本、状态目录、relay.json 路径、中继错误）直接显示在页面上。

## 从 npm 安装（推荐）

DSH → **插件** → **添加插件**，输入包名：

```text
@brianlsc/dsh-device-interconnect
```

安装后完全退出 DSH 再打开。以后新版本发布到 npm，插件页会直接显示「更新」按钮，由 DSH 自动卸载旧版并安装新版。

## 从 GitHub / ZIP 安装（备用）

如果 npm 不可用，可以输入仓库地址：

```text
https://github.com/brianlsc/dsh-device-interconnect
```

指定版本可以从 Releases 下载 zip；如果安装器支持 pnpm Git spec，也可以用：

```text
github:brianlsc/dsh-device-interconnect#v0.3.2
```

也可以下载仓库 zip，解压到固定目录，在「添加插件」里粘贴包含 `package.json` 的目录绝对路径。本地安装会链接目录，移动或删除后插件会失效。

## 更新

**npm 安装**：插件页出现「更新」按钮时直接点击，DSH 会完成卸载旧版、安装新版。更新后重启 DSH。

**GitHub / ZIP 安装**：不会自动跟随 `main`。发布新 tag 后：

1. 在插件页卸载旧版本；
2. 用新 tag 的仓库地址重新安装；
3. 完全退出 DSH 再打开。

页面右上角的「检查更新」按钮会读取 GitHub 最新 Release，显示「已是最新版本」或「发现新版本」；它主要负责提示，不替代 npm 的一键更新。

如果本地 clone 开发，则 `git pull`、`pnpm install --frozen-lockfile`、`pnpm build` 后重启 DSH。

## 配置 relay

每台设备在**用户状态目录**创建 `relay.json`：

- macOS / Linux：`~/.dsh/device-interconnect/relay.json`
- Windows：`C:\Users\<用户名>\.dsh\device-interconnect\relay.json`


```json
{
  "url": "https://relay.example.com:9443",
  "bootstrapToken": "从 relay 服务器的 /opt/dsh-device-relay/bootstrap-token 读取"
}
```

然后完全退出 DSH 再打开。插件会：

- 用状态目录的 `device.json` 生成的独立 deviceId 注册；
- 把设备 token 写入状态目录的 `relay-token.json`；
- 把 Ed25519 身份写入状态目录的 `relay-identity.json`；
- 连接 `wss://relay.example.com:9443/peer`，同步设备在线状态。

页面标题旁显示版本、中继状态；底部「诊断信息」显示状态目录、`relay.json` 路径与是否存在、错误原文。

## Agent 会话（0.4.1）

页面新增「Agent 会话」区块，只读本机数据：

- **DeepSeek Harness**：读取 `~/.dsh/sessions/.../session.v4.jsonl.zstd`，显示标题、工作区、摘要、消息数和更新时间；
- **Kimi**：读取本地 `conversation-titles.json` 的标题和更新时间；正文不读取；
- **WorkBuddy**：读取 `~/.workbuddy/workbuddy.db` 的会话索引，并按 session id 读取 `projects/*.jsonl` 的近期摘要；正文不展示。

所有摘要只在本机页面显示，不上传 relay。跨设备会话索引、全文读取和任务编排在下一阶段。

## 本地示例数据

`data/devices.json` 默认是空列表。未配置中继时，页面显示本地模式提示；想验证本地列表，可以把 `data/devices.example.json` 的内容复制到 `data/devices.json`。

状态目录从 0.3.1 起使用，旧版插件 `data` 目录里的 `device.json`、`relay.json`、`relay-token.json`、`relay-identity.json` 会在首次启动时自动迁移。迁移后卸载重装插件不会丢 deviceId，也不会多出离线设备。

## 不要提交或复制到另一台设备

- `~/.dsh/device-interconnect/device.json`（每台设备必须有独立 deviceId）
- `~/.dsh/device-interconnect/relay.json`（含 bootstrap token）
- `~/.dsh/device-interconnect/relay-token.json`
- `~/.dsh/device-interconnect/relay-identity.json`

插件包里的 `data/` 只放 fixtures 和 `relay.example.json`，不放真实身份或密钥。

## 开发

```bash
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
```

`lib/` 是构建产物，仓库里会提交，便于直接从 Git 安装。

## 已知限制

- relay 目前只做设备注册、目录和 presence；文件/会话能力还没接。
- 没有 E2E 握手；`/peer` 是 token 认证 + TLS。
- 页面只读，不写入设备数据。
- Agent 会话只在本机展示；Kimi 目前只有标题，WorkBuddy 已有索引和摘要，但正文未展示。
- 目标 DSH `0.2.2-rc.5`（同版本最稳）。
