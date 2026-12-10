# 设备互联

左侧栏的「设备互联」入口，点击后打开本机设备页。

## 本机

- 本机卡片：设备名、平台、8 位设备码。设备码由持久化的 deviceId 派生，刷新页面不变。

## 两种数据模式

### 1. 本地 fixtures（未配置中继）

在插件目录的 `data/devices.json` 中写设备列表，点「刷新」重新读取。文件不存在时显示空状态。

### 2. 中继（已配置 `data/relay.json`）

创建 `data/relay.json`：

```json
{
  "url": "https://relay.example.com:9443",
  "bootstrapToken": "从 relay 的 bootstrap-token 文件读取"
}
```

然后重启 Harness 或重新加载插件。Host 会：

1. 用 `device.json` 的 deviceId 和中继注册，拿到设备 token；
2. 把设备 token 写到 `data/relay-token.json`，把 Ed25519 身份写到 `data/relay-identity.json`；
3. 保持 `wss://…/peer` 连接，接收 presence；
4. 从 `/api/v1/devices` 读取同账号设备，刷新页面时显示。

页面标题旁会显示「中继已连接 / 中继未连接」。配置中继后，`data/devices.json` 不再参与显示。

`data/relay.json`、`data/relay-token.json`、`data/relay-identity.json` 含敏感信息，不要提交或打包。

## 已知限制

- 中继当前只做设备注册、目录和 presence；文件/会话能力还没接。
- 没有 E2E 握手；`/peer` 目前是 token 认证 + TLS。
- 页面只读，不写入设备数据。
- 设备码仅用于展示，不是配对凭证。
