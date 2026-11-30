#!/usr/bin/env python3
"""Inventur Teil 2: INSPIRE „Planned Land Use Wien“ (plu:ZoningElement) mit den Grundstücken einer Probe verschneiden.
Aufruf: python3 tools/inventur/inspire_probe.py <probe.json> <kataster-ordner>   (probe.json: {"kg": …, "adressen": {Adresse: [GNR, …]}})
Ausgabe: je Adresse die INSPIRE-Flächen im Grundstück (m², Nutzung, Plan, Stand) als JSON + Tabelle."""
import glob, json, math, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from hole import hole
from shapely.geometry import Polygon
from shapely.ops import unary_union

WFS = 'https://haleconnect.com/ows/services/org.670.cef1b160-b090-4f95-8af8-755dfdef015b_wfs'
probe, kat = json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2]


def ringe(roh):
    P = []
    for poly in roh:
        R = []
        for r in poly:
            x, y, pts = r[0], r[1], []
            pts.append((x, y))
            for i in range(2, len(r), 2):
                x += r[i]; y += r[i + 1]; pts.append((x, y))
            R.append([(a / 1e7, b / 1e7) for a, b in pts])
        P.append(Polygon(R[0], R[1:]))
    return unary_union(P)


G = {}
gesucht = {g for L in probe['adressen'].values() for g in L}
for f in glob.glob(os.path.join(kat, '16', '*.json')):
    for kg, gnr, fl, roh in json.load(open(f)):
        if kg == probe['kg'] and gnr in gesucht and gnr not in G: G[gnr] = ringe(roh)
fehlt = gesucht - set(G)
if fehlt: print('nicht im lokalen Kataster:', sorted(fehlt))
alle = unary_union(list(G.values())); x0, y0, x1, y1 = alle.bounds
url = WFS + '?service=WFS&version=2.0.0&request=GetFeature&typeNames=plu:ZoningElement&count=300&bbox=%.6f,%.6f,%.6f,%.6f,urn:ogc:def:crs:EPSG::4326' % (y0 - 0.0002, x0 - 0.0003, y1 + 0.0002, x1 + 0.0003)
s, p = hole(url, 'inspire_zoning_probe')
t = open(p, encoding='utf-8', errors='replace').read()
print('Status', s, '· Bytes', len(t), '· numberReturned', (re.search(r'numberReturned="(\d+)"', t) or [0, '?'])[1], '· srs', sorted(set(re.findall(r'srsName="([^"]+)"', t)))[:3])
lat0 = (y0 + y1) / 2; mx, my = 111320 * math.cos(math.radians(lat0)), 110574
qm = lambda g: g.area * mx * my
E = []
for m in re.finditer(r'<plu:ZoningElement\b.*?</plu:ZoningElement>', t, re.S):
    b = m.group(0)
    f = lambda tag: [re.sub(r'<[^>]+>', ' ', v).strip() for v in re.findall(r'<plu:%s\b[^>]*?(?:/>|>(.*?)</plu:%s>)' % (tag, tag), b, re.S)]
    href = lambda tag: re.findall(r'<plu:%s\b[^>]*xlink:href="([^"]*)"' % tag, b)
    titel = lambda tag: re.findall(r'<plu:%s\b[^>]*xlink:title="([^"]*)"' % tag, b)
    polys = []
    for pm in re.finditer(r'<gml:Polygon\b.*?</gml:Polygon>', b, re.S):
        rs = [[float(v) for v in r.split()] for r in re.findall(r'<gml:posList[^>]*>(.*?)</gml:posList>', pm.group(0), re.S)]
        rg = [[(r[i + 1], r[i]) for i in range(0, len(r) - 1, 2)] for r in rs]   # EPSG:4326 in GML = Breite, Länge
        if rg and len(rg[0]) >= 4: polys.append(Polygon(rg[0], rg[1:]))
    if not polys: continue
    E.append({'id': (re.search(r'<base:localId>(.*?)<', b) or [0, ''])[1], 'hilucs': [h.rsplit('/', 1)[-1] for h in href('hilucsLandUse')], 'hilucs_titel': titel('hilucsLandUse'),
              'spezifisch': [h.rsplit('/', 1)[-1] for h in href('specificLandUse')] or f('specificLandUse'), 'spezifisch_titel': titel('specificLandUse'), 'natur': [h.rsplit('/', 1)[-1] for h in href('regulationNature')],
              'beginn': (f('beginLifespanVersion') or [''])[0][:10], 'plan': href('plan')[:1], 'dok': href('officialDocument')[:1], 'schritt': [h.rsplit('/', 1)[-1] for h in href('processStepGeneral')], 'geo': unary_union(polys).buffer(0),
              'weitere_felder': sorted(set(re.findall(r'<plu:(\w+)', b)) - {'ZoningElement', 'inspireId', 'geometry', 'hilucsLandUse', 'hilucsPresence', 'specificLandUse', 'specificPresence', 'regulationNature', 'beginLifespanVersion', 'plan', 'officialDocument', 'processStepGeneral', 'backgroundMap'})})
print('ZoningElement gelesen:', len(E), '· weitere Felder:', sorted({w for e in E for w in e['weitere_felder']}))
aus = {}
for a, L in probe['adressen'].items():
    g = unary_union([G[x] for x in L if x in G]); zeilen = []
    for e in E:
        s_ = e['geo'].intersection(g)
        if qm(s_) >= 1: zeilen.append({'m2': round(qm(s_), 1), 'm2_element': round(qm(e['geo'])), 'hilucs': e['hilucs'], 'spezifisch': e['spezifisch'], 'spezifisch_titel': e['spezifisch_titel'], 'natur': e['natur'], 'beginn': e['beginn'], 'id': e['id'], 'plan': e['plan'], 'dok': e['dok']})
    aus[a] = {'grundstueck_m2': round(qm(g), 1), 'inspire': sorted(zeilen, key=lambda z: -z['m2'])}
    print('#####', a, L, round(qm(g), 1), 'm²')
    for z in aus[a]['inspire']: print('    %7.1f m² | HILUCS %s | spezifisch %s %s | Natur %s | seit %s | Element %s m² | %s' % (z['m2'], ','.join(z['hilucs']), ','.join(z['spezifisch']), z['spezifisch_titel'], ','.join(z['natur']), z['beginn'], z['m2_element'], z['id']))
json.dump(aus, open(os.path.expanduser('~/qe_planbilder/inventur/inspire_probe.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
