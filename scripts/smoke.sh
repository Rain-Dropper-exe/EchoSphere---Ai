#!/usr/bin/env bash
# End-to-end live smoke test script for the EchoSphere stack (V1-V7).
# Reusable by Jenkins CI in V8. Uses curl + node (no jq dependency required).
# Exits non-zero immediately on the first failed assertion.

set -euo pipefail

API_URL="${API_URL:-http://localhost:3001}"
MEDIA_URL="${MEDIA_URL:-http://localhost:4000}"
MINIO_URL="${MINIO_URL:-http://localhost:9000}"

TMPDIR_SMOKE="$(mktemp -d)"
trap 'rm -rf "$TMPDIR_SMOKE"' EXIT

TS="$(date +%s)"
RAND="$RANDOM"
USER_A="smokea_${TS}_${RAND}"
USER_B="smokeb_${TS}_${RAND}"
USER_C="smokec_${TS}_${RAND}"
EMAIL_A="${USER_A}@smoke.local"
EMAIL_B="${USER_B}@smoke.local"
EMAIL_C="${USER_C}@smoke.local"
PASS="SmokeTestPassword123!"
UNIQUE_WORD="zephyr${TS}${RAND}"

step() {
  printf '\n=== %s ===\n' "$1"
}

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  exit 1
}

assert_eq() {
  local actual="$1"
  local expected="$2"
  local label="$3"
  if [ "$actual" != "$expected" ]; then
    fail "$label (expected '$expected', got '$actual')"
  fi
  printf '  OK: %s (%s)\n' "$label" "$actual"
}

json_get() {
  local file="$1"
  local expr="$2"
  node -e "
    const fs = require('fs');
    const data = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
    const val = (function(d) { return ($expr); })(data);
    if (val === undefined || val === null) process.exit(1);
    process.stdout.write(typeof val === 'string' ? val : JSON.stringify(val));
  " "$file"
}

http_req() {
  local method="$1"
  local url="$2"
  local out="$3"
  shift 3
  curl -sS -o "$out" -w '%{http_code}' -X "$method" "$url" "$@"
}

# ---------------------------------------------------------------------------
# V1: Health & Readiness
# ---------------------------------------------------------------------------
step "V1: Health & Readiness ($API_URL)"

CODE="$(http_req GET "$API_URL/health" "$TMPDIR_SMOKE/health.json")"
assert_eq "$CODE" "200" "GET /health status"
assert_eq "$(json_get "$TMPDIR_SMOKE/health.json" 'd.status')" "ok" "/health status field"

CODE="$(http_req GET "$API_URL/ready" "$TMPDIR_SMOKE/ready.json")"
assert_eq "$CODE" "200" "GET /ready status"
assert_eq "$(json_get "$TMPDIR_SMOKE/ready.json" 'd.status')" "ok" "/ready status field"
assert_eq "$(json_get "$TMPDIR_SMOKE/ready.json" 'd.checks.postgres')" "ok" "postgres check"
assert_eq "$(json_get "$TMPDIR_SMOKE/ready.json" 'd.checks.redis')" "ok" "redis check"

# Optional MinIO reachability check
MINIO_CODE="$(curl -sS -o /dev/null -w '%{http_code}' "$MINIO_URL/minio/health/live" || true)"
printf '  INFO: MinIO /minio/health/live -> HTTP %s\n' "$MINIO_CODE"
if [ "$MINIO_CODE" != "200" ]; then
  fail "MinIO live check failed (HTTP $MINIO_CODE)"
fi

# ---------------------------------------------------------------------------
# V2: Auth (register, login, /users/me, refresh rotation, reuse detection, logout)
# ---------------------------------------------------------------------------
step "V2: Authentication, Refresh Rotation & Reuse Detection"

COOKIE_A1="$TMPDIR_SMOKE/cookie_a1.txt"
COOKIE_A2="$TMPDIR_SMOKE/cookie_a2.txt"
COOKIE_B="$TMPDIR_SMOKE/cookie_b.txt"
COOKIE_C="$TMPDIR_SMOKE/cookie_c.txt"

CODE="$(http_req POST "$API_URL/api/v1/auth/register" "$TMPDIR_SMOKE/reg_a.json" \
  -H 'Content-Type: application/json' \
  -c "$COOKIE_A1" \
  -d "{\"email\":\"$EMAIL_A\",\"username\":\"$USER_A\",\"password\":\"$PASS\"}")"
