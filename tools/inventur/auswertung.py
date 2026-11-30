#!/usr/bin/env python3
"""Inventur Teil 1: aus den Roh-Objekten, der PDF-Stichprobe und der Flächen-Stichprobe die Liste plandokumente.json und die Zählung bauen (keine Abfrage).
Aufruf: python3 tools/inventur/auswertung.py <vektor ab JJJJ-MM-TT> <scan bis JJJJ-MM-TT>"""
import collections, datetime, json, os, sys
H = os.path.expanduser('~/qe_planbilder/inventur/')
AB, BIS = datetime.date.fromisoformat(sys.argv[1]), datetime.date.fromisoformat(sys.argv[2])
R = json.load(open(H + 'roh_objekte.json'))['objekte']; S = json.load(open(H + 'pdf_stichprobe.json')); F = json.load(open(H + 'flaeche_stichprobe.json'))


def tag(t):
    try:
        a, b, c = t.split('.'); return datetime.date(int(c), int(b), int(a))
    except Exception:
        return None


PD = collections.defaultdict(list)
for x in R: PD[x['nr']].append(x)
L = []
for nr, O in sorted(PD.items()):
    D = sorted({tag(o['kund']) for o in O if tag(o['kund'])}); d = D[-1] if D else None
    nach_datum = None if not d else 'vektor' if d >= AB else 'scan' if d <= BIS else 'unklar'
    am_pdf = S.get(nr, {}).get('typ')
    L.append({'nr': nr, 'objekte': len(O), 'art': sorted({o['typ_txt'] for o in O}), 'kundmachung': [x.isoformat() for x in D], 'typ_nach_datum': nach_datum, 'typ_am_pdf': am_pdf,
              'typ': am_pdf if am_pdf in ('vektor', 'scan') else nach_datum, 'beleg': 'am PDF geprüft (R62)' if am_pdf in ('vektor', 'scan') else 'nach Kundmachungsdatum, nicht am PDF geprüft', 'bezirk': None, 'flaeche_m2': None})
z = collections.Counter(x['typ'] for x in L); zj = collections.Counter(); 
for x in L: zj[(x['kundmachung'][-1][:4] if x['kundmachung'] else 'ohne', x['typ'])] += 1
stich = collections.Counter((('alt' if v['kund'] <= BIS.isoformat() else 'neu'), v['typ']) for v in S.values())
# Flächen-Stichprobe: je Bezirk gleich viele Punkte → mit der Bezirksfläche gewichten
B = collections.defaultdict(lambda: {'vektor': 0, 'scan': 0, 'kein_pd': 0, 'km2': 0, 'name': ''})
for p in F: B[p['bezirk']][p['klasse']] += 1; B[p['bezirk']]['km2'] = p['km2']; B[p['bezirk']]['name'] = p['name']
ges = sum(b['km2'] for b in B.values()); gv = sum(b['km2'] * b['vektor'] / (b['vektor'] + b['scan'] + b['kein_pd']) for b in B.values()); gs = sum(b['km2'] * b['scan'] / (b['vektor'] + b['scan'] + b['kein_pd']) for b in B.values())
zus = {'stand': datetime.date.today().isoformat(), 'quelle': 'WMS GetFeatureInfo SCHNITTMUSTEROGD (Plandokumentsgrenzen), data.wien.gv.at', 'regel': {'vektor_ab_kundmachung': AB.isoformat(), 'scan_bis_kundmachung': BIS.isoformat()},
       'objekte': len(R), 'plandokumente': len(L), 'anzahl': dict(z), 'anzahl_je_jahr': {k: {t: zj[(k, t)] for t in ('scan', 'unklar', 'vektor') if zj[(k, t)]} for k in sorted({a for a, _ in zj})},
       'pdf_stichprobe': {'geprueft': len(S), 'alt_bis_stichtag': {t: stich[('alt', t)] for t in ('scan', 'vektor', 'unklar') if stich[('alt', t)]}, 'neu_ab_stichtag': {t: stich[('neu', t)] for t in ('scan', 'vektor', 'unklar') if stich[('neu', t)]}},
       'flaeche_stichprobe': {'punkte': len(F), 'ungewichtet': dict(collections.Counter(p['klasse'] for p in F)), 'km2_wien': round(ges, 1), 'anteil_vektor_gewichtet': round(gv / ges, 3), 'anteil_scan_gewichtet': round(gs / ges, 3),
                              'je_bezirk': {str(k): {'name': b['name'], 'km2': b['km2'], 'vektor': b['vektor'], 'scan': b['scan'], 'kein_pd': b['kein_pd']} for k, b in sorted(B.items())}},
       'nicht_verfuegbar': 'Fläche und Bezirk je Plandokument: der Grenzen-Layer liefert über GetFeatureInfo keine Geometrie (SHAPE.AREA = 0), WFS „Feature type unknown“'}
json.dump({'zusammenfassung': zus, 'plandokumente': L}, open(H + 'plandokumente.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(json.dumps({k: v for k, v in zus.items() if k not in ('anzahl_je_jahr',)}, ensure_ascii=False, indent=1)[:2600])
print('je Jahr:', ' · '.join(k + ' ' + '/'.join('%s %d' % (t[0], n) for t, n in v.items()) for k, v in zus['anzahl_je_jahr'].items()))
fen = [x for x in L if x['typ'] == 'unklar']; print('unklar (Kundmachung zwischen den Stichtagen):', [(x['nr'], x['kundmachung']) for x in fen][:12])
print('mit Zusatz E/K:', sum(1 for x in L if not x['nr'].isdigit()), '· Abänderung:', sum(1 for x in L if 'Abänderung' in x['art']), '· mehrere Kundmachungsdaten:', sum(1 for x in L if len(x['kundmachung']) > 1))
