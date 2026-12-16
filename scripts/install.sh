#!/usr/bin/env bash
# 公开下载模式在空目录运行；私有仓库可在已授权克隆的源码目录使用 --from-source。
set -euo pipefail
umask 077

domain="${1:-}"
ref="${SUBWEAVE_REF:-main}"
mode=''
admin_domain=''
if [[ $# -gt 0 ]]; then shift; fi
while [[ $# -gt 0 ]]; do
  case "$1" in
    --from-source)
      [[ -z "$mode" ]] || { echo '重复的 --from-source' >&2; exit 1; }
      mode=--from-source
      shift
      ;;
    --admin-domain)
      [[ $# -ge 2 && -z "$admin_domain" && -n "$2" ]] || { echo '--admin-domain 需要一个独立管理域名' >&2; exit 1; }
      admin_domain="$2"
      shift 2
      ;;
    *) echo '用法：bash scripts/install.sh share.example.net [--from-source] [--admin-domain clash.example.com]' >&2; exit 1 ;;
  esac
done
if [[ ! "$domain" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ ]]; then
  echo '用法：bash install.sh sub.example.com（域名 A 记录应先指向本机）' >&2
  exit 1
fi
domain="${domain,,}"
if [[ -n "$admin_domain" ]]; then
  if [[ ! "$admin_domain" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ ]]; then
    echo '管理域名无效' >&2; exit 1
  fi
  admin_domain="${admin_domain,,}"
  [[ "$admin_domain" != "$domain" ]] || { echo '管理和分享域名必须不同' >&2; exit 1; }
fi
if [[ ! "$ref" =~ ^[a-zA-Z0-9._-]+$ ]]; then
  echo 'SUBWEAVE_REF 只能是简单标签、分支名或提交摘要。' >&2
  exit 1
fi
docker compose version >/dev/null || { echo '请先安装 Docker Engine 和 Compose 插件。' >&2; exit 1; }
if [[ -e .env || -L .env ]]; then
  echo '拒绝覆盖已有 .env；已有实例请按文档更新，不重复初始化。' >&2
  exit 1
fi
if [[ "$mode" == '--from-source' ]]; then
  for file in Dockerfile compose.yaml compose.https.yaml deploy/Caddyfile deploy/Caddyfile.split; do
    if [[ ! -f "$file" ]]; then
      echo "源码部署缺少 $file；请先用已有授权克隆仓库并切换到该目录。" >&2
      exit 1
    fi
  done
  compose_file=compose.yaml
else
  command -v curl >/dev/null || { echo '需要 curl' >&2; exit 1; }
  for file in compose.ghcr.yaml compose.https.yaml deploy/Caddyfile deploy/Caddyfile.split; do
    if [[ -e "$file" || -L "$file" ]]; then
      echo "拒绝覆盖已有文件：$file；下载模式请在新的空目录运行。" >&2
      exit 1
    fi
  done
  mkdir -p deploy
  base="https://raw.githubusercontent.com/Azure160/SubWeave/$ref"
  for file in compose.ghcr.yaml compose.https.yaml deploy/Caddyfile deploy/Caddyfile.split; do
    curl --fail --silent --show-error --proto '=https' --tlsv1.2 "$base/$file" --output "$file"
  done
  compose_file=compose.ghcr.yaml
fi
# noclobber 防止并发安装覆盖 .env；不生成或传输订阅秘密。
management_domain="${admin_domain:-$domain}"
(
  set -o noclobber
  {
    printf 'SUBWEAVE_DOMAIN=%s\nSUBWEAVE_ALLOWED_ORIGINS=https://%s\nSUBWEAVE_SUBSCRIPTION_ORIGIN=https://%s\n' "$domain" "$management_domain" "$domain"
    if [[ -n "$admin_domain" ]]; then
      printf 'SUBWEAVE_ADMIN_DOMAIN=%s\nSUBWEAVE_CADDYFILE=./deploy/Caddyfile.split\n' "$admin_domain"
    fi
    if [[ "$mode" != '--from-source' ]]; then
      printf 'SUBWEAVE_IMAGE=ghcr.io/azure160/subweave:edge\n'
    fi
  } > .env
)
docker compose -f "$compose_file" -f compose.https.yaml config --quiet
if [[ "$mode" == '--from-source' ]]; then
  docker compose -f "$compose_file" -f compose.https.yaml up --build -d
else
  docker compose -f "$compose_file" -f compose.https.yaml up -d
fi
printf '\n服务已启动，证书签发可能需要等待。管理地址：https://%s/admin/\n' "$management_domain"
printf '订阅分享入口：https://%s\n' "$domain"
printf '读取管理令牌：docker compose -f %s exec subweave node control/dist/all-main.js credentials\n' "$compose_file"
printf '保存恢复密钥：docker compose -f %s exec subweave node control/dist/all-main.js backup-key\n' "$compose_file"
if [[ "$mode" == '--from-source' ]]; then
  echo '源码模式不需要 GHCR 权限。请记录当前 Git 提交，更新前先备份并检查变更。'
else
  echo '生产环境请固定已验证的版本或镜像 digest。私有镜像需要提前登录 GHCR。'
fi