assert_eq "$CODE" "201" "register user A"
TOKEN_A="$(json_get "$TMPDIR_SMOKE/reg_a.json" 'd.accessToken')"
USER_A_ID="$(json_get "$TMPDIR_SMOKE/reg_a.json" 'd.user.id')"

CODE="$(http_req POST "$API_URL/api/v1/auth/register" "$TMPDIR_SMOKE/reg_b.json" \
  -H 'Content-Type: application/json' \
  -c "$COOKIE_B" \
  -d "{\"email\":\"$EMAIL_B\",\"username\":\"$USER_B\",\"password\":\"$PASS\"}")"
assert_eq "$CODE" "201" "register user B"
TOKEN_B="$(json_get "$TMPDIR_SMOKE/reg_b.json" 'd.accessToken')"
USER_B_ID="$(json_get "$TMPDIR_SMOKE/reg_b.json" 'd.user.id')"

CODE="$(http_req POST "$API_URL/api/v1/auth/register" "$TMPDIR_SMOKE/reg_c.json" \
  -H 'Content-Type: application/json' \
  -c "$COOKIE_C" \
  -d "{\"email\":\"$EMAIL_C\",\"username\":\"$USER_C\",\"password\":\"$PASS\"}")"
assert_eq "$CODE" "201" "register user C (non-member)"
TOKEN_C="$(json_get "$TMPDIR_SMOKE/reg_c.json" 'd.accessToken')"
USER_C_ID="$(json_get "$TMPDIR_SMOKE/reg_c.json" 'd.user.id')"

CODE="$(http_req GET "$API_URL/api/v1/users/me" "$TMPDIR_SMOKE/me_a.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "GET /api/v1/users/me"
assert_eq "$(json_get "$TMPDIR_SMOKE/me_a.json" 'd.user.username')" "$USER_A" "/users/me username"

# Refresh rotation: save old cookie value before rotating
OLD_COOKIE_HEADER="$(awk '$6 == "refresh_token" { print $6 "=" $7 }' "$COOKIE_A1")"
[ -n "$OLD_COOKIE_HEADER" ] || fail "missing refresh_token cookie after register"

CODE="$(http_req POST "$API_URL/api/v1/auth/refresh" "$TMPDIR_SMOKE/ref_a.json" \
  -b "$COOKIE_A1" -c "$COOKIE_A2")"
assert_eq "$CODE" "200" "POST /auth/refresh rotation"
NEW_COOKIE_HEADER="$(awk '$6 == "refresh_token" { print $6 "=" $7 }' "$COOKIE_A2")"
if [ "$OLD_COOKIE_HEADER" = "$NEW_COOKIE_HEADER" ]; then
  fail "refresh token was not rotated"
fi
printf '  OK: refresh token rotated\n'

# Reuse detection: replay OLD refresh cookie -> expect 401 REFRESH_TOKEN_REUSED
CODE="$(http_req POST "$API_URL/api/v1/auth/refresh" "$TMPDIR_SMOKE/replay.json" \
  -H "Cookie: $OLD_COOKIE_HEADER")"
assert_eq "$CODE" "401" "replayed old refresh cookie rejected"
assert_eq "$(json_get "$TMPDIR_SMOKE/replay.json" 'd.error.code')" "REFRESH_TOKEN_REUSED" "reuse detection error code"

# Verify the rotated NEW cookie was also revoked by reuse detection
CODE="$(http_req POST "$API_URL/api/v1/auth/refresh" "$TMPDIR_SMOKE/after_revoke.json" \
  -H "Cookie: $NEW_COOKIE_HEADER")"
assert_eq "$CODE" "401" "rotated refresh cookie revoked after reuse"

# Re-login cleanly and test logout
CODE="$(http_req POST "$API_URL/api/v1/auth/login" "$TMPDIR_SMOKE/login_a.json" \
  -H 'Content-Type: application/json' \
  -c "$COOKIE_A1" \
  -d "{\"email\":\"$EMAIL_A\",\"password\":\"$PASS\"}")"
assert_eq "$CODE" "200" "re-login user A"
TOKEN_A="$(json_get "$TMPDIR_SMOKE/login_a.json" 'd.accessToken')"

