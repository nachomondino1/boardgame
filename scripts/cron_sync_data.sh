#!/bin/bash
# Wrapper para el LaunchAgent (~/Library/LaunchAgents/com.nachomondino.boardgame-sync.plist):
# corre sync_data.sh --mensual (todo BGG + Cazagangas, ~2,5-3 h) una vez por mes, pero no depende de que la Mac esté
# prendida justo el día 1 — launchd dispara este script en el horario
# programado Y en cada login/wake (RunAtLoad), y acá se chequea si ya pasó
# ~1 mes desde la última corrida real antes de hacer algo. Así, si la Mac
# estuvo apagada el día 1, la corrida pendiente sale apenas la prendés de
# nuevo, en vez de perderse en silencio hasta el mes siguiente.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# ~/cronjobs/<job>/: carpeta dedicada para todo lo de cronjobs locales en
# esta máquina (binario compilado, estado, log) — separado del repo
# porque son artefactos de esta Mac puntual, no del proyecto.
STATE_DIR="$HOME/cronjobs/boardgame-sync"
STATE_FILE="$STATE_DIR/last_run"
LOG_FILE="$STATE_DIR/sync.log"
MIN_DAYS_BETWEEN_RUNS=25
# Aviso por Telegram al terminar (bien o mal). El token vive en este archivo, fuera del repo y solo legible por mí
# (chmod 600), con dos líneas: TELEGRAM_BOT_TOKEN=... y TELEGRAM_CHAT_ID=... Si no existe, no se avisa y queda en el log.
TELEGRAM_ENV="$STATE_DIR/telegram.env"

mkdir -p "$STATE_DIR"

avisar() {
  if [ ! -f "$TELEGRAM_ENV" ]; then
    echo "$(date '+%Y-%m-%d %H:%M:%S') sin $TELEGRAM_ENV: no se manda el aviso por Telegram." >> "$LOG_FILE"
    return 0
  fi
  # Subshell para no ensuciar el entorno; un fallo del aviso nunca debe cambiar el resultado del sync (set -e).
  ( . "$TELEGRAM_ENV"
    curl -sS --fail -m 20 -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
      --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
      --data-urlencode "text=$1" > /dev/null ) >> "$LOG_FILE" 2>&1 \
    || echo "$(date '+%Y-%m-%d %H:%M:%S') no se pudo mandar el aviso por Telegram." >> "$LOG_FILE"
}

now_epoch=$(date +%s)
if [ -f "$STATE_FILE" ]; then
  last_epoch=$(cat "$STATE_FILE")
  days_since=$(( (now_epoch - last_epoch) / 86400 ))
  if [ "$days_since" -lt "$MIN_DAYS_BETWEEN_RUNS" ]; then
    echo "$(date '+%Y-%m-%d %H:%M:%S') skip: corrió hace $days_since día(s), todavía no toca." >> "$LOG_FILE"
    exit 0
  fi
fi

echo "$(date '+%Y-%m-%d %H:%M:%S') == corriendo sync_data.sh ==" >> "$LOG_FILE"
cd "$REPO_DIR"
# PATH explícito: launchd no hereda el shell interactivo (sin Homebrew en PATH por default)
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
# --mensual: todo BGG + resumen + Cazagangas (~2,5-3 h); caffeinate -i evita que la Mac se duerma por inactividad mientras corre.
if caffeinate -i ./sync_data.sh --mensual >> "$LOG_FILE" 2>&1; then
  echo "$now_epoch" > "$STATE_FILE"
  echo "$(date '+%Y-%m-%d %H:%M:%S') == listo ==" >> "$LOG_FILE"
  avisar "✅ boardgame-sync (Mac): la actualización mensual terminó bien."
else
  echo "$(date '+%Y-%m-%d %H:%M:%S') == FALLÓ, ver log arriba — no se actualiza last_run, reintenta en el próximo disparo ==" >> "$LOG_FILE"
  avisar "❌ boardgame-sync (Mac): falló la actualización mensual. Reintenta en el próximo login. Detalle en ~/cronjobs/boardgame-sync/sync.log"
fi
