#!/usr/bin/env python3
"""Leistungs- und Hänger-Messung der Seite (FIX15 Teil 0): Chromium mit Leistungsaufzeichnung.
Je Adresse: Zeit bis Ergebnis, lange Aufgaben (> 50 ms) mit der Funktion, die darin am längsten lief (CPU-Profil), Speicher, Abrufe (Anzahl, doppelte, Dauer der Stadt-Abrufe), Konsole.
Ablauf „bedienen“: Fenster groß/klein (Vollbild an/aus) 3×, danach neue Adresse über das Formular, 5× Adresse wechseln, „Andere Adresse“, Zurück-Taste – nach jedem Schritt Probe, ob die Seite reagiert.
Aufruf: python3 tools/rechner/leistung.py <basis> <ausgabe.json> [--har datei[,datei]] [--nur "A,B"] [--ohne-bedienen]
basis = https://quickestate.at oder http://127.0.0.1:<port>. Adressen aus tools/rechner/live_adressen.json. Aufnahme (HAR) nur gegen lokal."""
import base64, json, os, re, signal, sys, time, urllib.parse
from playwright.sync_api import sync_playwright

basis, ausgabe = sys.argv[1].rstrip('/'), sys.argv[2]
if not re.fullmatch(r'https://quickestate\.at|http://127\.0\.0\.1:\d{2,5}', basis): raise SystemExit('Basis nicht erlaubt')
arg = lambda k: (sys.argv[sys.argv.index(k) + 1] if k in sys.argv else '')
ADR = re.compile(r'^[A-Za-zÄÖÜäöüß0-9 .,/-]{3,80}$')
hier = os.path.dirname(os.path.abspath(__file__))
adressen = [a['adresse'] for a in json.load(open(os.path.join(hier, 'live_adressen.json'), encoding='utf-8'))['adressen']]
nur = [x.strip() for x in arg('--nur').split(',') if ADR.match(x.strip())]
if nur: adressen = [a for a in adressen if a in nur]
hars = [f for f in arg('--har').split(',') if f and os.path.exists(f)] if basis.startswith('http://127.0.0.1') else []
EIGEN = urllib.parse.urlsplit(basis).netloc

# Hartes Zeitlimit je Schritt (FIX17B, 04.12.2026): hängt eine Seite, beendet sich das Skript samt Browser – nichts läuft weiter.
LIMIT_S = 60
os.setpgrp()
def _zeitlimit(*_):
    print('ZEITLIMIT %d s – abgebrochen, Browser beendet' % LIMIT_S, flush=True)
    try: os.killpg(os.getpgrp(), signal.SIGTERM)
    except Exception: pass
    os._exit(3)
signal.signal(signal.SIGALRM, _zeitlimit)
wache = lambda: signal.alarm(LIMIT_S)


def wiedergabe(ctx, dateien):
    """Schnelle Wiedergabe: Aufnahmen einmal lesen (URL → Antwort), dann je Abruf ein Griff in die Tabelle (vorher ging jeder Abruf durch bis zu 160 MB Aufnahme).
    Gleiche URL (GET) → aufgenommene Antwort, spätere Aufnahme gewinnt, nicht Aufgenommenes wird abgebrochen (keine Stadt-Abfrage)."""
    A = {}
    for f in dateien:
        for e in json.load(open(f, encoding='utf-8'))['log']['entries']:
            q, r = e['request'], e['response']; c = r.get('content', {})
            if q['method'] != 'GET' or not q['url'].startswith('https://') or r.get('status', 0) <= 0 or c.get('text') is None: continue
            kopf = {h['name'].lower(): h['value'] for h in r.get('headers', []) if h['name'].lower() in ('content-type', 'access-control-allow-origin')}; kopf.setdefault('access-control-allow-origin', '*')
            A[q['url']] = (r['status'], kopf, base64.b64decode(c['text']) if c.get('encoding') == 'base64' else c['text'].encode('utf-8'))
    def h(route):
        a = A.get(route.request.url) if route.request.method == 'GET' else None
        if a is None: route.abort()
        else: route.fulfill(status=a[0], headers=a[1], body=a[2])
    ctx.route(re.compile(r'^https://'), h)