CODE="$(http_req POST "$API_URL/api/v1/auth/logout" "$TMPDIR_SMOKE/logout_a.json" \
  -b "$COOKIE_A1")"
assert_eq "$CODE" "204" "POST /auth/logout"

# Re-login once more so TOKEN_A stays valid for V3-V7
CODE="$(http_req POST "$API_URL/api/v1/auth/login" "$TMPDIR_SMOKE/login_a2.json" \
  -H 'Content-Type: application/json' \
  -c "$COOKIE_A1" \
  -d "{\"email\":\"$EMAIL_A\",\"password\":\"$PASS\"}")"
assert_eq "$CODE" "200" "login user A for workspace checks"
TOKEN_A="$(json_get "$TMPDIR_SMOKE/login_a2.json" 'd.accessToken')"

# ---------------------------------------------------------------------------
# V3: Servers, Invites, Channels, Messages, Cursor Pagination, Soft Delete, RBAC
# ---------------------------------------------------------------------------
step "V3: Workspace, Invites, Messages, Soft Delete & RBAC"

CODE="$(http_req POST "$API_URL/api/v1/servers" "$TMPDIR_SMOKE/server.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"name":"Smoke Test Server"}')"
assert_eq "$CODE" "201" "create server"
SERVER_ID="$(json_get "$TMPDIR_SMOKE/server.json" 'd.server.id')"

CODE="$(http_req POST "$API_URL/api/v1/servers/$SERVER_ID/invites" "$TMPDIR_SMOKE/invite.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"maxUses":5}')"
assert_eq "$CODE" "201" "create invite"
INVITE_CODE="$(json_get "$TMPDIR_SMOKE/invite.json" 'd.invite.code')"

CODE="$(http_req POST "$API_URL/api/v1/invites/$INVITE_CODE/join" "$TMPDIR_SMOKE/join.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "200" "user B joins via invite"

CODE="$(http_req POST "$API_URL/api/v1/servers/$SERVER_ID/channels" "$TMPDIR_SMOKE/channel.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"name":"smoke-chat","type":"TEXT"}')"
assert_eq "$CODE" "201" "create channel"
CHANNEL_ID="$(json_get "$TMPDIR_SMOKE/channel.json" 'd.channel.id')"

# Send message mentioning @userB with unique searchable token
CODE="$(http_req POST "$API_URL/api/v1/channels/$CHANNEL_ID/messages" "$TMPDIR_SMOKE/msg1.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"content\":\"Hello @$USER_B check $UNIQUE_WORD\"}")"
assert_eq "$CODE" "201" "send mention message"
MSG1_ID="$(json_get "$TMPDIR_SMOKE/msg1.json" 'd.message.id')"

# Send second message to edit & soft-delete
CODE="$(http_req POST "$API_URL/api/v1/channels/$CHANNEL_ID/messages" "$TMPDIR_SMOKE/msg2.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"content":"Temporary message"}')"
assert_eq "$CODE" "201" "send second message"
MSG2_ID="$(json_get "$TMPDIR_SMOKE/msg2.json" 'd.message.id')"

CODE="$(http_req PATCH "$API_URL/api/v1/messages/$MSG2_ID" "$TMPDIR_SMOKE/edit2.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"content":"Edited message"}')"
assert_eq "$CODE" "200" "edit message"
assert_eq "$(json_get "$TMPDIR_SMOKE/edit2.json" 'd.message.content')" "Edited message" "edited content"

CODE="$(http_req GET "$API_URL/api/v1/channels/$CHANNEL_ID/messages?limit=1" "$TMPDIR_SMOKE/page1.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "cursor list page 1 (limit=1)"
NEXT_CURSOR="$(json_get "$TMPDIR_SMOKE/page1.json" 'd.nextCursor')"
assert_eq "$(json_get "$TMPDIR_SMOKE/page1.json" 'd.messages[0].id')" "$MSG2_ID" "newest message first"

CODE="$(http_req GET "$API_URL/api/v1/channels/$CHANNEL_ID/messages?before=$NEXT_CURSOR&limit=5" "$TMPDIR_SMOKE/page2.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "cursor list page 2"
assert_eq "$(json_get "$TMPDIR_SMOKE/page2.json" 'd.messages[0].id')" "$MSG1_ID" "older message returned"

