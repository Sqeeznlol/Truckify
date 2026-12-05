#!/usr/bin/env bash
# Erzeugt app/data/karte-ch.json neu. Laedt dafuer die Rohdaten herunter.
# Nur noetig, wenn die Karte feiner oder anders werden soll.
set -euo pipefail
hier="$(cd "$(dirname "$0")" && pwd)"
roh="${1:-/tmp/truckify-karte-roh}"
mkdir -p "$roh"
cd "$roh"

ne=https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson
for f in ne_10m_admin_0_countries ne_10m_admin_1_states_provinces ne_10m_lakes \
         ne_10m_lakes_europe ne_10m_rivers_lake_centerlines ne_10m_rivers_europe \
         ne_10m_populated_places; do
  [ -s "$f.geojson" ] || curl -sS --max-time 180 -o "$f.geojson" "$ne/$f.geojson"
done
[ -s CH.txt ] || { curl -sS --max-time 180 -o CH.zip https://download.geonames.org/export/dump/CH.zip; unzip -o -q CH.zip; }

python3 -I "$hier/orte_bauen.py" "$roh/CH.txt" "$hier/../app/data/orte.json" "$roh/orte-karte.json"
python3 -I "$hier/karte_bauen.py" "$roh" "$hier/../app/data/karte-ch.json" "$roh/orte-karte.json"
