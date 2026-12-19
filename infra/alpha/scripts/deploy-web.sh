#!/usr/bin/env bash
# Deploy the BabaCom web app from a GitHub Actions run, or roll back to the previous one.
#
#   deploy-web.sh <github-run-id> [--yes]
#   deploy-web.sh --rollback [--yes] [--force-unknown]
#
# Runs on the PC (needs gh, node, tar, sha256sum, ssh, curl) and talks to the server through
# the `tencent-server` ssh alias (needs sudo, tar, rsync there). Without --yes it only prints the plan
# and makes read-only checks: server memory, and over ssh (read-only) the live sha and, for a
# rollback, web.previous/BUILD-INFO.json. Rollback restores data/web.previous.
# --force-unknown: roll back to a web.previous that has no BUILD-INFO.json (a hand deploy);
# the check then only requires that the live sha is no longer the one being rolled back.
set -euo pipefail

self="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"
SSH_HOST="${SSH_HOST:-tencent-server}"
REPO="${REPO:-wenhuorongbing-netizen/babacom-element-web}"   # the Element fork builds the web app
ARTIFACT="babacom-webapp"
DATA_DIR="${ALPHA_DATA_DIR:-/opt/babacom-alpha/data}"
URL="${WEB_URL:-https://app.beidi.games}"
MIN_MEM_MB=300

usage() { echo "usage: $0 <github-run-id> [--yes] | $0 --rollback [--yes] [--force-unknown]" >&2; exit 2; }

run_id="" rollback=0 yes=0 force_unknown=0
for a in "$@"; do
  case "$a" in
    --rollback) rollback=1 ;;
    --yes) yes=1 ;;
    --force-unknown) force_unknown=1 ;;
    -*) usage ;;
    *) [ -z "$run_id" ] && run_id="$a" || usage ;;
  esac
done
if [ "$rollback" = 0 ]; then
  [[ "$run_id" =~ ^[0-9]+$ ]] || usage
  [ "$force_unknown" = 0 ] || usage
fi

remote() { ssh -o BatchMode=yes "$SSH_HOST" "$@"; }
json_field() { # json_field <file-or-> <key>; reads stdin when file is -
  node -e 'const f=process.argv[1];const t=require("fs").readFileSync(f==="-"?0:f,"utf8");process.stdout.write(String(JSON.parse(t)[process.argv[2]]??""))' "$1" "$2"
}
live_sha() { curl -fsS --max-time 15 "$URL/BUILD-INFO.json" 2>/dev/null | json_field - sha 2>/dev/null || true; }

# 1. Memory gate (read-only). The host is shared with other projects.
mem_mb=$(remote "awk '/MemAvailable/{print int(\$2/1024)}' /proc/meminfo")
[[ "$mem_mb" =~ ^[0-9]+$ ]] || { echo "cannot read server memory" >&2; exit 1; }
if [ "$mem_mb" -lt "$MIN_MEM_MB" ]; then
  echo "STOP: only ${mem_mb} MB available on the server (minimum ${MIN_MEM_MB} MB)." >&2
  exit 1
fi

current_sha=$(live_sha)

if [ "$rollback" = 1 ]; then
  target_sha=$(remote "sudo cat '$DATA_DIR/web.previous/BUILD-INFO.json'" 2>/dev/null | json_field - sha 2>/dev/null || true)
  if [ -z "$target_sha" ]; then
    if [ "$force_unknown" = 1 ]; then
      [ -n "$current_sha" ] || { echo "STOP: live sha unknown, so a forced rollback cannot be verified." >&2; exit 1; }
      target_desc="unknown (web.previous has no BUILD-INFO.json; check is: live sha is no longer $current_sha)"
    else
      echo "STOP: $DATA_DIR/web.previous has no readable BUILD-INFO.json (hand deploy?). Add --force-unknown to roll back anyway." >&2
      exit 1
    fi
  else
    target_desc="$target_sha"
  fi
  cat <<PLAN
Plan: ROLLBACK web app
  server           $SSH_HOST (free memory ${mem_mb} MB)
  live now         ${current_sha:-unknown}
  roll back to     $target_desc  ($DATA_DIR/web.previous)
  steps            snapshot web -> web.swap, rsync --delete web.previous -> web, web.swap becomes web.previous
PLAN
else
  target_sha=$(gh run view "$run_id" -R "$REPO" --json headSha,conclusion,status \
    --jq 'if .conclusion=="success" then .headSha else error("run not successful: \(.status)/\(.conclusion)") end')
  [[ "$target_sha" =~ ^[0-9a-f]{40}$ ]] || { echo "STOP: could not read the source sha of run $run_id." >&2; exit 1; }
  gh api "repos/$REPO/actions/runs/$run_id/artifacts" \
    --jq ".artifacts[] | select(.name==\"$ARTIFACT\" and .expired==false) | .name" | grep -qx "$ARTIFACT" \
    || { echo "STOP: run $run_id has no unexpired '$ARTIFACT' artifact." >&2; exit 1; }
  cat <<PLAN
