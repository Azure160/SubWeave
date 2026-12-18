# 部署与恢复

[本机快速开始](../README.md#快速开始) · [备份与升级](#备份与升级) · [恢复到新目录](#恢复到新目录)

## 公网部署

在可信的 Linux 主机上安装 Docker Engine、Compose 插件、Bash 和 curl。将域名指向主机，开放 TCP 80、443，应用端口保留回环绑定。

**新实例**在空目录运行以下命令。把示例域名换成自己的域名，Caddy 会自动申请证书。

```bash
curl -fsSL https://raw.githubusercontent.com/Azure160/SubWeave/main/scripts/install.sh -o install.sh
bash install.sh share.example.com --admin-domain admin.example.com
docker compose -f compose.ghcr.yaml exec subweave node control/dist/all-main.js credentials
```

登录 `https://admin.example.com/admin/`。分享域名只提供 `/s/*` 和健康检查。单域名部署省略 `--admin-domain admin.example.com`，在分享域名下访问 `/admin/`。

**已有 HTTPS 实例**切换双域名时，保留原分享域名和其他配置，只调整 `.env` 中以下值，再按原 Compose 参数重建。不要重跑安装脚本。

```dotenv
SUBWEAVE_DOMAIN=share.example.com
SUBWEAVE_ADMIN_DOMAIN=admin.example.com
SUBWEAVE_ALLOWED_ORIGINS=https://admin.example.com
SUBWEAVE_SUBSCRIPTION_ORIGIN=https://share.example.com
SUBWEAVE_CADDYFILE=./deploy/Caddyfile.split
```

限制管理入口的访问来源。反代不要缓存管理响应、记录完整分享路径或 Authorization，也不要改写 ETag。默认每小时刷新、每天备份。可在 `.env` 中用 `SUBWEAVE_REFRESH_INTERVAL_SECONDS` 和 `SUBWEAVE_BACKUP_INTERVAL_SECONDS` 调整，设为 0 可关闭对应任务。

## 备份与升级

在「任务与备份」下载完整加密备份，单独保管恢复密钥。另存 `.env`、当前镜像摘要和部署参数。

```bash
docker compose -f compose.ghcr.yaml exec subweave node control/dist/all-main.js backup-key
```

以上命令读取备份密钥。丢失网页登录密钥时，将末尾的 `backup-key` 换成 `recover-login` 创建恢复登录密钥。

**镜像部署**默认使用 `latest`。要固定版本，从 [GitHub Releases](https://github.com/Azure160/SubWeave/releases) 复制完整的 `ghcr.io/azure160/subweave@sha256:…` 作为 `.env` 中的 `SUBWEAVE_IMAGE`。回退时恢复旧摘要。

在原目录执行。下例用于 HTTPS 部署，本机单文件部署去掉两行中的 `-f compose.https.yaml`。保留原来的项目名、覆盖文件和卷。**不要执行 `docker compose down -v`，它会删除数据卷。**

```bash
docker compose -f compose.ghcr.yaml -f compose.https.yaml pull subweave
docker compose -f compose.ghcr.yaml -f compose.https.yaml up -d --wait
```

**源码部署**使用 `compose.yaml`。新建 HTTPS 实例在源码根目录运行 `bash scripts/install.sh share.example.com --admin-domain admin.example.com --from-source`。升级时切换到目标源码版本，沿用原参数重建。

```bash
docker compose -f compose.yaml -f compose.https.yaml up --build -d --wait
```

## 恢复到新目录

在隔离环境中使用备份对应版本的源码、Node.js 24 和 pnpm 11。准备备份文件 `archive.swbk` 和密钥文件 `backup.key`，确保两个恢复目录尚不存在。

```bash
pnpm install --frozen-lockfile
pnpm build
node apps/cli/dist/main.js backup restore archive.swbk --config-dir ./recovered-config --data-dir ./recovered-data --key-file ./backup.key
node apps/control/dist/all-main.js --config-dir ./recovered-config --data-dir ./recovered-data --host 127.0.0.1 --port 8787
```

Docker 部署可把两个目录分别挂载到 `/config` 和 `/data`，允许容器用户 10001 读写。旧备份可能恢复已撤销的密钥，切换流量前请核对授权、登录和原分享链接。数据不兼容时不要用旧程序直接覆盖。

## 维护者发版

推送 `vX.Y.Z` 标签前，将本次变更写入 `docs/releases/vX.Y.Z.md`。Actions 发布后核对镜像摘要，把 GitHub Release 标题改为「版本号 · 主要变化」，例如「v1.3.1 · 精简使用与部署文档」。历史说明以 [Releases](https://github.com/Azure160/SubWeave/releases) 为准。
