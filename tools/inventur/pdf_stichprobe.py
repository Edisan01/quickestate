#!/usr/bin/env python3
"""Inventur Teil 1: Stichprobe am Plan-PDF (R62) – Typ je Plandokument, gleichmäßig über das Kundmachungsdatum verteilt.
Aufruf: python3 tools/inventur/pdf_stichprobe.py <von JJJJ-MM-TT> <bis JJJJ-MM-TT> <anzahl> <kennung>"""
import datetime, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from hole import hole
from pdtyp import pd_typ
H = os.path.expanduser('~/qe_planbilder/inventur/')
von, bis, n, kenn = datetime.date.fromisoformat(sys.argv[1]), datetime.date.fromisoformat(sys.argv[2]), int(sys.argv[3]), sys.argv[4]


def tag(s):
    try:
        t, m, j = s.split('.'); return datetime.date(int(j), int(m), int(t))
    except Exception:
        return None


R = json.load(open(H + 'roh_objekte.json'))['objekte']
PD = {}
for x in R:
    d = tag(x['kund'])
    if d and x['nr'].isdigit() and x['typ'] == '10' and von <= d <= bis: PD[x['nr']] = d
L = sorted(PD.items(), key=lambda kv: (kv[1], kv[0]))
wahl = [L[round(i * (len(L) - 1) / max(n - 1, 1))] for i in range(min(n, len(L)))]
aus = H + 'pdf_stichprobe.json'
alt = json.load(open(aus)) if os.path.exists(aus) else {}
for nr, d in dict(wahl).items():
    if nr in alt: continue
    s, p = hole('https://www.wien.gv.at/BauplatzWebservice/public/GetPlanDok.aspx?pnr=%s&planDpi=0&isPlan=true' % nr, 'plan_%s_%s' % (kenn, nr))
    t = pd_typ(p) if s == 200 else {'typ': 'http_%s' % s}
    alt[nr] = {'kund': d.isoformat(), 'bytes': os.path.getsize(p), **t}
    json.dump(alt, open(aus, 'w'), indent=0, sort_keys=True)
    print(nr, d, t.get('typ'), 'rote Wege', t.get('rote_wege'), 'Wörter', t.get('woerter'), 'Bilder', t.get('bilder'), os.path.getsize(p), flush=True)
