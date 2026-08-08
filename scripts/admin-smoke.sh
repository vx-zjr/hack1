#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${ADMIN_BASE_URL:-http://127.0.0.1:51960}"
ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-replace-this-before-start}"
BASE_URL="${BASE_URL%/}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
ADMIN_COOKIE="$TMP_DIR/admin.cookies"
VIEWER_COOKIE="$TMP_DIR/viewer.cookies"

api() {
  local cookie="$1" method="$2" path="$3" output="$4"
  shift 4
  curl -sS -o "$output" -w '%{http_code}' -X "$method" "$BASE_URL$path" \
    -H "Origin: $BASE_URL" -b "$cookie" -c "$cookie" "$@"
}

json_value() {
  local file="$1" expression="$2"
  python3 - "$file" "$expression" <<'PY'
import json, sys
data = json.load(open(sys.argv[1], encoding='utf-8'))
value = data
for part in sys.argv[2].split('.'):
    value = value.get(part) if isinstance(value, dict) else None
print('' if value is None else value)
PY
}

json_resource_id() {
  local file="$1"
  python3 - "$file" <<'PY'
import json, sys
for item in json.load(open(sys.argv[1], encoding='utf-8')).get('resources', []):
    if item.get('title') == 'admin-smoke-resource':
        print(item.get('id', ''))
        break
PY
}

expect_ok() {
  local status="$1" body="$2" label="$3"
  if [[ "$status" != 2* ]]; then
    echo "$label failed with HTTP $status" >&2
    cat "$body" >&2
    exit 1
  fi
}

status="$(api "$ADMIN_COOKIE" GET /health "$TMP_DIR/health.json")"
expect_ok "$status" "$TMP_DIR/health.json" health
[[ "$(json_value "$TMP_DIR/health.json" status)" == ok ]]

status="$(api "$VIEWER_COOKIE" POST /api/auth/login "$TMP_DIR/viewer-login.json" \
  --header 'content-type: application/json' --data "{\"username\":\"test\",\"password\":\"123\"}")"
expect_ok "$status" "$TMP_DIR/viewer-login.json" viewer-login
[[ "$(json_value "$TMP_DIR/viewer-login.json" user.role)" == viewer ]]

status="$(api "$ADMIN_COOKIE" POST /api/auth/login "$TMP_DIR/admin-login.json" \
  --header 'content-type: application/json' --data "{\"username\":\"$ADMIN_USERNAME\",\"password\":\"$ADMIN_PASSWORD\"}")"
expect_ok "$status" "$TMP_DIR/admin-login.json" admin-login
[[ "$(json_value "$TMP_DIR/admin-login.json" user.role)" == admin ]]

status="$(api "$ADMIN_COOKIE" GET '/api/resources?status=published' "$TMP_DIR/resources.json")"
expect_ok "$status" "$TMP_DIR/resources.json" resource-list
resource_id="$(json_resource_id "$TMP_DIR/resources.json")"

if [[ -z "$resource_id" ]]; then
  printf '%s' 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=' | base64 -d > "$TMP_DIR/smoke.png"
  status="$(api "$ADMIN_COOKIE" POST /api/resources "$TMP_DIR/created.json" \
    --form 'title=admin-smoke-resource' \
    --form 'body=Smoke upload from the admin API.' \
    --form "image=@$TMP_DIR/smoke.png;type=image/png")"
  expect_ok "$status" "$TMP_DIR/created.json" resource-upload
  resource_id="$(json_value "$TMP_DIR/created.json" resource.id)"
  status="$(api "$ADMIN_COOKIE" POST "/api/resources/$resource_id/publish" "$TMP_DIR/publish.json")"
  expect_ok "$status" "$TMP_DIR/publish.json" resource-publish
fi

status="$(api "$VIEWER_COOKIE" GET /api/resources "$TMP_DIR/catalog.json")"
expect_ok "$status" "$TMP_DIR/catalog.json" viewer-catalog
python3 - "$TMP_DIR/catalog.json" "$resource_id" <<'PY'
import json, sys
ids = {item.get('id') for item in json.load(open(sys.argv[1], encoding='utf-8')).get('resources', [])}
raise SystemExit(0 if sys.argv[2] in ids else 1)
PY

status="$(api "$VIEWER_COOKIE" GET "/api/resources/$resource_id/download" "$TMP_DIR/download.png")"
expect_ok "$status" "$TMP_DIR/download.png" resource-download
[[ -s "$TMP_DIR/download.png" ]]

echo "admin smoke passed: $BASE_URL (resource $resource_id)"
