#!/usr/bin/env bash
# 隔离测试安装脚本的源码模式，不真正运行 Docker、不下载私有配置。
set -euo pipefail
script_directory="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
test_directory="$(mktemp -d /tmp/subweave-install-test.XXXXXXXX)"
cleanup() {
  case "$test_directory" in
    /tmp/subweave-install-test.*) rm -rf -- "$test_directory" ;;
    *) echo '拒绝清理意外的测试路径' >&2; exit 1 ;;
  esac
}
trap cleanup EXIT
export INSTALL_TEST_LOG="$test_directory/docker.log"
docker() { printf '%s\n' "$*" >> "$INSTALL_TEST_LOG"; }
export -f docker
mkdir -p "$test_directory/source/deploy"
cd "$test_directory/source"
touch Dockerfile compose.yaml compose.https.yaml deploy/Caddyfile deploy/Caddyfile.split
bash "$script_directory/install.sh" sub.example.com --from-source
expected_env=$'SUBWEAVE_DOMAIN=sub.example.com\nSUBWEAVE_ALLOWED_ORIGINS=https://sub.example.com\nSUBWEAVE_SUBSCRIPTION_ORIGIN=https://sub.example.com'
[[ "$(< .env)" == "$expected_env" ]]
[[ "$(< "$INSTALL_TEST_LOG")" == *'compose -f compose.yaml -f compose.https.yaml up --build -d'* ]]
[[ "$(< "$INSTALL_TEST_LOG")" != *'compose.ghcr.yaml'* ]]
if bash "$script_directory/install.sh" sub.example.com --from-source >/dev/null 2>&1; then
  echo '安装脚本错误地覆盖了已有实例' >&2
  exit 1
fi
[[ "$(< .env)" == "$expected_env" ]]
if bash "$script_directory/install.sh" 'sub.example.com;touch injected' --from-source >/dev/null 2>&1; then
  echo '安装脚本接受了无效域名' >&2
  exit 1
fi
[[ ! -e injected ]]
if bash "$script_directory/install.sh" share.example.net --admin-domain 'admin.example.com;touch injected' --from-source >/dev/null 2>&1; then
  echo '安装脚本接受了非法管理域名' >&2; exit 1
fi
if bash "$script_directory/install.sh" share.example.net --admin-domain SHARE.EXAMPLE.NET --from-source >/dev/null 2>&1; then
  echo '安装脚本接受了相同的两个域名' >&2; exit 1
fi
mkdir -p "$test_directory/source-split/deploy"
cd "$test_directory/source-split"
touch Dockerfile compose.yaml compose.https.yaml deploy/Caddyfile deploy/Caddyfile.split
bash "$script_directory/install.sh" share.example.net --admin-domain clash.example.com --from-source
expected_split=$'SUBWEAVE_DOMAIN=share.example.net\nSUBWEAVE_ALLOWED_ORIGINS=https://clash.example.com\nSUBWEAVE_SUBSCRIPTION_ORIGIN=https://share.example.net\nSUBWEAVE_ADMIN_DOMAIN=clash.example.com\nSUBWEAVE_CADDYFILE=./deploy/Caddyfile.split'
[[ "$(< .env)" == "$expected_split" ]]
curl() {
  while [[ $# -gt 0 ]]; do
    if [[ "$1" == '--output' ]]; then
      touch "$2"
      return
    fi
    shift
  done
  return 1
}
export -f curl
mkdir -p "$test_directory/registry"
cd "$test_directory/registry"
bash "$script_directory/install.sh" sub.example.com
[[ "$(< .env)" == "$expected_env"$'\nSUBWEAVE_IMAGE=ghcr.io/azure160/subweave:latest' ]]
[[ "$(< "$INSTALL_TEST_LOG")" == *'compose -f compose.ghcr.yaml -f compose.https.yaml up -d'* ]]
mkdir -p "$test_directory/registry-split"
cd "$test_directory/registry-split"
bash "$script_directory/install.sh" share.example.net --admin-domain clash.example.com
[[ "$(< .env)" == "$expected_split"$'\nSUBWEAVE_IMAGE=ghcr.io/azure160/subweave:latest' ]]
[[ -f deploy/Caddyfile.split ]]
printf '通过：两种部署的单/双域名、公开链接 Origin、拒绝覆盖、拒绝非法或重复域名\n'
