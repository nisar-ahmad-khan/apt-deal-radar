#!/usr/bin/env bash
# Keep the YieldWren production server and a free Pinggy HTTPS tunnel running.
# - Restarts the app (port 3210) if it is down.
# - Opens an SSH-over-TLS (port 443) tunnel to Pinggy. Free URLs last ~60 minutes;
#   on expiry this script reconnects and writes the NEW url.
# - Health-checks the public URL; if it is stale or TLS-broken (as happened after
#   a box restart reused an old hostname), it tears the tunnel down and gets a fresh one.
# - Current URL is always in /workspace/aptapp-share-url.txt
# XFCE autostart (.config/autostart/yieldwren-share.desktop) launches this after a box restart.
set -u
APP_DIR="${APP_DIR:-/workspace/aptapp}"
PORT="${PORT:-3210}"
OUT="${OUT:-/workspace/aptapp-share-url.txt}"
LOG="${LOG:-/tmp/yieldwren-share.log}"
LOCK=/tmp/yieldwren-share.lock
PINGGY_LOG=/tmp/pinggy.log

exec 9>"$LOCK"
if ! flock -n 9; then
  echo "$(date -Iseconds) already running" >> "$LOG"
  exit 0
fi

log() { echo "$(date '+%Y-%m-%d %H:%M:%S %Z') $*" | tee -a "$LOG"; }

ensure_app() {
  if curl -sf --connect-timeout 2 --max-time 5 "http://127.0.0.1:${PORT}/login" >/dev/null; then
    return 0
  fi
  log "app down on :$PORT — starting production server"
  if [[ ! -d "$APP_DIR/.next" ]]; then
    log "ERROR: $APP_DIR/.next missing; run 'npm run build' first"
    return 1
  fi
  cd "$APP_DIR" || return 1
  nohup npx next start -p "$PORT" >> /tmp/yieldwren-next.log 2>&1 &
  for i in 1 2 3 4 5 6 7 8 9 10; do
    curl -sf --connect-timeout 1 --max-time 3 "http://127.0.0.1:${PORT}/login" >/dev/null && return 0
    sleep 1
  done
  log "ERROR: app did not come up on :$PORT"
  return 1
}

url_healthy() {
  local u="$1" code
  code=$(curl -s -o /dev/null -w "%{http_code}" --connect-timeout 10 --max-time 15 -A 'YW-healthcheck/1.0' "$u/login" || echo 000)
  [[ "$code" == "200" ]]
}

write_url() {
  local u="$1" extra="${2:-}"
  local started; started=$(date '+%Y-%m-%d %H:%M %Z')
  cat > "$OUT" <<MSG
$u
Started: $started. Free Pinggy link lasts about 60 minutes; this script reconnects on its own, but the ADDRESS USUALLY CHANGES — always re-read this file before sending the link.
Testers: open the URL on your phone, tap "Enter site" on the Pinggy warning page (shown once), then tap Sign up and create an account with your name, email and a password.
This link only works while the box and this script are running. After a box restart, XFCE autostart brings both back (give it about a minute, then re-read this file).
$extra
MSG
  log "wrote $u $extra"
}

kill_tunnel() {
  pkill -f 'ProxyCommand=openssl s_client .*a.pinggy.io' 2>/dev/null || true
  pkill -f 'ssh .* a.pinggy.io' 2>/dev/null || true
  sleep 1
}

start_tunnel() {
  : > "$PINGGY_LOG"
  ssh -p 443 -o StrictHostKeyChecking=no -o ServerAliveInterval=30 -o ServerAliveCountMax=3 \
      -o ExitOnForwardFailure=yes \
      -o "ProxyCommand=openssl s_client -quiet -connect a.pinggy.io:443 -servername a.pinggy.io" \
      -R0:localhost:"$PORT" a.pinggy.io >> "$PINGGY_LOG" 2>&1 &
  echo $!
}

CURRENT=""
FAILS=0
log "supervisor starting (pid $$)"

while true; do
  ensure_app || { sleep 10; continue; }

  # Adopt a URL already in the file if the ssh process is up and the URL is healthy.
  if [[ -z "$CURRENT" && -f "$OUT" ]]; then
    CAND=$(head -n1 "$OUT" | awk '{print $1}')
    if [[ "$CAND" == https://*pinggy* ]] && pgrep -f 'ssh .* a.pinggy.io' >/dev/null && url_healthy "$CAND"; then
      CURRENT="$CAND"
      FAILS=0
      log "adopted healthy existing tunnel $CURRENT"
    fi
  fi

  if ! pgrep -f 'ssh .* a.pinggy.io' >/dev/null; then
    CURRENT=""
    log "starting Pinggy tunnel"
    start_tunnel >/dev/null
    # Wait for the URL to appear
    for i in $(seq 1 20); do
      sleep 1
      NEW=$(grep -oE 'https://[a-z0-9.-]+\.run\.pinggy-free\.link' "$PINGGY_LOG" | tail -1)
      if [[ -n "$NEW" ]]; then
        if url_healthy "$NEW"; then
          CURRENT="$NEW"; FAILS=0
          write_url "$CURRENT"
        else
          log "Pinggy issued $NEW but it failed the health check — retrying"
          kill_tunnel
          sleep 3
        fi
        break
      fi
    done
    if [[ -z "$CURRENT" ]]; then
      log "no healthy URL after connect; retry in 8s"
      kill_tunnel
      sleep 8
      continue
    fi
  elif [[ -n "$CURRENT" ]]; then
    if url_healthy "$CURRENT"; then
      FAILS=0
    else
      FAILS=$((FAILS + 1))
      log "health check fail $FAILS for $CURRENT"
      if [[ $FAILS -ge 2 ]]; then
        log "tearing down stale/broken tunnel"
        echo "$CURRENT  (BROKEN as of $(date '+%Y-%m-%d %H:%M %Z') — waiting for a fresh URL)" > "$OUT"
        kill_tunnel
        CURRENT=""
        FAILS=0
        sleep 3
        continue
      fi
    fi
  fi
  sleep 30
done
