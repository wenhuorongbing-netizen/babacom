#!/usr/bin/env bash
# certbot deploy hook：rtc.beidi.games 续期后重启中继，读取新证书。
set -euo pipefail
case " ${RENEWED_DOMAINS:-} " in
    *" rtc.beidi.games "*) docker restart fluxer-trial-coturn-1 ;;
esac
