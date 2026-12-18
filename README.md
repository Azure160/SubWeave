# Clash 订阅管理（SubWeave）

> **免责声明：这是一个纯 wish coding 项目，不保证安全性或稳定性。请自行审查代码并备份数据，使用风险及后果由使用者自行承担。**

自托管的 Clash 订阅管理站。将本地节点、外部订阅和分流规则组合成多份独立订阅，通过固定链接分发给客户端。项目本身不提供节点。

[快速开始](#快速开始) · [单机部署与备份](docs/single-host.md) · [API 与 MCP](docs/api-mcp.md)

## 功能

| 模块     | 支持的操作                                                                         |
| -------- | ---------------------------------------------------------------------------------- |
| 导入     | 从 YAML、分享链接、Base64 或远程订阅导入。可只追加节点，保留原有路由和客户端设置   |
| 节点     | 手动增删改查、批量启停、标签、来源前缀和自定义名称                                 |
| 来源     | 调整优先级；不去重、按 IP 或按 IP＋端口去重。优先保留靠前的节点，重复项可查看      |
| 策略组   | 组合节点和其他策略组，给来源设置默认策略，为单个节点指定例外                       |
| 分流     | 组合模板规则、自定义规则和在线域名/IP 名单，按组排序，支持订阅单独设置路由         |
| 订阅     | 新建或复制，固定节点或跟随来源；单独改名、排序、调整策略组和客户端设置             |
| 发布     | 预览差异、确认发布、复制或撤销链接、停发、回退版本、永久删除订阅                   |
| 自动更新 | 可分别开启本地节点修改自动发布、外部节点和规则定时刷新                             |
| 用量     | 分来源显示上游上报的用量和到期时间，可设置阈值预警或停止受影响的订阅分发           |
| 管理     | 网页、REST API 和 MCP；登录密钥与短期会话、独立授权的 API 密钥、运行任务和加密备份 |

**输入协议：** VLESS、VMess、Shadowsocks、SSR、Trojan、Hysteria、Hysteria 2（Hy2）、TUIC、WireGuard、HTTP(S)、SOCKS5。各协议可用参数以预览为准。

**输出格式：** Mihomo YAML（完整配置）或 URI 列表（仅节点）。例如 VLESS REALITY 的 `spx` 可保留在分享链接中，Mihomo 不支持该选项。

## 快速开始

在可信主机上安装 Docker 和 Docker Compose，任选一种方式启动。

### 使用预构建镜像（推荐）

在空目录下载 Compose 文件即可，无需克隆源码或登录 GitHub。公开镜像 [ghcr.io/azure160/subweave:latest](https://github.com/Azure160/SubWeave/pkgs/container/subweave) 支持 Linux AMD64 和 ARM64。

```bash
curl -fsSL https://raw.githubusercontent.com/Azure160/SubWeave/main/compose.ghcr.yaml -o compose.ghcr.yaml
docker compose -f compose.ghcr.yaml up -d --wait
docker compose -f compose.ghcr.yaml exec subweave node control/dist/all-main.js credentials
```

按上述方式安装后，在同一目录更新：

```bash
docker compose -f compose.ghcr.yaml pull
docker compose -f compose.ghcr.yaml up -d --wait
```

默认使用 `latest`（最新正式版）。想固定版本可在 `.env` 中设置 `SUBWEAVE_IMAGE=ghcr.io/azure160/subweave:v1.0.0`。如果之前使用 `edge`（主分支开发版），请先把原来的 `SUBWEAVE_IMAGE` 改为 `ghcr.io/azure160/subweave:latest`，再执行更新命令。已有 HTTPS 部署请保留原 Compose 文件组合，见[升级步骤](docs/single-host.md#备份与升级)。

### 从源码构建

在源码根目录执行：

```bash
docker compose up --build -d
docker compose exec subweave node control/dist/all-main.js credentials
```

### 登录

打开[本机管理页](http://127.0.0.1:8787/admin/)，使用 `credentials` 命令显示的初始登录密钥登录。首次启动会自动创建配置和数据卷，无需外部数据库。公网部署、HTTPS 和管理与分享域名分离见[单机部署指南](docs/single-host.md)。

## 创建第一份订阅

1. 导入已有 Clash YAML 作为通用配置，或手动添加节点并设置策略组和分流规则。
2. 在「全部订阅」新建订阅，或从左栏直接打开已有订阅。在「节点范围」选择固定节点或跟随来源，在「名称与排序」调整订阅内别名和顺序，再设置「输出格式」。
3. 返回订阅详情，点击「检查并预览」，确认发布后将对应格式的链接添加到客户端。需要另一份订阅时，在「订阅管理」复制后调整节点范围即可。

## 更新与删除

默认只保存草稿，确认发布后原链接才会更新。客户端重新拉取后生效。两个自动更新选项首次开启时都要保存并确认发布：

- **本地节点**：有发布权限时，单独修改已选节点的连接、名称或标签会自动更新，不发布其他草稿。新增、删除、启停和批量操作仍需确认。
- **外部内容**：按已确认的范围定时刷新外部节点和规则。节点排序不改变去重优先级，但可能影响策略组的故障转移顺序。

临时暂停下载用「停发」。**删除订阅不可回退**：删除该订阅的草稿、链接和全部发布版本，不影响其他订阅、通用节点、已有备份或客户端已下载的副本。

请勿公开真实配置、密钥、订阅链接和备份。订阅链接本身就是访问凭据，泄露后请立即撤销并重新生成。

## 许可证

[MIT](LICENSE)
