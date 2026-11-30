#!/usr/bin/env python3
"""Inventur Teil 1: Liste aller Plandokumente Wiens aus dem Grenzen-Layer (Kachel-Raster über ganz Wien).
Kachel 0,01° × 0,006° als ein Bildpunkt; Raster-Schritt 5 Kacheln (Fangbereich des Dienstes gemessen: mindestens ± 4 Kacheln, gerechnet mit ± 2).
Trifft eine Abfrage die Obergrenze des Dienstes (1000 Objekte), wird das gemeldet (dann fehlt etwas)."""
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from gfi import kachel
LON0, LON1, LAT0, LAT1, KW, KH, N = 16.18, 16.58, 48.117, 48.327, 0.01, 0.006, 5
alle, voll, n = {}, [], 0
i = 0
while LON0 + i * N * KW < LON1:
    j = 0
    while LAT0 + j * N * KH < LAT1:
        cx, cy = LON0 + (i * N + N / 2) * KW, LAT0 + (j * N + N / 2) * KH
        L = kachel(cx - KW / 2, cy - KH / 2, cx + KW / 2, cy + KH / 2, 'raster_%02d_%02d' % (i, j)); n += 1
        if L is None: voll.append(('FEHLER', i, j))
        else:
            if len(L) >= 1000: voll.append((len(L), i, j))
            for x in L: alle[x['oid']] = x
        j += 1
    i += 1
out = os.path.expanduser('~/qe_planbilder/inventur/roh_objekte.json')
json.dump({'abfragen': n, 'obergrenze_erreicht': voll, 'objekte': list(alle.values())}, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('Abfragen', n, '· Objekte', len(alle), '· Plandokument-Nummern', len({x['nr'] for x in alle.values()}), '· Obergrenze erreicht:', voll)
