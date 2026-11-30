#!/usr/bin/env python3
"""Inventur Plandokumente (Auftrag INVENTUR 30.11.2026): ein einziger Weg für jede Abfrage nach außen.
Jede Abfrage: Cache unter ~/qe_planbilder/cache/inventur/, eine Zeile in ~/qe_planbilder/inventur/abfragen.jsonl,
mindestens 0,6 s Pause, hartes Budget (Standard 200). Gleiche URL wird nie zweimal geholt (Cache).
Aufruf: python3 tools/inventur/hole.py <name> <url>     oder als Modul: from hole import hole
Keine adressbezogenen Werte im Werkzeug; nur erlaubte Hosts (Stadt Wien, INSPIRE-Dienst der Stadt)."""
import hashlib, json, os, re, sys, time, urllib.request, urllib.error, urllib.parse

HOME = os.path.expanduser('~/qe_planbilder')
CACHE, LOG = os.path.join(HOME, 'cache', 'inventur'), os.path.join(HOME, 'inventur', 'abfragen.jsonl')
BUDGET = int(os.environ.get('INVENTUR_BUDGET', '200'))
HOSTS = ('data.wien.gv.at', 'www.wien.gv.at', 'maps.wien.gv.at', 'haleconnect.com', 'www.data.gv.at', 'inspire.wien.gv.at')
UA = {'User-Agent': 'quickestate.at Pruefstand'}
_letzte = [0.0]


def protokoll():
    if not os.path.exists(LOG):
        return []
    return [json.loads(z) for z in open(LOG, encoding='utf-8') if z.strip()]


def hole(url, name):
    """Liefert (status, pfad). Aus dem Cache, wenn die URL schon geholt wurde."""
    host = urllib.parse.urlsplit(url).hostname or ''
    if host not in HOSTS or not url.startswith('https://'):
        raise SystemExit('Host nicht erlaubt: ' + host)
    if not re.fullmatch(r'[A-Za-z0-9_.-]{1,80}', name):
        raise SystemExit('Name nicht erlaubt')
    P = protokoll()
    for z in P:
        if z['url'] == url and os.path.exists(z['datei']):
            return z['status'], z['datei']
    if len(P) >= BUDGET:
        raise SystemExit('Budget erreicht (%d Abfragen) – Stand sichern, stoppen' % len(P))
    time.sleep(max(0.0, 0.6 - (time.time() - _letzte[0])))
    nr = len(P) + 1
    pfad = os.path.join(CACHE, '%03d_%s_%s' % (nr, name, hashlib.sha1(url.encode()).hexdigest()[:8]))
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
            status, daten = r.status, r.read()
    except urllib.error.HTTPError as e:
        status, daten = e.code, e.read()
    except Exception as e:
        status, daten = 0, str(e).encode()
    _letzte[0] = time.time()
    os.makedirs(CACHE, exist_ok=True)
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    open(pfad, 'wb').write(daten)
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(json.dumps({'nr': nr, 'zeit': time.strftime('%Y-%m-%d %H:%M:%S'), 'name': name, 'status': status, 'bytes': len(daten), 'datei': pfad, 'url': url}, ensure_ascii=False) + '\n')
    return status, pfad


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Aufruf: hole.py <name> <url>')
    s, p = hole(sys.argv[2], sys.argv[1])
    print(s, os.path.getsize(p), p, '· Abfragen bisher:', len(protokoll()))