CODE="$(http_req DELETE "$API_URL/api/v1/messages/$MSG2_ID" "$TMPDIR_SMOKE/del2.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "204" "soft delete message"

CODE="$(http_req GET "$API_URL/api/v1/channels/$CHANNEL_ID/messages?limit=10" "$TMPDIR_SMOKE/after_del.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "list after soft delete"
MSG2_VISIBLE="$(json_get "$TMPDIR_SMOKE/after_del.json" "String(d.messages.some((m) => m.id === '$MSG2_ID'))")"
assert_eq "$MSG2_VISIBLE" "false" "soft-deleted message hidden"

# RBAC: MEMBER (user B) cannot delete a channel
CODE="$(http_req DELETE "$API_URL/api/v1/channels/$CHANNEL_ID" "$TMPDIR_SMOKE/rbac.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "403" "MEMBER cannot delete channel"

# ---------------------------------------------------------------------------
# V5: Mention Notification (BullMQ worker) & Presign Validation
# ---------------------------------------------------------------------------
step "V5: Mention Notification Worker & Upload Presign Validation"

FOUND_NOTIF="false"
for i in $(seq 1 10); do
  CODE="$(http_req GET "$API_URL/api/v1/notifications" "$TMPDIR_SMOKE/notifs.json" \
    -H "Authorization: Bearer $TOKEN_B")"
  assert_eq "$CODE" "200" "GET /notifications (poll $i)"
  FOUND_NOTIF="$(json_get "$TMPDIR_SMOKE/notifs.json" "String(d.notifications.some((n) => n.messageId === '$MSG1_ID'))")"
  if [ "$FOUND_NOTIF" = "true" ]; then
    break
  fi
  sleep 1
done
assert_eq "$FOUND_NOTIF" "true" "worker created mention notification for user B"

# Oversized upload must be rejected with 400
CODE="$(http_req POST "$API_URL/api/v1/uploads/presign" "$TMPDIR_SMOKE/presign_big.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"filename":"huge.png","contentType":"image/png","sizeBytes":20000000,"purpose":"attachment"}')"
assert_eq "$CODE" "400" "oversized presign rejected"

# ---------------------------------------------------------------------------
# V6: DMs, Reactions, Read State, Full-Text Search Access Control & GIF Proxy
# ---------------------------------------------------------------------------
step "V6: DMs, Reactions, Read State, Search & GIF Proxy"

CODE="$(http_req POST "$API_URL/api/v1/dms" "$TMPDIR_SMOKE/dm.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"recipientUserIds\":[\"$USER_B_ID\"]}")"
assert_eq "$CODE" "201" "create DM"

CODE="$(http_req POST "$API_URL/api/v1/messages/$MSG1_ID/reactions" "$TMPDIR_SMOKE/react.json" \
  -H "Authorization: Bearer $TOKEN_B" \
  -H 'Content-Type: application/json' \
  -d '{"emoji":"👍"}')"
assert_eq "$CODE" "204" "add reaction"

CODE="$(http_req PUT "$API_URL/api/v1/channels/$CHANNEL_ID/read" "$TMPDIR_SMOKE/read.json" \
  -H "Authorization: Bearer $TOKEN_B" \
  -H 'Content-Type: application/json' \
  -d "{\"lastReadMessageId\":\"$MSG1_ID\"}")"
assert_eq "$CODE" "204" "mark channel read"

CODE="$(http_req GET "$API_URL/api/v1/search?q=$UNIQUE_WORD" "$TMPDIR_SMOKE/search_a.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "search as member"
FOUND_SEARCH="$(json_get "$TMPDIR_SMOKE/search_a.json" "String(d.results.some((r) => r.messageId === '$MSG1_ID'))")"
assert_eq "$FOUND_SEARCH" "true" "search finds unique word for member"

CODE="$(http_req GET "$API_URL/api/v1/search?q=$UNIQUE_WORD" "$TMPDIR_SMOKE/search_c.json" \
  -H "Authorization: Bearer $TOKEN_C")"
assert_eq "$CODE" "200" "search as non-member"
LEAKED_SEARCH="$(json_get "$TMPDIR_SMOKE/search_c.json" "String(d.results.length)")"
assert_eq "$LEAKED_SEARCH" "0" "search does not leak private channel to non-member"