Plan: DEPLOY web app
  server           $SSH_HOST (free memory ${mem_mb} MB)
  run              $REPO #$run_id
  source sha       $target_sha
  live now         ${current_sha:-unknown}
  steps            download '$ARTIFACT'; strip babacom.admin_api_base_url from config.json; write BUILD-INFO.json;
                   stream into $DATA_DIR/web.new (root:root) and check index.html + sha;
                   snapshot web -> web.previous (only after the swap succeeds); rsync --delete web.new -> web
  rollback         $self --rollback --yes
PLAN
  if [ "$current_sha" = "$target_sha" ]; then
    echo "Already live: nothing to do."
    exit 0
  fi
fi
echo "  check            $URL/BUILD-INFO.json"

if [ "$yes" = 0 ]; then
  echo "Dry run: nothing changed. Add --yes to apply."
  exit 0
fi

if [ "$rollback" = 1 ]; then
  remote "sudo bash -s" <<REMOTE
set -euo pipefail
d='$DATA_DIR'
[ -d "\$d/web.previous" ] && [ -d "\$d/web" ]
# Snapshot of the live web, made once: an interrupted run reuses it instead of copying a half-swapped web.
if [ ! -d "\$d/web.swap" ]; then
  rm -rf "\$d/web.swap.tmp"
  cp -a "\$d/web" "\$d/web.swap.tmp"
  mv "\$d/web.swap.tmp" "\$d/web.swap"
fi
rsync -a --delete "\$d/web.previous/" "\$d/web/"
rm -rf "\$d/web.previous"
mv "\$d/web.swap" "\$d/web.previous"
REMOTE
else
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  cd "$work"
  mkdir webapp
  gh run download "$run_id" -R "$REPO" -n "$ARTIFACT" -D webapp
  [ -f webapp/config.json ] || { echo "STOP: artifact has no config.json." >&2; exit 1; }
  # Hash of the artifact as CI built it (before our edits): hash of the sorted per-file hashes.
  artifact_sha=$(cd webapp && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d' ' -f1)
  # Web build must not show the admin page: browsers prompt for local-network access to the tunnel.
  node -e 'const fs=require("fs");const p="webapp/config.json";const c=JSON.parse(fs.readFileSync(p,"utf8"));if(c.babacom)delete c.babacom.admin_api_base_url;fs.writeFileSync(p,JSON.stringify(c,null,2)+"\n")'
  if grep -q admin_api_base_url webapp/config.json; then
    echo "STOP: admin_api_base_url is still in config.json after the strip." >&2
    exit 1
  fi
  RUN_ID="$run_id" SHA="$target_sha" ART="$artifact_sha" \
    node -e 'const e=process.env;require("fs").writeFileSync("webapp/BUILD-INFO.json",JSON.stringify({sha:e.SHA,run_id:Number(e.RUN_ID),artifact_sha256:e.ART,deployed_at_utc:new Date().toISOString()},null,2)+"\n")'
  # Stream the bundle straight into a root-owned directory: no files in /tmp.
  tar -C webapp -czf - . | remote "sudo sh -c 'rm -rf \"$DATA_DIR/web.new\" && install -d -m 755 \"$DATA_DIR/web.new\" && tar -C \"$DATA_DIR/web.new\" --no-same-owner -xzf - && chown -R root:root \"$DATA_DIR/web.new\"'"
  remote "sudo bash -s" <<REMOTE
set -euo pipefail
d='$DATA_DIR'
# The new bundle must be complete before anything else is touched.
[ -f "\$d/web.new/index.html" ]
grep -q "\"sha\": \"$target_sha\"" "\$d/web.new/BUILD-INFO.json"
install -d -m 755 "\$d/web"
# Snapshot of the old web, made once and kept until the swap succeeds: a rerun after an
# interrupted rsync keeps the true old version instead of snapshotting a half-new web.
if [ ! -d "\$d/web.previous.new" ]; then
  rm -rf "\$d/web.previous.tmp"
  cp -a "\$d/web" "\$d/web.previous.tmp"
  mv "\$d/web.previous.tmp" "\$d/web.previous.new"
fi
rsync -a --delete "\$d/web.new/" "\$d/web/"
rm -rf "\$d/web.previous"
mv "\$d/web.previous.new" "\$d/web.previous"
rm -rf "\$d/web.new"
REMOTE
fi

# Verify what the public site serves.
ok=0
for i in 1 2 3 4 5; do
  now=$(live_sha)
  if [ -n "$target_sha" ]; then [ "$now" = "$target_sha" ] && ok=1
  else [ -n "$now" ] && [ "$now" != "$current_sha" ] && curl -fsS --max-time 15 -o /dev/null "$URL/" && ok=1; fi
  [ "$ok" = 1 ] && break
  sleep 2
done
if [ "$ok" = 0 ]; then
  echo "FAIL: $URL shows '${now:-nothing}' (expected ${target_sha:-anything but $current_sha}). Run: $self --rollback --yes" >&2
  exit 1
fi
if [ "$rollback" = 0 ]; then
  live_config=$(curl -fsS --max-time 15 "$URL/config.json") || { echo "FAIL: could not read $URL/config.json. Run: $self --rollback --yes" >&2; exit 1; }
  if printf '%s' "$live_config" | grep -q admin_api_base_url; then
    echo "FAIL: $URL/config.json still contains admin_api_base_url. Run: $self --rollback --yes" >&2
    exit 1
  fi
fi
echo "OK: $URL serves ${now:-the previous build}"
