# SubWeave

自托管的 Clash / Mihomo 订阅管理工具。把自有节点和外部订阅放进同一个节点库，按设备分发不同的节点、策略组和规则。每份订阅都有独立的链接和发布历史。

[工作台指南](docs/workbench.md) · [公网部署与升级](docs/single-host.md) · [API 与 MCP](docs/api-mcp.md) · [发行版](https://github.com/Azure160/SubWeave/releases)

![按来源分组的节点库，示例使用虚构数据](docs/images/sources.png)

> 本项目不提供节点。项目采用 wish coding 开发，不保证安全性或稳定性。请自行审查代码、备份数据并承担使用风险。

## 快速开始

在装有 Docker 和 Compose 的 Linux 主机上，进入空目录运行以下命令。[官方镜像](https://github.com/Azure160/SubWeave/pkgs/container/subweave)支持 AMD64 和 ARM64。

```bash
curl -fsSL https://raw.githubusercontent.com/Azure160/SubWeave/main/compose.ghcr.yaml -o compose.ghcr.yaml
docker compose -f compose.ghcr.yaml up -d --wait
docker compose -f compose.ghcr.yaml exec subweave node control/dist/all-main.js credentials
```

用最后一条命令输出的密钥登录[本机管理页](http://127.0.0.1:8787/admin/)。默认仅监听本机。远程访问请先[配置 HTTPS](docs/single-host.md#公网部署)。

## 创建第一份订阅

1. 在「节点库」添加节点或导入订阅。已有完整 Clash YAML 时可导入为通用配置。只补充线路时选追加节点，保留原有规则。
2. 在「策略组」选择成员，在「分流规则」指定出口。
3. 在「全部订阅」新建订阅，核对「节点范围」。需要策略和规则就选 Mihomo YAML，只分享节点可选 URI 列表。
4. 点「检查并预览」，确认没有误选私有线路，再点「确认更新并创建链接」。在「订阅链接」复制地址到客户端。

**拿到链接的人就能下载订阅。** 泄露后请立即撤销链接，必要时轮换节点凭据。

[备份与升级](docs/single-host.md#备份与升级) · [MIT 许可证](LICENSE)