GIF_CODE="$(http_req GET "$API_URL/api/v1/gifs/search?q=cat" "$TMPDIR_SMOKE/gif.json" \
  -H "Authorization: Bearer $TOKEN_A")"
if [ "$GIF_CODE" != "200" ] && [ "$GIF_CODE" != "501" ]; then
  fail "GIF proxy returned unexpected HTTP $GIF_CODE"
fi
printf '  OK: GIF proxy returned HTTP %s (expected 200 or 501)\n' "$GIF_CODE"

# ---------------------------------------------------------------------------
# V7: Media SFU Health, Internal Secret Guard & Custom Status
# ---------------------------------------------------------------------------
step "V7: Media SFU Service & Custom Status"

CODE="$(http_req GET "$MEDIA_URL/health" "$TMPDIR_SMOKE/media_health.json")"
assert_eq "$CODE" "200" "GET media /health"

CODE="$(http_req POST "$MEDIA_URL/internal/rooms/test/join" "$TMPDIR_SMOKE/media_unauth.json" \
  -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER_A_ID\"}")"
assert_eq "$CODE" "401" "media internal endpoint rejects missing secret"

CODE="$(http_req PATCH "$API_URL/api/v1/users/me/status" "$TMPDIR_SMOKE/status.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"statusText":"Running smoke tests","activityType":"PLAYING","activityText":"Docker"}')"
assert_eq "$CODE" "200" "PATCH /api/v1/users/me/status"
assert_eq "$(json_get "$TMPDIR_SMOKE/status.json" 'd.statusText')" "Running smoke tests" "custom status persisted"

# ---------------------------------------------------------------------------
# P2: Profile, Sessions, Mailpit Password Reset & 2FA Setup
# ---------------------------------------------------------------------------
step "P2: Profile, Sessions, Mailpit & 2FA Setup"

MAILPIT_URL="${MAILPIT_URL:-http://localhost:8025}"

CODE="$(http_req PATCH "$API_URL/api/v1/account/profile" "$TMPDIR_SMOKE/p2_profile.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d '{"displayName":"Smoke Alpha","bio":"Testing P2","pronouns":"they/them"}')"
assert_eq "$CODE" "200" "PATCH /account/profile"
assert_eq "$(json_get "$TMPDIR_SMOKE/p2_profile.json" 'd.profile.displayName')" "Smoke Alpha" "profile displayName persisted"

CODE="$(http_req GET "$API_URL/api/v1/account/sessions" "$TMPDIR_SMOKE/p2_sessions.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "GET /account/sessions"

# Trigger password reset email and verify Mailpit captured it
CODE="$(http_req POST "$API_URL/api/v1/account/password/forgot" "$TMPDIR_SMOKE/p2_forgot.json" \
  -H 'Content-Type: application/json' \
  -d "{\"email\":\"$EMAIL_C\"}")"
assert_eq "$CODE" "204" "POST /account/password/forgot"

MAILPIT_OK="false"
for i in $(seq 1 5); do
  CODE="$(http_req GET "$MAILPIT_URL/api/v1/messages" "$TMPDIR_SMOKE/mailpit.json" || true)"
  if [ "$CODE" = "200" ]; then
    MAILPIT_OK="$(json_get "$TMPDIR_SMOKE/mailpit.json" "String((d.messages || []).some((m) => (m.To || []).some((t) => t.Address === '$EMAIL_C')))" || echo "false")"
    if [ "$MAILPIT_OK" = "true" ]; then
      break
    fi
  fi
  sleep 1
done
assert_eq "$MAILPIT_OK" "true" "Mailpit captured password reset email"

CODE="$(http_req POST "$API_URL/api/v1/account/2fa/setup" "$TMPDIR_SMOKE/p2_2fa.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "POST /account/2fa/setup"
assert_eq "$(json_get "$TMPDIR_SMOKE/p2_2fa.json" 'Boolean(d.secret && d.qrCodeDataUrl)')" "true" "2FA secret & QR returned"

# ---------------------------------------------------------------------------
# P3: Privacy Preferences Persistence (whoCanDm / whoCanFriend) & Blocking
# ---------------------------------------------------------------------------
step "P3: Privacy & Blocking"

