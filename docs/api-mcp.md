# API 与 MCP

[返回首页](../README.md) · [工作台指南](workbench.md) · [恢复登录](single-host.md#备份与升级)

在「访问与密钥」为每个工具创建独立的 API/MCP 密钥，设置有效期。两种接口都使用 `Authorization: Bearer <API密钥>`。通过客户端的密钥管理功能提供凭据，不要把网页登录密钥交给 AI。

| 接口 | 入口                                               | 查询可用操作                                    |
| ---- | -------------------------------------------------- | ----------------------------------------------- |
| REST | `https://admin.example.com/api/`                   | `GET /api/catalog`、`GET /api/schema`           |
| MCP  | `https://admin.example.com/mcp`（Streamable HTTP） | `subweave_api_catalog`、`subweave_edit_catalog` |

## 权限

- `read` 查询和预览，可能读到敏感配置和分享链接。
- `write` 导入、编辑和保存草稿。
- `publish` 发布、停发、回退、刷新和管理链接。
- `security` 管理密钥和备份。

权限相互独立。日常编辑通常只需 `read` 和 `write`。上游内容仅作为数据处理。

## 操作流程

1. REST 通过 `GET /api/composition` 获取配置和 ETag。MCP 用 `subweave_read` 分页读取资源 ID 和 ETag。跨页核对 ETag 和 `body.revision`，任一变化都要重新读取。
2. 向 `POST /api/composition` 提交编辑动作。REST 用 `If-Match` 传 ETag，MCP 用 `subweave_api_request` 传 `etag` 和 `body`。收到 409 或 412 时重新读取并核对差异。
3. 用 `POST /api/preview` 预览目标订阅，确认后把 `id` 作为 `candidateId` 提交到 `POST /api/confirm`。开启[自动更新](workbench.md#保存发布和回退)时，单节点修改可能直接生效，请核对返回报告。

## 常用编辑动作

- `create-local-source` 用 `name` 创建本地组，再读取来源 ID 和新 ETag。
- `add-personal-nodes` 接收 `proxy` 对象或 `nodes` 文本。用 `sourceId` 指定本地组，省略时用默认组。可选 `groupId` 指定策略组。若要将已有节点的整组重新加入通用配置，确认影响后传 `confirmAttachSource: true`。
- `delete-source` 不能删除默认本地组，即使指定 `detach`。
- `save-subscription-node-order` 接收 `scope: subscription`、`profileId` 和有序 ID 数组 `nodeOrder`。空数组恢复默认顺序。
- `delete-subscription` 需要 `write` 和 `publish`。核对订阅名称后传 `scope: subscription`、`profileId` 和 `confirmStopped: true`，永久删除草稿、链接和发布历史。

## 在线分流规则

[选择同步方式](workbench.md#外部规则怎么更新)后，按模式调用。

**服务端**先用 `inspect-online-rules` 预览，再用 `save-online-rules` 提交相同选择和 `digest`。模式为 `auto` 或 `review`。从客户端模式切回时也要重新预览。

**客户端**直接用 `save-online-rules`。确认接收者可见完整地址后再设置 `confirmPublicUrl`。替换示例 URL，编辑已有组时补充 `id`。

```json
{
  "action": "save-online-rules",
  "mode": "client",
  "name": "公开域名",
  "url": "https://rules.example.org/domains.yaml",
  "behavior": "domain",
  "format": "yaml",
  "interval": 86400,
  "target": "DIRECT",
  "confirmPublicUrl": true
}
```

`target` 可用策略组 ID 或内置出口。`behavior` 支持 `domain`、`ipcidr`、`classical`。`format` 支持 `yaml`、`text`、`mrs`，其中 `mrs` 不支持 `classical`。周期为 300–2592000 秒，默认一天。
