#!/usr/bin/env bash
# certbot deploy hook：rtc.beidi.games 续期后重启 LiveKit，让 TURN/TLS 读到新证书。
# 安装到 /etc/letsencrypt/renewal-hooks/deploy/。nginx 由已有的 reload-web-nginx.sh 处理。
set -euo pipefail
case " ${RENEWED_DOMAINS:-} " in
    *" rtc.beidi.games "*) docker restart babacom-alpha-livekit-1 ;;
esac
