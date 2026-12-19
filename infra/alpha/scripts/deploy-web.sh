#!/usr/bin/env bash
# Deploy the BabaCom web app from a GitHub Actions run, or roll back to the previous one.
#
#   deploy-web.sh <github-run-id> [--yes]
#   deploy-web.sh --rollback [--yes]
#
# Runs on the PC (needs gh, node, tar, sha256sum, ssh, curl) and talks to the server through
# the `tencent-server` ssh alias (needs sudo, tar, rsync there). Without --yes it only prints the plan
# and makes read-only checks on the server. Rollback restores data/web.previous; the run id
# is accepted for symmetry but not needed.
set -euo pipefail

SSH_HOST="${SSH_HOST:-tencent-server}"
REPO="${REPO:-wenhuorongbing-netizen/babacom-element-web}"   # the Element fork builds the web app
ARTIFACT="babacom-webapp"
DATA_DIR="${ALPHA_DATA_DIR:-/opt/babacom-alpha/data}"
URL="${WEB_URL:-https://app.beidi.games}"
MIN_MEM_MB=300

usage() { echo "usage: $0 <github-run-id> [--yes] | $0 --rollback [--yes]" >&2; exit 2; }

run_id="" rollback=0 yes=0
for a in "$@"; do
  case "$a" in
    --rollback) rollback=1 ;;
    --yes) yes=1 ;;
    -*) usage ;;
    *) [ -z "$run_id" ] && run_id="$a" || usage ;;
  esac
done
if [ "$rollback" = 0 ]; then
  [[ "$run_id" =~ ^[0-9]+$ ]] || usage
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
  prev_sha=$(remote "sudo cat '$DATA_DIR/web.previous/BUILD-INFO.json'" | json_field - sha) \
    || { echo "STOP: no readable $DATA_DIR/web.previous/BUILD-INFO.json on the server; nothing to roll back to." >&2; exit 1; }
  [ -n "$prev_sha" ] || { echo "STOP: web.previous has no sha." >&2; exit 1; }
  target_sha="$prev_sha"
  cat <<PLAN
Plan: ROLLBACK web app
  server           $SSH_HOST (free memory ${mem_mb} MB)
  live now         ${current_sha:-unknown}
  roll back to     $target_sha  ($DATA_DIR/web.previous)
  steps            copy web -> web.swap, rsync --delete web.previous -> web, web.swap becomes web.previous
  check            $URL/BUILD-INFO.json shows $target_sha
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
                   upload; unpack into $DATA_DIR/web.new (root:root); copy web -> web.previous;
                   rsync --delete web.new -> web
  check            $URL/BUILD-INFO.json shows $target_sha
  rollback         $0 --rollback --yes
PLAN
  if [ "$current_sha" = "$target_sha" ]; then
    echo "Already live: nothing to do."
    exit 0
  fi
fi

if [ "$yes" = 0 ]; then
  echo "Dry run: nothing changed. Add --yes to apply."
  exit 0
fi

if [ "$rollback" = 1 ]; then
  remote "sudo bash -s" <<REMOTE
set -euo pipefail
d='$DATA_DIR'
[ -d "\$d/web.previous" ] && [ -d "\$d/web" ]
rm -rf "\$d/web.swap"
cp -a "\$d/web" "\$d/web.swap"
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
  artifact_sha=$(cd webapp && find . -type f | LC_ALL=C sort | xargs sha256sum | sha256sum | cut -d' ' -f1)
  # Web build must not show the admin page: browsers prompt for local-network access to the tunnel.
  node -e 'const fs=require("fs");const p="webapp/config.json";const c=JSON.parse(fs.readFileSync(p,"utf8"));if(c.babacom)delete c.babacom.admin_api_base_url;fs.writeFileSync(p,JSON.stringify(c,null,2)+"\n")'
  RUN_ID="$run_id" SHA="$target_sha" ART="$artifact_sha" \
    node -e 'const e=process.env;require("fs").writeFileSync("webapp/BUILD-INFO.json",JSON.stringify({sha:e.SHA,run_id:Number(e.RUN_ID),artifact_sha256:e.ART,deployed_at_utc:new Date().toISOString()},null,2)+"\n")'
  tar -C webapp -czf babacom-webapp.tgz .
  scp -q babacom-webapp.tgz "$SSH_HOST:/tmp/babacom-webapp.tgz"
  remote "sudo bash -s" <<REMOTE
set -euo pipefail
d='$DATA_DIR'
rm -rf "\$d/web.new"
install -d -m 755 "\$d/web.new"
tar -C "\$d/web.new" -xzf /tmp/babacom-webapp.tgz
rm -f /tmp/babacom-webapp.tgz
chown -R root:root "\$d/web.new"
install -d -m 755 "\$d/web"
rm -rf "\$d/web.previous"
cp -a "\$d/web" "\$d/web.previous"
rsync -a --delete "\$d/web.new/" "\$d/web/"
rm -rf "\$d/web.new"
REMOTE
fi

# Verify what the public site serves.
for i in 1 2 3 4 5; do
  now=$(live_sha)
  [ "$now" = "$target_sha" ] && { echo "OK: $URL serves $target_sha"; exit 0; }
  sleep 2
done
echo "FAIL: $URL shows '${now:-nothing}', expected $target_sha. Run: $0 --rollback --yes" >&2
exit 1
