#!/data/data/com.termux/files/usr/bin/bash
# CreatorPilot Android Phone Gallery Auto-Sync (Termux)
# Watches /sdcard/DCIM/Camera & /sdcard/Pictures/Screenshots and uploads new photos/videos
# to /api/gallery/phone-sync with original capture timestamps and SHA-256 deduplication.

set -euo pipefail

SYNC_URL="${CREATORPILOT_SYNC_URL:-}"
SYNC_TOKEN="${CREATORPILOT_SYNC_TOKEN:-}"
WATCH_DIRS="${CREATORPILOT_WATCH_DIRS:-/sdcard/DCIM/Camera:/sdcard/Pictures/Screenshots}"
STATE_FILE="${HOME}/.creatorpilot_synced"
INTERVAL_SEC="${CREATORPILOT_INTERVAL_SEC:-30}"
MODE="once"
LIMIT="20"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --watch) MODE="watch"; shift ;;
    --once) MODE="once"; shift ;;
    --limit) LIMIT="${2:-20}"; shift 2 ;;
    *) echo "Unknown arg: $1"; exit 1 ;;
  esac
done

if [[ -z "$SYNC_URL" || -z "$SYNC_TOKEN" ]]; then
  echo "Missing CREATORPILOT_SYNC_URL or CREATORPILOT_SYNC_TOKEN."
  echo "Run 'npx tsx scripts/generate-phone-sync-token.ts' on your PC to get them."
  exit 1
fi

touch "$STATE_FILE"

sync_pass() {
  local uploaded=0
  local skipped=0

  IFS=':' read -ra DIRS <<< "$WATCH_DIRS"
  local existing_dirs=()
  for d in "${DIRS[@]}"; do
    [[ -d "$d" ]] && existing_dirs+=("$d")
  done

  if [[ ${#existing_dirs[@]} -eq 0 ]]; then
    echo "[sync] No watch directories found. Did you run 'termux-setup-storage'?"
    return 1
  fi

  # Find newest media files first (jpg/jpeg/png/webp/heic/mp4/mov)
  while IFS= read -r entry; do
    [[ -z "$entry" ]] && continue
    local mtime="${entry%% *}"
    local filepath="${entry#* }"
    local key="${filepath}|${mtime}"

    if grep -Fxq "$key" "$STATE_FILE"; then
      continue
    fi

    local filename
    filename="$(basename "$filepath")"
    echo "[sync] Uploading: $filename"

    local http_code
    http_code=$(curl -sS -o /tmp/cp_sync_resp.json -w "%{http_code}" \
      -X POST "$SYNC_URL" \
      -H "Authorization: Bearer $SYNC_TOKEN" \
      -H "X-Captured-At: ${mtime%%.*}" \
      -F "file=@${filepath}" || echo "000")

    if [[ "$http_code" == "200" || "$http_code" == "201" ]]; then
      echo "$key" >> "$STATE_FILE"
      uploaded=$((uploaded + 1))
      echo "[sync] OK ($http_code): $filename"
    else
      echo "[sync] FAILED ($http_code) for $filename: $(cat /tmp/cp_sync_resp.json 2>/dev/null || true)"
      skipped=$((skipped + 1))
    fi
  done < <(
    find "${existing_dirs[@]}" -maxdepth 2 -type f \
      \( -iname "*.jpg" -o -iname "*.jpeg" -o -iname "*.png" -o -iname "*.webp" -o -iname "*.heic" -o -iname "*.mp4" -o -iname "*.mov" \) \
      -printf "%T@ %p\n" 2>/dev/null \
      | sort -rn \
      | head -n "$LIMIT"
  )

  if [[ $uploaded -gt 0 || $skipped -gt 0 ]]; then
    echo "[sync] Pass complete: +${uploaded} uploaded, ${skipped} failed."
  fi
}

echo "[sync] Target: $SYNC_URL"
echo "[sync] Watching: $WATCH_DIRS (limit=$LIMIT, mode=$MODE)"

if [[ "$MODE" == "watch" ]]; then
  command -v termux-wake-lock >/dev/null 2>&1 && termux-wake-lock || true
  while true; do
    sync_pass || true
    sleep "$INTERVAL_SEC"
  done
else
  sync_pass
fi