CODE="$(http_req PATCH "$API_URL/api/v1/account/preferences" "$TMPDIR_SMOKE/p3_prefs.json" \
  -H "Authorization: Bearer $TOKEN_C" \
  -H 'Content-Type: application/json' \
  -d '{"whoCanDm":"nobody","whoCanFriend":"nobody"}')"
assert_eq "$CODE" "200" "PATCH /account/preferences (whoCanDm/whoCanFriend = nobody)"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_prefs.json" 'd.preferences.whoCanDm')" "nobody" "whoCanDm saved"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_prefs.json" 'd.preferences.whoCanFriend')" "nobody" "whoCanFriend saved"

CODE="$(http_req GET "$API_URL/api/v1/account/preferences" "$TMPDIR_SMOKE/p3_prefs_get.json" \
  -H "Authorization: Bearer $TOKEN_C")"
assert_eq "$CODE" "200" "GET /account/preferences"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_prefs_get.json" 'd.preferences.whoCanDm')" "nobody" "whoCanDm persisted"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_prefs_get.json" 'd.preferences.whoCanFriend')" "nobody" "whoCanFriend persisted"

CODE="$(http_req POST "$API_URL/api/v1/dms" "$TMPDIR_SMOKE/p3_dm_priv.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"recipientUserIds\":[\"$USER_C_ID\"]}")"
assert_eq "$CODE" "403" "DM denied by whoCanDm=nobody"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_dm_priv.json" 'd.error.code')" "PRIVACY_RESTRICTED" "DM privacy error code"

CODE="$(http_req POST "$API_URL/api/v1/friends/requests" "$TMPDIR_SMOKE/p3_fr_priv.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"$USER_C\"}")"
assert_eq "$CODE" "403" "friend request denied by whoCanFriend=nobody"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_fr_priv.json" 'd.error.code')" "PRIVACY_RESTRICTED" "friend privacy error code"

CODE="$(http_req POST "$API_URL/api/v1/friends/block" "$TMPDIR_SMOKE/p3_block.json" \
  -H "Authorization: Bearer $TOKEN_C" \
  -H 'Content-Type: application/json' \
  -d "{\"userId\":\"$USER_A_ID\"}")"
assert_eq "$CODE" "204" "user C blocks user A"

CODE="$(http_req POST "$API_URL/api/v1/dms" "$TMPDIR_SMOKE/p3_dm_denied.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"recipientUserIds\":[\"$USER_C_ID\"]}")"
assert_eq "$CODE" "403" "DM to user who blocked caller denied"
assert_eq "$(json_get "$TMPDIR_SMOKE/p3_dm_denied.json" 'd.error.code')" "USER_BLOCKED" "DM block error code"

CODE="$(http_req POST "$API_URL/api/v1/friends/requests" "$TMPDIR_SMOKE/p3_fr_denied.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"username\":\"$USER_C\"}")"
assert_eq "$CODE" "403" "friend request to user who blocked caller denied"

# ---------------------------------------------------------------------------
# P4: Custom Roles, Room Overwrites (Allow & Deny) & Audit Log
# ---------------------------------------------------------------------------
step "P4: Custom Roles, Room Overwrites & Audit Log"

# ManageMessages = 1 << 9 = 512; ManageRooms = 1 << 22 = 4194304
MOD_BITS="4194816"

# Before custom role: user B (MEMBER) cannot pin a message
CODE="$(http_req POST "$API_URL/api/v1/channels/$CHANNEL_ID/pins/$MSG1_ID" "$TMPDIR_SMOKE/p4_pin_denied.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "403" "MEMBER without ManageMessages cannot pin message"

CODE="$(http_req POST "$API_URL/api/v1/servers/$SERVER_ID/roles" "$TMPDIR_SMOKE/p4_role.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"name\":\"SmokeMod\",\"permissions\":\"$MOD_BITS\"}")"
assert_eq "$CODE" "201" "create custom SmokeMod role"
MOD_ROLE_ID="$(json_get "$TMPDIR_SMOKE/p4_role.json" 'd.role.id')"

CODE="$(http_req POST "$API_URL/api/v1/servers/$SERVER_ID/roles/$MOD_ROLE_ID/members/$USER_B_ID" "$TMPDIR_SMOKE/p4_assign.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "204" "assign SmokeMod role to user B"