INIT = """window.__lt = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push({ s: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true }); } catch (e) {}"""
FERTIG = """() => { const m = document.getElementById('resMaske'), b = document.querySelector('#resBsp iframe'), bs = document.getElementById('resBsp'); let f = false;
  if (b && bs && !bs.hidden) { try { f = !!b.contentDocument.querySelector('.qm-top'); } catch (e) {} }
  if (m && !m.hidden) f = f || !!document.querySelector('#resPreis .qm-top, #resMaske .qm-top') || /keine Rechnung|nicht gelesen|nicht gefunden|wird nicht gerechnet|nicht möglich/.test(m.textContent);
  return f; }"""


def profil_auswerten(prof, t0_us):
    """CPU-Profil → je Funktion Eigenzeit; und Zugriff „welche Funktion lief im Fenster [a, b] am längsten“."""
    nodes = {n['id']: n for n in prof['nodes']}; ts, t = [], prof['startTime']
    for d in prof.get('timeDeltas', []): t += d; ts.append(t)
    smp = prof.get('samples', []); name = lambda n: '%s (%s:%s)' % (n['callFrame']['functionName'] or '(anonym)', (n['callFrame']['url'] or '').split('/')[-1].split('?')[0] or '(Browser)', n['callFrame']['lineNumber'] + 1)
    ges = {}
    for i, s in enumerate(smp):
        dt = (ts[i + 1] - ts[i]) if i + 1 < len(ts) else 0; k = name(nodes[s]); ges[k] = ges.get(k, 0) + dt
    def fenster(a_ms, b_ms):
        z = {}
        for i, s in enumerate(smp):
            if i + 1 >= len(ts): break
            tm = (ts[i] - t0_us) / 1000
            if a_ms <= tm <= b_ms:
                k = name(nodes[s]); z[k] = z.get(k, 0) + (ts[i + 1] - ts[i])
        return sorted(((v / 1000, k) for k, v in z.items() if not k.startswith(('(idle)', '(program)', '(garbage'))), reverse=True)[:3]
    top = sorted(((v / 1000, k) for k, v in ges.items() if not k.startswith(('(idle)', '(program)'))), reverse=True)[:12]
    return top, fenster


