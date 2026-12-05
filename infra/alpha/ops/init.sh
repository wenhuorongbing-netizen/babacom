#!/usr/bin/env bash
# 在服务器上以 root 运行一次：创建数据目录，生成 Alpha 的全部密钥文件。
# 用法：sudo ops/init.sh /opt/babacom-alpha/alpha.env
# 密钥已存在时直接退出，不覆盖（覆盖签名密钥会让历史消息无法验证）。
set -euo pipefail
umask 077

ENV_FILE=${1:?usage: init.sh <alpha.env>}
set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a
: "${ALPHA_DATA_DIR:?}" "${ALPHA_SECRETS_DIR:?}"

APP_DIR=$(cd "$(dirname "$0")/.." && pwd)
SYNAPSE_IMAGE=$(sed -n 's#^ *image: \(ghcr.io/element-hq/synapse@sha256:[0-9a-f]*\)$#\1#p' "$APP_DIR/compose.yaml")
[ -n "$SYNAPSE_IMAGE" ] || { echo "synapse image not found in compose.yaml" >&2; exit 1; }

# 镜像内的用户：postgres（alpine）为 70，synapse 为 991。
PG_UID=70
SYNAPSE_UID=991

if [ -e "$ALPHA_SECRETS_DIR/.initialised" ]; then
    echo "already initialised: $ALPHA_SECRETS_DIR"
    exit 0
fi

install -d -m 700 -o root -g root "$ALPHA_SECRETS_DIR" "$ALPHA_SECRETS_DIR/livekit" "$ALPHA_SECRETS_DIR/lk-jwt"
install -d -m 700 -o "$PG_UID" -g "$PG_UID" "$ALPHA_SECRETS_DIR/postgres"
install -d -m 700 -o "$SYNAPSE_UID" -g "$SYNAPSE_UID" "$ALPHA_SECRETS_DIR/synapse"
install -d -m 755 -o root -g root "$ALPHA_DATA_DIR"
install -d -m 700 -o "$SYNAPSE_UID" -g "$SYNAPSE_UID" "$ALPHA_DATA_DIR/synapse"

# put <path> <uid> : 从标准输入写入 0600 文件。
put() {
    cat > "$1"
    chown "$2:$2" "$1"
    chmod 600 "$1"
}
rand() { openssl rand -hex 32; }

pg_password=$(rand)
livekit_secret=$(rand)
as_token=$(rand)
hs_token=$(rand)

printf '%s\n' "$pg_password" | put "$ALPHA_SECRETS_DIR/postgres/postgres_password" "$PG_UID"
printf 'postgres:5432:synapse:synapse:%s\n' "$pg_password" | put "$ALPHA_SECRETS_DIR/synapse/pgpass" "$SYNAPSE_UID"

rand | put "$ALPHA_SECRETS_DIR/synapse/registration_shared_secret" "$SYNAPSE_UID"
rand | put "$ALPHA_SECRETS_DIR/synapse/macaroon_secret_key" "$SYNAPSE_UID"
rand | put "$ALPHA_SECRETS_DIR/synapse/form_secret" "$SYNAPSE_UID"
docker run --rm --entrypoint python "$SYNAPSE_IMAGE" -c \
    'import sys; from signedjson.key import generate_signing_key, write_signing_keys; write_signing_keys(sys.stdout, [generate_signing_key("a_alpha")])' \
    | put "$ALPHA_SECRETS_DIR/synapse/signing.key" "$SYNAPSE_UID"

# LiveKit 与 lk-jwt-service 共用一对 API 密钥（"key: secret"，两边都能解析）。
printf 'alpha: %s\n' "$livekit_secret" | put "$ALPHA_SECRETS_DIR/livekit/keys.yaml" 0
printf 'alpha: %s\n' "$livekit_secret" | put "$ALPHA_SECRETS_DIR/lk-jwt/livekit_keys.yaml" 0

# lk-jwt-service 注册为应用服务，用 /is_joined（MSC4502）核对房间成员。
# 内容与 Element fork 的 e2e 文件 res/matrix-rtc/lk-jwt-appservice.yaml 相同，只换了令牌和地址。
appservice() {
    cat <<YAML
id: "lk-jwt-service"
as_token: "$as_token"
hs_token: "$hs_token"
sender_localpart: "_lk_jwt_service"
url: "http://lk-jwt-service:8080"
namespaces:
    users:
        - exclusive: false
          regex: ".*"
io.element.msc4502.scopes: ["urn:matrix:client:io.element.msc4502:rooms:is_joined"]
YAML
}
appservice | put "$ALPHA_SECRETS_DIR/synapse/lk-jwt-appservice.yaml" "$SYNAPSE_UID"
appservice | put "$ALPHA_SECRETS_DIR/lk-jwt/lk-jwt-appservice.yaml" 0

touch "$ALPHA_SECRETS_DIR/.initialised"
echo "initialised $ALPHA_SECRETS_DIR and $ALPHA_DATA_DIR"
