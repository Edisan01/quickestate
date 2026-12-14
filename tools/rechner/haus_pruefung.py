"""R222 Prüfung „Der Plan wird zum Haus“ (Eduard 14.12.2026): 3D-Modell der Adresse im Ergebnis-Fluss.
python3 tools/rechner/haus_pruefung.py <basis> [--bilder <ordner> --bild-adressen "A,B"] [--bedienung "Adresse"]
basis = http://127.0.0.1:<port> oder https://quickestate.at · Adressen: tools/rechner/live_adressen.json (keine Werte hier).
QE_HAR=<datei,…> spielt aufgenommene Stadt-Antworten ab (nur lokal). Prüft je Adresse: Konsole 0 · Vektor → Modell „ok“,
Raster → Hinweis statt Kiste · Ebenen 3D = Rechner · Terrassen-m² 3D = Rechner · kein × · Exit 1 bei Rot."""
import json, os, re, sys, time
from playwright.sync_api import sync_playwright

HIER = os.path.dirname(os.path.abspath(__file__))
arg = sys.argv[1:]
basis = (arg[0] if arg else 'https://quickestate.at').rstrip('/')
if not re.fullmatch(r'https://quickestate\.at|http://127\.0\.0\.1:\d{2,5}', basis):
    sys.exit('Basis nicht erlaubt')
opt = lambda n: arg[arg.index(n) + 1] if n in arg else None
ADR = re.compile(r'[A-Za-zÄÖÜäöüß0-9 .,/-]{3,80}')
L = json.load(open(os.path.join(HIER, 'live_adressen.json')))['adressen']
bilder, bild_adr, bed = opt('--bilder'), [a.strip() for a in (opt('--bild-adressen') or '').split(',') if ADR.fullmatch(a.strip())], opt('--bedienung')
nur = [a.strip() for a in (opt('--nur') or '').split(',') if a.strip()]
if nur:
    L = [a for a in L if a['adresse'] in nur]
if '--ohne-liste' in arg:
    L = []
if opt('--adressen'):   # weitere Adressen aus einer Datei außerhalb des Repos: eine Adresse je Zeile
    L = L + [{'adresse': z.strip()} for z in open(opt('--adressen'), encoding='utf-8') if z.strip() and not z.startswith('#')]

LIES = '''() => { const q = s => document.querySelector(s), sec = q('#resHaus'), h = window.__haus, x = q('.g-close');
  return { d3: sec ? sec.dataset.d3 || null : null, versteckt: sec ? sec.hidden : null, kopf: (q('#hausH') || {}).textContent, quelle: (q('#resMaske') || { dataset: {} }).dataset.quelle || null,
    leerText: q('#hausLeer') && !q('#hausLeer').hidden ? q('#hausLeer').textContent : null, canvas: !!q('#hausSzene canvas'), kreuz: x ? getComputedStyle(x).display : 'fehlt',
    rechOffen: q('#resRech') ? q('#resRech').open : null, werte: document.querySelectorAll('.qm-top b').length,
    lage: sec ? sec.dataset.lage || null : null, ms: sec && sec.dataset.ms ? +sec.dataset.ms : null, hinweis: !!(q('#hausVereinf') && !q('#hausVereinf').hidden && getComputedStyle(q('#hausVereinf')).display !== 'none'),
    info: h ? h.info : null, pruef: h ? h.pruef : null, ebenen: h ? h.geschosse : null }; }'''
ROLL = '''() => { const b = document.querySelector('.g-in'), g = document.querySelector('#gate'); return b.scrollHeight > b.clientHeight + 2 ? b.scrollTop : g.scrollTop; }'''
ROLL_MAX = '''() => { const b = document.querySelector('.g-in'), g = document.querySelector('#gate'), e = b.scrollHeight > b.clientHeight + 2 ? b : g; return e.scrollHeight - e.clientHeight; }'''
SETZ = '''y => { const b = document.querySelector('.g-in'), g = document.querySelector('#gate'), e = b.scrollHeight > b.clientHeight + 2 ? b : g; e.scrollTop = y; }'''
BUEHNE = '''() => { const s = document.querySelector('#resHaus'), b = document.querySelector('.g-in'), g = document.querySelector('#gate'), e = b.scrollHeight > b.clientHeight + 2 ? b : g, hb = s.firstElementChild;
  const oben = parseFloat(getComputedStyle(hb).top) || 0, a = s.getBoundingClientRect(), r = e.getBoundingClientRect(), n = a.height - hb.offsetHeight - (parseFloat(getComputedStyle(s).paddingBottom) || 0);
  return { start: e.scrollTop + (a.top - r.top) - oben, laenge: n }; }'''