# After custom role: user B CAN pin message
CODE="$(http_req POST "$API_URL/api/v1/channels/$CHANNEL_ID/pins/$MSG1_ID" "$TMPDIR_SMOKE/p4_pin_allowed.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "204" "MEMBER with SmokeMod role CAN pin message"

# Room overwrite DENIES ManageMessages (512) for SmokeMod in this room
CODE="$(http_req PUT "$API_URL/api/v1/channels/$CHANNEL_ID/overwrites" "$TMPDIR_SMOKE/p4_ow_deny.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"targetType\":\"role\",\"targetId\":\"$MOD_ROLE_ID\",\"allow\":\"0\",\"deny\":\"512\"}")"
assert_eq "$CODE" "200" "set room overwrite denying ManageMessages for SmokeMod"

CODE="$(http_req DELETE "$API_URL/api/v1/channels/$CHANNEL_ID/pins/$MSG1_ID" "$TMPDIR_SMOKE/p4_unpin_denied.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "403" "room overwrite denied SmokeMod unpin in channel"

# Member overwrite re-allows ManageMessages (512) specifically for user B
CODE="$(http_req PUT "$API_URL/api/v1/channels/$CHANNEL_ID/overwrites" "$TMPDIR_SMOKE/p4_ow_allow.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"targetType\":\"member\",\"targetId\":\"$USER_B_ID\",\"allow\":\"512\",\"deny\":\"0\"}")"
assert_eq "$CODE" "200" "set member overwrite allowing ManageMessages for user B"

CODE="$(http_req DELETE "$API_URL/api/v1/channels/$CHANNEL_ID/pins/$MSG1_ID" "$TMPDIR_SMOKE/p4_unpin_allowed.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "204" "member overwrite re-allowed user B unpin in channel"

CODE="$(http_req GET "$API_URL/api/v1/servers/$SERVER_ID/audit-log" "$TMPDIR_SMOKE/p4_audit.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "200" "GET audit log"
assert_eq "$(json_get "$TMPDIR_SMOKE/p4_audit.json" 'String(d.entries.length > 0)')" "true" "audit log recorded role changes"

# ---------------------------------------------------------------------------
# P5: Threads & SSRF-Blocked Link Previews
# ---------------------------------------------------------------------------
step "P5: Threads & SSRF Blocked Addresses"

CODE="$(http_req POST "$API_URL/api/v1/channels/$CHANNEL_ID/threads" "$TMPDIR_SMOKE/p5_thread.json" \
  -H "Authorization: Bearer $TOKEN_A" \
  -H 'Content-Type: application/json' \
  -d "{\"parentMessageId\":\"$MSG1_ID\",\"name\":\"Smoke Thread\"}")"
assert_eq "$CODE" "201" "create thread"
THREAD_ID="$(json_get "$TMPDIR_SMOKE/p5_thread.json" 'd.thread.id')"

CODE="$(http_req POST "$API_URL/api/v1/threads/$THREAD_ID/follow" "$TMPDIR_SMOKE/p5_follow.json" \
  -H "Authorization: Bearer $TOKEN_B")"
assert_eq "$CODE" "204" "user B follows thread"

CODE="$(http_req POST "$API_URL/api/v1/threads/$THREAD_ID/archive" "$TMPDIR_SMOKE/p5_archive.json" \
  -H "Authorization: Bearer $TOKEN_A")"
assert_eq "$CODE" "204" "owner archives thread"

for BAD_URL in \
  "http://127.0.0.1:3001/health" \
  "http://169.254.169.254/latest/meta-data/" \
  "http://10.0.0.1/" \
  "http://localhost:6379/" \
  "file:///etc/passwd"; do
  ENC_URL="$(node -e "process.stdout.write(encodeURIComponent(process.argv[1]))" "$BAD_URL")"
  CODE="$(http_req GET "$API_URL/api/v1/link-preview?url=$ENC_URL" "$TMPDIR_SMOKE/p5_ssrf.json" \
    -H "Authorization: Bearer $TOKEN_A")"
  assert_eq "$CODE" "400" "SSRF blocked: $BAD_URL"
done

printf '\nALL SMOKE TESTS PASSED!\n'