def seite(ctx):
    pg = ctx.new_page(); pg.add_init_script(INIT); log = {'fehler': [], 'req': []}
    pg.on('console', lambda m: log['fehler'].append(m.text[:160]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: log['fehler'].append('pageerror: ' + str(e)[:200]))
    pg.on('requestfinished', lambda r: log['req'].append((r.url, r.timing.get('responseEnd', -1), r.timing.get('startTime', 0))))
    pg.on('requestfailed', lambda r: log['fehler'].append('Abruf fehlgeschlagen: ' + r.url[:120]))
    return pg, log


def lebt(pg):
    """Reagiert die Seite? Zeit für einen Durchlauf der Ereignisschleife + ein Bild."""
    t = time.time()
    try: pg.evaluate("() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))")
    except Exception as e: return {'ok': False, 'ms': None, 'fehler': str(e)[:100]}
    return {'ok': True, 'ms': round((time.time() - t) * 1000)}


def warte_ergebnis(pg, grenze=40):
    t = time.time()
    while time.time() - t < grenze:
        try:
            if pg.evaluate(FERTIG): return round((time.time() - t) * 1000)
        except Exception: pass
        pg.wait_for_timeout(100)
    return None


aus = {'basis': basis, 'zeit': time.strftime('%Y-%m-%d %H:%M'), 'aufnahme': [os.path.basename(h) for h in hars], 'adressen': [], 'bedienen': []}
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 800})
    if hars: wiedergabe(ctx, hars)
    for a in adressen:
        wache(); pg, log = seite(ctx); cdp = ctx.new_cdp_session(pg); cdp.send('Profiler.enable'); cdp.send('Profiler.setSamplingInterval', {'interval': 500}); cdp.send('Profiler.start')
        t0 = time.time(); pg.goto(basis + '/?adresse=' + urllib.parse.quote(a), wait_until='domcontentloaded'); erg = warte_ergebnis(pg); t_erg = round((time.time() - t0) * 1000) if erg is not None else None
        pg.wait_for_timeout(1500); prof = cdp.send('Profiler.stop')['profile']
        nav_us = pg.evaluate('() => performance.timeOrigin') * 1000; lt = pg.evaluate('() => window.__lt || []')
        top, fenster = profil_auswerten(prof, prof['startTime'])
        # Zuordnung der langen Aufgaben: Profil-Zeit und Seiten-Zeit über den Start der Navigation angleichen (beides monotone Uhr des Browsers ist nicht gleich → über Abstand zum Profil-Ende)
        ende_ms = pg.evaluate('() => performance.now()'); prof_ms = (prof['endTime'] - prof['startTime']) / 1000; versatz = prof_ms - ende_ms
        lang = [{'start_ms': round(x['s']), 'dauer_ms': round(x['d']), 'funktion': [('%d ms %s' % (v, k)) for v, k in fenster(x['s'] + versatz, x['s'] + x['d'] + versatz)]} for x in lt if x['d'] >= 50]
        heap = cdp.send('Runtime.getHeapUsage'); ext = [(u, e) for u, e, s in log['req'] if urllib.parse.urlsplit(u).netloc not in (EIGEN, '')]
        urls = [u for u, e, s in log['req']]; dopp = sorted({u[:140] for u in urls if urls.count(u) > 1 and 'wmts' not in u})
        aus['adressen'].append({'adresse': a, 'ergebnis_ms': t_erg, 'lange_aufgaben': sorted(lang, key=lambda x: -x['dauer_ms'])[:8], 'laengste_ms': max([x['dauer_ms'] for x in lang] or [0]), 'summe_lang_ms': sum(x['dauer_ms'] for x in lang),
                                'heap_mb': round(heap['usedSize'] / 1e6, 1), 'abrufe': len(urls), 'abrufe_stadt': len(ext), 'stadt_abruf_max_ms': round(max([e for u, e in ext if e and e > 0] or [0])), 'doppelt': dopp[:8], 'fehler': log['fehler'][:5], 'cpu_top': ['%d ms %s' % (v, k) for v, k in top[:6]], 'lebt': lebt(pg)})
        z = aus['adressen'][-1]; print('%-22s Ergebnis %s ms · längste Aufgabe %d ms · Summe lang %d ms · Heap %s MB · Abrufe %d (Stadt %d, längster %d ms) · doppelt %d · Fehler %d' % (a, z['ergebnis_ms'], z['laengste_ms'], z['summe_lang_ms'], z['heap_mb'], z['abrufe'], z['abrufe_stadt'], z['stadt_abruf_max_ms'], len(dopp), len(log['fehler'])), flush=True)
        pg.close(); json.dump(aus, open(ausgabe, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        if not hars: time.sleep(1)
    if '--ohne-bedienen' not in sys.argv and len(adressen) >= 2:
        wache(); pg, log = seite(ctx); cdp = ctx.new_cdp_session(pg); schritt = lambda name, extra=None: (wache(), aus['bedienen'].append({'schritt': name, **lebt(pg), 'lange_ms': max([round(x['d']) for x in pg.evaluate('() => { const l = window.__lt || []; window.__lt = []; return l; }')] or [0]), 'fehler': log['fehler'][:], **(extra or {})}), log['fehler'].clear(), print('  bedienen:', json.dumps(aus['bedienen'][-1], ensure_ascii=False)[:230], flush=True))
        pg.goto(basis + '/?adresse=' + urllib.parse.quote(adressen[0]), wait_until='domcontentloaded'); schritt('Start ' + adressen[0], {'ergebnis_ms': warte_ergebnis(pg)})
        for i in range(3):
            pg.set_viewport_size({'width': 2560, 'height': 1440}); pg.wait_for_timeout(700); schritt('Vollbild an %d' % (i + 1), {'karte_passt': pg.evaluate("() => { const m = document.getElementById('resMap'), v = (document.getElementById('resOv').getAttribute('viewBox') || '').split(' ')[2]; return !m.clientWidth || Math.abs(m.clientWidth - (+v)) <= 2; }")})
            pg.set_viewport_size({'width': 1280, 'height': 800}); pg.wait_for_timeout(700); schritt('Vollbild aus %d' % (i + 1), {'karte_passt': pg.evaluate("() => { const m = document.getElementById('resMap'), v = (document.getElementById('resOv').getAttribute('viewBox') || '').split(' ')[2]; return !m.clientWidth || Math.abs(m.clientWidth - (+v)) <= 2; }")})
        def neue(a, name):
            pg.evaluate(FERTIG); t = time.time()
            try:
                if not pg.evaluate("() => document.getElementById('gateRes').hidden"): pg.click('#resBack', timeout=5000); pg.wait_for_timeout(200)   # Nutzer-Weg: „Andere Adresse“ → tippen → „Prüfen“
                pg.fill('#gateAddr', a, timeout=5000); pg.wait_for_timeout(150); t = time.time(); pg.click('#gateForm .g-b', timeout=5000)
                ok = None
                while time.time() - t < 40:
                    ra = pg.evaluate("() => (document.getElementById('resAddr') || {}).textContent || ''")
                    if a.split(',')[0].lower() in ra.lower() and not pg.evaluate("() => document.getElementById('gateRes').hidden") and pg.evaluate(FERTIG): ok = round((time.time() - t) * 1000); break
                    pg.wait_for_timeout(100)
                schritt(name, {'ergebnis_ms': ok, 'adresse_gezeigt': pg.evaluate("() => (document.getElementById('resAddr') || {}).textContent || ''")[:60]})
            except Exception as e: schritt(name, {'ergebnis_ms': None, 'ausnahme': str(e)[:160]})
        neue(adressen[1], 'nach Vollbild: neue Adresse ' + adressen[1])
        for i, a in enumerate((adressen[2:] + adressen)[:5]): neue(a, 'Adresse wechseln %d: %s' % (i + 1, a))
        try: pg.click('#resBack', timeout=5000); pg.wait_for_timeout(500); schritt('„Andere Adresse“', {'ergebnis_verborgen': pg.evaluate("() => document.getElementById('gateRes').hidden")})
        except Exception as e: schritt('„Andere Adresse“', {'ausnahme': str(e)[:160]})
        try: pg.go_back(timeout=8000, wait_until='domcontentloaded'); pg.wait_for_timeout(1500); schritt('Zurück-Taste', {'url': pg.url[:90], 'heap_mb': round(cdp.send('Runtime.getHeapUsage')['usedSize'] / 1e6, 1) if pg.url.startswith('http') else None})
        except Exception as e: schritt('Zurück-Taste', {'ausnahme': str(e)[:160]})
        pg.close()
    signal.alarm(0); ctx.close(); b.close()
json.dump(aus, open(ausgabe, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
E = [z['ergebnis_ms'] for z in aus['adressen'] if z['ergebnis_ms'] is not None]
print('Adressen %d · Ergebnis max %s ms · längste Aufgabe %d ms · über 500 ms: %d Adressen · über 200 ms: %d Aufgaben · Konsole-Fehler %d' % (len(aus['adressen']), max(E or [0]), max([z['laengste_ms'] for z in aus['adressen']] or [0]), sum(1 for z in aus['adressen'] if z['laengste_ms'] > 500), sum(1 for z in aus['adressen'] for x in z['lange_aufgaben'] if x['dauer_ms'] > 200), sum(len(z['fehler']) for z in aus['adressen'])))
