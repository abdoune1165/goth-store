#!/usr/bin/env bash
set -euo pipefail

# Packages a built PS5 React dist/<TITLE_ID> directory into an exFAT image for ShadowMount+.
# Usage: ./scripts/make-exfat.sh <source-dir> <output.exfat> [VOLUME_LABEL]

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <source-dir> <output.exfat> [LABEL]" >&2
  exit 1
fi

SRC_DIR="$(realpath "$1")"
OUT_IMG="$(realpath -m "$2")"
LABEL="${3:-DIRECTBREW}"

if [[ ! -d "$SRC_DIR" ]]; then
  echo "Source directory not found: $SRC_DIR" >&2
  exit 1
fi

BYTES="$(du -sb "$SRC_DIR" | awk '{print $1}')"
# Add generous exFAT metadata + alignment slack (minimum 64 MiB).
SIZE_MB=$(( (BYTES / 1048576) + 32 ))
if (( SIZE_MB < 64 )); then
  SIZE_MB=64
fi

if [[ "$(id -u)" -ne 0 ]] || ! command -v mount >/dev/null 2>&1; then
  echo "ERROR: Populating an exFAT image via loop mount requires root (e.g. sudo ./scripts/make-exfat.sh ...)." >&2
  echo "On macOS or Windows, create a 64K-cluster exFAT image and copy $SRC_DIR into it." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT_IMG")"
rm -f "$OUT_IMG"
truncate -s "${SIZE_MB}M" "$OUT_IMG"
mkfs.exfat -L "$LABEL" -c 64K "$OUT_IMG"

MNT="$(mktemp -d)"
trap 'umount "$MNT" 2>/dev/null || true; rmdir "$MNT" 2>/dev/null || true' EXIT
mount -o loop "$OUT_IMG" "$MNT"
cp -a "$SRC_DIR"/. "$MNT"/
sync
echo "Created $OUT_IMG (${SIZE_MB} MiB, label=$LABEL)"
