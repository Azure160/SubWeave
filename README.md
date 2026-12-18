# SubWeave

**自托管的 Clash / Mihomo 订阅管理工具。** 把自有节点和外部订阅放在一起维护，按设备或使用场景分配节点、策略组和分流规则。每份订阅都有自己的发布历史和固定链接。

例如，你可以让「个人设备」跟随全部来源，让「家庭共享」只使用几条固定线路。外部来源新增节点时，家庭订阅仍只包含你选过的节点。两份订阅可以共用分流规则，也可以单独调整。

[快速开始](#快速开始) · [创建第一份订阅](#创建第一份订阅) · [工作台指南](docs/workbench.md) · [部署与恢复](docs/single-host.md) · [API 与 MCP](docs/api-mcp.md) · [版本发布](https://github.com/Azure160/SubWeave/releases)

![SubWeave 节点库，按来源展示节点和分组操作](docs/images/sources.png)

_工作台示例使用虚构数据。_

> **使用前请注意**
>
> 本项目不提供节点。这是一个纯 wish coding 项目，不保证安全性或稳定性。请自行审查代码并备份数据，使用风险及后果由使用者自行承担。

## 主要功能

| 想做什么           | 在哪里操作                                                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 合并多个订阅       | 在「节点库」导入文件或订阅地址，调整来源优先级，选择按 IP、IP 与端口去重或保留全部，查看上游用量与到期时间                                                                   |
| 整理节点           | [按来源分组](docs/workbench.md#按来源管理节点)，手动新增、粘贴或复制到指定本地组，支持搜索、改名、批量启停和打标签。只想改某份订阅里的显示名和顺序，用该订阅的「名称与排序」 |
| 给不同设备分配线路 | 在「节点范围」固定选择节点或跟随来源，在「策略组」组合节点和其他策略组，按订阅覆盖客户端设置                                                                                 |
| 维护长规则列表     | 在「分流规则」搜索、排序、拆组，直接粘贴 YAML 或打开文件。逐行查看提示，再检查跨组顺序和策略组引用                                                                           |
| 接入外部规则       | 由服务端定时更新或手动确认快照，也可交给 Mihomo 通过 `rule-providers` 自行更新。[如何选择同步方式](docs/workbench.md#外部规则怎么更新)                                       |
| 控制分发           | 在订阅详情对比草稿与线上版本，确认发布、复制或撤销链接、停发、回退。可分别开启本地节点和外部内容的自动更新                                                                   |
| 维护实例           | 在「访问与密钥」管理授权，在「任务与备份」检查刷新任务、创建加密备份。自动化可使用 REST API 或 MCP                                                                           |

## 快速开始

在安装了 Docker 和 Docker Compose 的可信主机上，进入一个空目录。以下命令使用[公开镜像](https://github.com/Azure160/SubWeave/pkgs/container/subweave)，支持 Linux AMD64 和 ARM64。

```bash
curl -fsSL https://raw.githubusercontent.com/Azure160/SubWeave/main/compose.ghcr.yaml -o compose.ghcr.yaml
docker compose -f compose.ghcr.yaml up -d --wait
docker compose -f compose.ghcr.yaml exec subweave node control/dist/all-main.js credentials
```

打开[本机管理页](http://127.0.0.1:8787/admin/)，用最后一条命令显示的初始登录密钥登录。首次启动会创建配置和数据卷，无需外部数据库。

默认只监听主机的回环地址。部署在远程服务器上时，请先按[公网部署指南](docs/single-host.md#公网部署)配置 HTTPS 和访问限制。可将管理页与订阅下载放在不同域名下。

### 从源码运行

如需试用当前分支，在检出的源码根目录执行以下命令。已有实例请使用独立的 Compose 项目名、端口和数据卷进行测试。

```bash
docker compose up --build -d --wait
docker compose exec subweave node control/dist/all-main.js credentials
```

## 创建第一份订阅

1. **准备节点和规则。** 已有完整配置时，导入 Clash YAML 作为通用配置。只想增加线路时，选追加节点，保留已有规则。也可以在节点库手动添加节点，再配置策略组和分流。
2. **确定分享范围。** 在「全部订阅」新建或打开一份订阅。进入「节点范围」选择节点，在「名称与排序」调整显示名和顺序。分享给他人前，先核对是否包含私有线路。
3. **选择输出格式。** 需要策略组、分流和客户端设置时选 Mihomo YAML。只需要节点时选 URI 列表。
4. **检查并发布。** 返回详情，点「检查并预览」，核对实际输出和差异。确认发布后，在「订阅链接」复制对应格式的链接，添加到客户端。

默认保存的是草稿。发布后，客户端下次拉取才会收到更新。**订阅链接就是访问凭据**，请勿公开真实配置、密钥、链接或备份。链接泄露后应立即撤销，再生成新链接。

## 导入与兼容性

可导入 YAML、分享链接、Base64 文本和远程订阅。支持 VLESS、VMess、Shadowsocks、SSR、Trojan、Hysteria、Hysteria 2（Hy2）、TUIC、WireGuard、HTTP(S) 和 SOCKS5 等协议。

不同客户端和输出格式支持的字段有差异。例如，VLESS REALITY 的 `spx` 可保留在分享链接中，Mihomo 不支持该选项。迁移前请分别预览需要的输出格式。

## 升级

先创建加密备份并单独保管恢复密钥。使用上面的单文件镜像部署时，在原目录执行以下命令。

```bash
docker compose -f compose.ghcr.yaml pull subweave
docker compose -f compose.ghcr.yaml up -d --wait
```

默认镜像 `latest` 跟随[最新正式版](https://github.com/Azure160/SubWeave/releases/latest)，`edge` 跟随主分支开发版。要固定版本，可在 `.env` 设置 `SUBWEAVE_IMAGE=ghcr.io/azure160/subweave:v1.2.0`，将示例标签换成目标版本。已有 HTTPS 部署请沿用原来的 Compose 文件组合，参见[备份与升级](docs/single-host.md#备份与升级)。

## 许可证

[MIT](LICENSE)
