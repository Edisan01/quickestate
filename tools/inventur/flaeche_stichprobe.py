#!/usr/bin/env python3
"""Inventur Teil 1: Flächenanteil Vektor / Scan als Stichprobe – der Grenzen-Layer liefert keine Geometrie, daher keine Fläche je Plandokument.
Je Bezirk <n> Zufallspunkte (fester Startwert), genaue Punkt-Abfrage → geltendes Plandokument = jüngste Kundmachung am Punkt.
Aufruf: python3 tools/inventur/flaeche_stichprobe.py <punkte je bezirk> <stichtag JJJJ-MM-TT ab dem Vektor gilt>"""
import datetime, json, math, os, random, sys
sys.path.insert(0, os.path.dirname(__file__))
from hole import hole
from gfi import punkt
from shapely.geometry import shape, Point
N, STICH = int(sys.argv[1]), datetime.date.fromisoformat(sys.argv[2])
H = os.path.expanduser('~/qe_planbilder/inventur/')
s, p = hole('https://data.wien.gv.at/daten/geo?service=WFS&request=GetFeature&version=1.1.0&typeName=ogdwien:BEZIRKSGRENZEOGD&srsName=EPSG:4326&outputFormat=json', 'bezirksgrenzen')
B = sorted(((int(f['properties'].get('BEZNR') or f['properties'].get('BEZ')), f['properties'].get('NAMEK') or '', shape(f['geometry'])) for f in json.load(open(p))['features']), key=lambda x: x[0])
rnd = random.Random(20261130)


def tag(t):
    try:
        a, b, c = t.split('.'); return datetime.date(int(c), int(b), int(a))
    except Exception:
        return None


aus = []
for nr, name, g in B:
    x0, y0, x1, y1 = g.bounds; lat = (y0 + y1) / 2; km2 = g.area * 111.32 * math.cos(math.radians(lat)) * 110.574; pts = []
    while len(pts) < N:
        q = Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
        if g.contains(q): pts.append(q)
    for i, q in enumerate(pts):
        L = punkt(q.x, q.y, 'flaeche_b%02d_%d' % (nr, i)) or []
        D = sorted(((tag(x['kund']), x['nr'], x['typ_txt']) for x in L if tag(x['kund'])), reverse=True)
        aus.append({'bezirk': nr, 'name': name, 'km2': round(km2, 2), 'lon': round(q.x, 6), 'lat': round(q.y, 6), 'pd': [{'nr': n, 'kund': d.isoformat(), 'typ': t} for d, n, t in D],
                    'klasse': 'kein_pd' if not D else 'vektor' if D[0][0] >= STICH else 'scan'})
        json.dump(aus, open(H + 'flaeche_stichprobe.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    z = [a['klasse'] for a in aus if a['bezirk'] == nr]
    print('%2d %-18s %6.2f km² · vektor %d · scan %d · kein PD %d' % (nr, name, km2, z.count('vektor'), z.count('scan'), z.count('kein_pd')), flush=True)
