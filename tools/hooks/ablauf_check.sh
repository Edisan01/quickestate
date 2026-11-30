#!/bin/bash
# Ablauf-Wächter (Eduard 30.11.2026, M30/L5): Terminal darf nicht "fertig" melden,
# wenn Rechner-Code geändert wurde, aber Bericht + Regel-Warteschlange nicht nachgezogen sind.
IN=$(cat)
echo "$IN" | grep -q '"stop_hook_active": *true' && exit 0
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; QP="$HOME/qe_planbilder"
neu=0; for f in maske.js start.js start.css index.html daten tools/rechner; do
  [ -e "$REPO/$f" ] && [ -n "$(find "$REPO/$f" -mmin -240 -type f 2>/dev/null | head -1)" ] && neu=1; done
[ $neu = 0 ] && exit 0
mt(){ if [ "$(uname)" = Darwin ]; then stat -f %m "$1" 2>/dev/null || echo 0; else stat -c %Y "$1" 2>/dev/null || echo 0; fi; }
code=0; while IFS= read -r f; do t=$(mt "$f"); [ "$t" -gt "$code" ] && code=$t; done < <(find "$REPO/maske.js" "$REPO/start.js" "$REPO/start.css" "$REPO/index.html" "$REPO/daten" "$REPO/tools/rechner" -type f -mmin -240 2>/dev/null)
fehlt=""
for d in stand_rechner.md REGELN_OFFEN.md; do
  t=$(mt "$QP/$d"); [ "$t" -lt "$code" ] && fehlt="$fehlt $d"; done
grep -q "Regel-Check" "$QP/stand_rechner.md" 2>/dev/null || fehlt="$fehlt Regel-Check-Tabelle"
if [ -n "$fehlt" ]; then
  echo "ABLAUF NICHT FERTIG (CLAUDE.md Pflicht-Ablauf, L5/M30): Rechner-Code geändert, aber nicht nachgezogen:$fehlt. Bericht mit Regel-Check-Tabelle in ~/qe_planbilder/stand_rechner.md, L5-Status + neue Vorschläge (ohne Nummer, M15) in ~/qe_planbilder/REGELN_OFFEN.md eintragen, dann erst fertig melden." >&2
  exit 2; fi
exit 0
