# 部署与恢复

## 公网部署

准备一台可信 Linux 主机，安装 Docker Engine、Compose 插件和 Bash。将域名指向主机，开放 TCP 80、443。保持应用端口绑定在回环地址。以下命令在源码根目录执行，安装脚本只用于新实例。

推荐分开管理和分享域名：

```bash
bash scripts/install.sh share.example.com --admin-domain admin.example.com --from-source
docker compose exec subweave node control/dist/all-main.js credentials
```

访问 `https://admin.example.com/admin/`。分享域名仅提供 `/s/*` 和健康检查。只用一个域名时省略 `--admin-domain admin.example.com`。Caddy 自动申请证书。源码构建不需要 GHCR 权限。

已有实例改为双域名时，保留原 `.env` 的其他配置，只调整以下值，然后按原 Compose 参数重建。尽量保留原分享域名，否则客户端需要换域名。

```dotenv
SUBWEAVE_DOMAIN=share.example.com
SUBWEAVE_ADMIN_DOMAIN=admin.example.com
SUBWEAVE_ALLOWED_ORIGINS=https://admin.example.com
SUBWEAVE_SUBSCRIPTION_ORIGIN=https://share.example.com
SUBWEAVE_CADDYFILE=./deploy/Caddyfile.split
```

管理入口建议再限制访问来源。反代不要缓存管理响应、记录完整订阅路径或 Authorization，也不要改写 ETag。

### 定时任务

在「任务与备份 → 设置周期」分别调整订阅刷新和备份。首次使用跟随部署，默认每小时刷新、每天备份。部署时可通过 `SUBWEAVE_REFRESH_INTERVAL_SECONDS`、`SUBWEAVE_BACKUP_INTERVAL_SECONDS` 指定 60–604800 秒或 0（仅手动）。若已有外部调度，可选「仅手动」避免重复执行。

面板设置保存在数据卷的 SQLite 中，优先于环境变量，重启和完整备份恢复后仍有效。选择「跟随部署」可恢复使用环境变量。恢复副本时注意避免两台实例同时执行任务。

改周期不会立即执行。正常调度在启动或任务结束后计时，带有最多 10% 的随机延迟，失败时会退避重试。手动执行也会重排下次时间。页面的执行记录只覆盖本次进程运行期间。刷新只使用已确认开启自动更新的发布快照，可能更新线上内容，不会发布未确认的草稿。

## 备份与升级

在「系统管理」的「任务与备份」中创建并下载完整加密备份。单独保管恢复密钥，并另存 `.env`、部署参数和当前版本：

```bash
docker compose exec subweave node control/dist/all-main.js backup-key
```

切换到目标源码版本，沿用原 Compose 项目名、文件组合和数据卷。源码双域名部署示例：

```bash
docker compose -f compose.yaml -f compose.https.yaml up --build -d
```

使用预构建镜像时，默认拉取 `ghcr.io/azure160/subweave:latest`。以下为已有 HTTPS 部署示例；如果原来指定了 `-p` 项目名或其他覆盖文件，请继续使用相同参数。不要运行 `docker compose down -v`，它会删除数据卷。

```bash
docker compose -f compose.ghcr.yaml -f compose.https.yaml pull subweave
docker compose -f compose.ghcr.yaml -f compose.https.yaml up -d --wait
```

需要固定版本时，在 `.env` 中设置 `SUBWEAVE_IMAGE=ghcr.io/azure160/subweave@sha256:实际摘要`，摘要取自成功发布的 Actions 任务摘要。升级时先修改该值，回滚时恢复旧摘要。

维护者可在 [Actions → CI](https://github.com/Azure160/SubWeave/actions/workflows/ci.yml) 选择 **Run workflow → main** 重新构建开发镜像。普通分支和 PR 只检查，主分支仅修改文档时跳过镜像发布。

发布正式版时，在已验收的提交上推送形如 `v1.2.3` 的版本标签，也支持大写 `V`。工作流会构建版本镜像、更新 `latest` 并按摘要验证。验证通过后自动创建 [GitHub Release](https://github.com/Azure160/SubWeave/releases)，附上镜像摘要和变更记录。若要补充版本说明，请在打标签前提交 `docs/releases/<标签>.md`，文件名大小写与标签一致。

## 恢复到新目录

用备份对应版本的源码和 Node.js 24、pnpm 11，在隔离环境执行。下列目标目录必须不存在：

```bash
pnpm install --frozen-lockfile
pnpm build
node apps/cli/dist/main.js backup restore archive.swbk --config-dir ./recovered-config --data-dir ./recovered-data --key-file ./backup.key
node apps/control/dist/all-main.js --config-dir ./recovered-config --data-dir ./recovered-data --host 127.0.0.1 --port 8787
```

Docker 部署可将恢复的两个目录分别挂载至 `/config` 和 `/data`，确保容器用户 10001 有读写权限。核对登录、授权状态和原分享链接，再切换流量。恢复旧备份可能恢复已撤销的密钥；不兼容时不要直接用旧程序覆盖新数据。