def wiedergabe(ctx):
    hars = [f for f in os.environ.get('QE_HAR', '').split(',') if f and os.path.exists(f)] if basis.startswith('http://127.0.0.1:') else []
    if not hars:
        return None
    A = {}
    for f in hars:
        for e in json.load(open(f))['log']['entries']:
            q, r = e['request'], e['response']; c = r.get('content') or {}
            if q['method'] != 'GET' or not q['url'].startswith('https://') or not r['status'] > 0 or c.get('text') is None:
                continue
            kopf = {'access-control-allow-origin': '*'}
            for h in r.get('headers') or []:
                if h['name'].lower() in ('content-type', 'access-control-allow-origin'):
                    kopf[h['name'].lower()] = h['value']
            A[q['url']] = (r['status'], kopf, c['text'], c.get('encoding') == 'base64')
    import base64

    def weg(route):
        a = A.get(route.request.url) if route.request.method == 'GET' else None
        if not a:
            return route.abort()
        route.fulfill(status=a[0], headers=a[1], body=base64.b64decode(a[2]) if a[3] else a[2])
    ctx.route(re.compile(r'^https://'), weg)
    return len(A)


def oeffnen(ctx, adr, fehler):
    pg = ctx.new_page()
    pg.on('console', lambda m: fehler.append(m.text[:140]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: fehler.append(str(e)[:140]))
    pg.goto(basis + '/?adresse=' + adr, wait_until='load', timeout=60000)
    o = {}
    for _ in range(30):
        pg.wait_for_timeout(1500)
        o = pg.evaluate(LIES)
        if o['d3'] and (o['d3'] != 'ok' or o['info']):
            break
    pg.wait_for_timeout(800)
    return pg, pg.evaluate(LIES)


_gb = {e['id']: e['werte'] for e in json.load(open(os.path.join(HIER, '../../daten/gesetzbuch.json')))['eintraege']}
GB_SOLL = (_gb['GB-47']['abstand_oeffnung_brandwand_m'], _gb['GB-48']['wandstreifen_m'])   # R226: Werte aus dem Gesetzbuch, nicht aus dem Skript
ZEIT_MS = 2000   # Auftrag 3D-ALLE: Modell höchstens 2 s nach dem Rechner-Ergebnis
rot_n, zeilen, r226, touch_txt = 0, [], [], []
with sync_playwright() as p:
    br = p.chromium.launch()
    ctx = br.new_context(viewport={'width': 1280, 'height': 800})
    n_har = wiedergabe(ctx)
    for A in L:
        adr = A['adresse']
        if not ADR.fullmatch(adr):
            continue
        F = []
        pg, o = oeffnen(ctx, adr, F)
        rot, gelb = [], []
        if F:
            rot.append('Konsole: ' + F[0])
        if o['d3'] is None and not o['werte']:
            gelb.append('Seite ohne Ergebnis (Adresse nicht gefunden / nicht eindeutig)')
        elif o['kreuz'] != 'none':
            rot.append('× sichtbar')
        if o['quelle'] == 'vektor' or o['werte']:   # R227: jede Adresse mit Rechnung (Vektor oder Raster/Stadt-Daten) zeigt das Modell
            i, pr = o['info'], o['pruef']
            if o['d3'] != 'ok' or not o['canvas'] or not i:
                rot.append('kein Modell: ' + str(o['d3']))
            else:
                soll = max(z['nV'] + z['dg'] for z in i['zonen'])
                if o['ebenen'] != soll:
                    rot.append(f"Ebenen 3D {o['ebenen']} ≠ Rechner {soll}")
                if not re.search(rf"\b{i['geschosse']} Gescho", o['kopf'] or '') or (i['dg'] and not re.search(rf"\+ {i['dg']} Dachgescho", o['kopf'] or '')):
                    rot.append('Überschrift ≠ Rechner: ' + str(o['kopf']))
                if abs(pr['terrassenM2'] + pr['dachOhneZugangM2'] + pr['terrassenKleinM2'] - pr['terrassenRechnerM2']) > 0.05:   # Reste bis 1 m² werden nicht als Terrasse gezeichnet, zählen aber mit
                    rot.append(f"Terrassen 3D {pr['terrassenM2']} + ohne Zugang {pr['dachOhneZugangM2']} ≠ Rechner {pr['terrassenRechnerM2']}")
                if pr['balkonInKoerper'] or pr['terrasseInKoerper']:
                    rot.append('Durchdringung Balkon/Terrasse')
                if pr['fensterInErker'] or pr['fensterInBalkon']:       # R226
                    rot.append(f"Fenster in Erker {pr['fensterInErker']} / Balkon {pr['fensterInBalkon']}")
                if (pr['feuermauerSoll'], pr['wandSoll']) != GB_SOLL:
                    rot.append(f"Fensterregeln {pr['feuermauerSoll']}/{pr['wandSoll']} ≠ Gesetzbuch {GB_SOLL}")
                if pr['fensterFeuermauerUnter05']:
                    rot.append(f"{pr['fensterFeuermauerUnter05']} Fenster < 0,5 m an der Feuermauer")
                if pr['fensterWandUebereinanderMin'] is not None and pr['fensterWandUebereinanderMin'] < pr['wandSoll'] - 1e-6:
                    rot.append(f"Wand zwischen Fenstern übereinander {pr['fensterWandUebereinanderMin']} m < 1,2")
                if pr['schwebend']:
                    rot.append(f"{pr['schwebend']} Teile erscheinen vor ihrem Geschoß")
                r226.append(f"| {adr} | {pr['fenster']} | {pr['erkerFenster']} | {pr['fensterInErker']} | {pr['fensterInBalkon']} | {pr['fensterFeuermauerMin']} | {pr['fensterWandUebereinanderMin']} | {pr['schwebend']} |")
                if o['rechOffen']:
                    rot.append('Rechnung nicht eingeklappt')
                if o['lage'] == 'vereinfacht' and not o['hinweis']:
                    rot.append('vereinfachte Lage ohne Hinweis')
                if o['lage'] != 'vereinfacht' and o['hinweis']:
                    rot.append('Hinweis ohne vereinfachte Lage')
                if o['lage'] == 'vereinfacht':
                    gelb.append('vereinfacht dargestellt')
                if o['ms'] is None or o['ms'] > ZEIT_MS:
                    rot.append(f"Modell nach {o['ms']} ms (Soll ≤ {ZEIT_MS})")
        else:
            if not o['versteckt']:
                rot.append('ohne Rechnung, Abschnitt sichtbar')
        rot_n += bool(rot)
        i = o['info'] or {}
        zeilen.append(f"| {adr} | {o['quelle'] or ('raster' if o['werte'] else 'keine Rechnung')} | {o['d3']} · {o['lage'] or '–'} · {o['ms'] if o['ms'] is not None else '–'} ms | {o['kopf'] if o['d3'] == 'ok' else (o['leerText'] or '–')} | {o['ebenen'] or '–'} | {i.get('abwParzelle', '–')} | {len(F)} | {'ROT ' + '; '.join(rot) if rot else 'gelb: ' + '; '.join(gelb) if gelb else 'grün'} |")
        pg.close(); time.sleep(1)
    bed_txt = []
    if bed and ADR.fullmatch(bed):
        F = []; pg, o = oeffnen(ctx, bed, F); T = lambda name, ok, was='': bed_txt.append(f"| {name} | {'grün' if ok else 'ROT'} | {was} |")
        pg.mouse.move(640, 400); y0 = pg.evaluate(ROLL)
        pg.mouse.wheel(0, 500); pg.wait_for_timeout(500); y1 = pg.evaluate(ROLL); T('Mausrad blättert das Ergebnis', y1 > y0, f'{y0:.0f} → {y1:.0f}')
        b = pg.evaluate(BUEHNE); pg.evaluate(SETZ, b['start'] + 20); pg.wait_for_timeout(300)
        box = pg.locator('#hausSzene').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        pg.mouse.move(cx, cy); y2 = pg.evaluate(ROLL); pg.mouse.wheel(0, 400); pg.wait_for_timeout(500); y3 = pg.evaluate(ROLL); T('Mausrad über dem 3D blättert weiter', y3 > y2, f'{y2:.0f} → {y3:.0f}')
        st0 = pg.evaluate("document.querySelector('#hausStand').textContent")
        pg.mouse.move(cx, cy); pg.mouse.down(); pg.mouse.move(cx + 160, cy + 20, steps=8); pg.mouse.up(); pg.wait_for_timeout(600)
        y4 = pg.evaluate(ROLL); tip = pg.evaluate("document.querySelector('#hausTip').classList.contains('weg')")
        T('Ziehen dreht, blättert nicht', abs(y4 - y3) < 2, f'Rollstand {y3:.0f} → {y4:.0f}'); T('Hinweis „Ziehen zum Drehen“ verschwindet nach dem Drehen', tip)
        pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(400); y5 = pg.evaluate(ROLL); T('Pfeil nach unten blättert', y5 > y4, f'{y4:.0f} → {y5:.0f}')
        pg.keyboard.press('PageDown'); pg.wait_for_timeout(800); y6 = pg.evaluate(ROLL); T('Bild-nach-unten blättert', y6 > y5, f'{y5:.0f} → {y6:.0f}')
        pg.keyboard.press('End'); pg.wait_for_timeout(900); y7, ym = pg.evaluate(ROLL), pg.evaluate(ROLL_MAX); st1 = pg.evaluate("document.querySelector('#hausStand').textContent")
        T('Ende-Taste: Abschnitt-Ende, Modell fertig', y7 >= ym - 2 and st1.startswith('fertig'), f'{st0} → {st1}')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300); T('Esc lässt das Ergebnis offen', pg.evaluate("!document.querySelector('#gateRes').hidden && document.querySelector('#gate').classList.contains('fix')"))
        pg.keyboard.press('Home'); pg.wait_for_timeout(900); T('Pos1: zurück zum Preis', pg.evaluate(ROLL) < 5)
        pg.evaluate("document.querySelector('#hausNeu').click()"); pg.wait_for_timeout(500); T('Knopf „Andere Adresse“ führt zur Eingabe', pg.evaluate("document.querySelector('#gateRes').hidden && document.activeElement && document.activeElement.id === 'gateAddr'"))
        pg.close(); F2 = []; pg, o = oeffnen(ctx, bed, F2); pg.go_back(); pg.wait_for_timeout(1200)
        T('Zurück-Taste des Browsers führt zur Eingabe', pg.evaluate("document.querySelector('#gateRes').hidden"))
        T('Konsole ohne Fehler', not F and not F2, '; '.join((F + F2)[:2]))
        rot_n += sum('ROT' in z for z in bed_txt); pg.close()
    if bed and ADR.fullmatch(bed):   # Handy: ein Finger waagrecht = drehen (Seite steht), senkrecht = blättern; großes Fenster (Vollbild-Größe): Bühne passt sich an
        tc = br.new_context(viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True, device_scale_factor=2); wiedergabe(tc); F = []; pg, o = oeffnen(tc, bed, F)
        T = lambda name, ok, was='': touch_txt.append(f"| {name} | {'grün' if ok else 'ROT'} | {was} |")
        if o['d3'] != 'ok':
            T('Handy: Modell geladen', False, str(o['d3']))
        else:
            b = pg.evaluate(BUEHNE); pg.evaluate(SETZ, b['start'] + 30); pg.wait_for_timeout(400); box = pg.locator('#hausSzene').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
            cdp = tc.new_cdp_session(pg)
            def wisch(x0, y0, x1, y1, n=10):
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
                for i in range(1, n + 1):
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': x0 + (x1 - x0) * i / n, 'y': y0 + (y1 - y0) * i / n}]}); pg.wait_for_timeout(16)
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(500)
            y0, w0 = pg.evaluate(ROLL), pg.evaluate('window.__haus.winkel()'); wisch(cx - 90, cy, cx + 90, cy); y1, w1 = pg.evaluate(ROLL), pg.evaluate('window.__haus.winkel()')
            T('Handy: ein Finger waagrecht dreht', abs(w1 - w0) > 0.2, f'Winkel {w0:.2f} → {w1:.2f}'); T('Handy: Seite bleibt dabei stehen', abs(y1 - y0) < 2, f'Rollstand {y0:.0f} → {y1:.0f}')
            wisch(cx, cy + 150, cx, cy - 150); y2, w2 = pg.evaluate(ROLL), pg.evaluate('window.__haus.winkel()')
            T('Handy: ein Finger senkrecht blättert (baut auf)', y2 > y1 + 50, f'Rollstand {y1:.0f} → {y2:.0f}'); T('Handy: dabei kein Drehen', abs(w2 - w1) < 0.05, f'Winkel {w1:.2f} → {w2:.2f}')
        T('Handy: Konsole ohne Fehler', not F, '; '.join(F[:2])); pg.close(); tc.close()
        gc = br.new_context(viewport={'width': 1920, 'height': 1080}); wiedergabe(gc); F = []; pg, o = oeffnen(gc, bed, F)
        if o['d3'] == 'ok':
            b = pg.evaluate(BUEHNE); pg.evaluate(SETZ, b['start'] + 30); pg.wait_for_timeout(500); m = pg.evaluate("(() => { const c = document.querySelector('#hausSzene canvas'), s = document.querySelector('#hausSzene'); return [c.clientWidth, s.clientWidth, c.clientHeight, s.clientHeight]; })()")
            pg.set_viewport_size({'width': 1280, 'height': 720}); pg.wait_for_timeout(700); m2 = pg.evaluate("(() => { const c = document.querySelector('#hausSzene canvas'), s = document.querySelector('#hausSzene'); return [c.clientWidth, s.clientWidth, c.clientHeight, s.clientHeight]; })()")
            T('Großes Fenster 1920×1080 und Wechsel der Fenstergröße: Bühne passt', m[0] == m[1] and m[2] == m[3] and m2[0] == m2[1] and m2[2] == m2[3] and not F, f'{m} → {m2}')
        else:
            T('Großes Fenster: Modell geladen', False, str(o['d3']))
        pg.close(); gc.close(); rot_n += sum('ROT' in z for z in touch_txt)
    if bilder and bild_adr:
        os.makedirs(bilder, exist_ok=True)
        for adr in bild_adr:
            F = []; pg, o = oeffnen(ctx, adr, F)
            if o['d3'] != 'ok':
                print('Bild nicht möglich:', adr, o['d3'], F[:1]); rot_n += 1; pg.close(); continue
            b = pg.evaluate(BUEHNE)
            for proz in (0, 50, 100):
                pg.evaluate(SETZ, b['start'] + b['laenge'] * proz / 100 + (1 if proz == 0 else 0)); pg.wait_for_timeout(700)
                pg.screenshot(path=os.path.join(bilder, f"{adr.replace(' ', '_')}_{proz}.png"))
            print('Bilder:', adr, pg.evaluate("document.querySelector('#hausH').textContent"), '· Konsole', len(F)); rot_n += bool(F)
            pg.close(); time.sleep(1)
    br.close()
print(f"Basis {basis} · Stadt-Antworten aus Aufnahme: {n_har if n_har else 'nein'}\n")
if zeilen:
    print('| Adresse | Weg | 3D · Lage · Zeit | Überschrift / Hinweis | Ebenen | Abw. Grundstück % | Konsole | Ergebnis |\n|---|---|---|---|---|---|---|---|'); print('\n'.join(zeilen))
if r226:
    print('\n| R226 Fenster | Fenster | davon Erker | in Erker | in Balkon | Feuermauer min. m | Wand übereinander min. m | vor ihrem Geschoß |\n|---|---|---|---|---|---|---|---|'); print('\n'.join(r226))
if touch_txt:
    print('\n| Handy / großes Fenster (' + bed + ') | Ergebnis | Messwert |\n|---|---|---|'); print('\n'.join(touch_txt))
if bed_txt:
    print('\n| Bedienung (' + bed + ') | Ergebnis | Messwert |\n|---|---|---|'); print('\n'.join(bed_txt))
print(f"\n{'ROT: ' + str(rot_n) if rot_n else 'GRÜN'} · {len(zeilen)} Adressen")
sys.exit(1 if rot_n else 0)
