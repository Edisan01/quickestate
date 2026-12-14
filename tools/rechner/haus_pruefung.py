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

LIES = '''() => { const q = s => document.querySelector(s), sec = q('#resHaus'), h = window.__haus, x = q('.g-close');
  return { d3: sec ? sec.dataset.d3 || null : null, versteckt: sec ? sec.hidden : null, kopf: (q('#hausH') || {}).textContent, quelle: (q('#resMaske') || { dataset: {} }).dataset.quelle || null,
    leerText: q('#hausLeer') && !q('#hausLeer').hidden ? q('#hausLeer').textContent : null, canvas: !!q('#hausSzene canvas'), kreuz: x ? getComputedStyle(x).display : 'fehlt',
    rechOffen: q('#resRech') ? q('#resRech').open : null, werte: document.querySelectorAll('.qm-top b').length,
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


rot_n, zeilen = 0, []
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
        if o['kreuz'] != 'none':
            rot.append('× sichtbar')
        if o['quelle'] == 'vektor':
            i, pr = o['info'], o['pruef']
            if (o['d3'] or '').startswith('Modell nicht möglich') and o['leerText'] and not o['canvas']:
                gelb.append('Hinweis statt Modell – ' + o['d3'])     # Lage des Baukörpers am Grundstück nicht bestimmbar: Hinweis, keine Kiste (R222)
            elif o['d3'] != 'ok' or not o['canvas'] or not i:
                rot.append('kein Modell: ' + str(o['d3']))
            else:
                soll = max(z['nV'] + z['dg'] for z in i['zonen'])
                if o['ebenen'] != soll:
                    rot.append(f"Ebenen 3D {o['ebenen']} ≠ Rechner {soll}")
                if not re.search(rf"\b{i['geschosse']} Gescho", o['kopf'] or '') or (i['dg'] and not re.search(rf"\+ {i['dg']} Dachgescho", o['kopf'] or '')):
                    rot.append('Überschrift ≠ Rechner: ' + str(o['kopf']))
                if abs(pr['terrassenM2'] + pr['dachOhneZugangM2'] - pr['terrassenRechnerM2']) > 0.05:
                    rot.append(f"Terrassen 3D {pr['terrassenM2']} + ohne Zugang {pr['dachOhneZugangM2']} ≠ Rechner {pr['terrassenRechnerM2']}")
                if pr['balkonInKoerper'] or pr['terrasseInKoerper']:
                    rot.append('Durchdringung Balkon/Terrasse')
                if o['rechOffen']:
                    rot.append('Rechnung nicht eingeklappt')
        elif o['werte']:
            if o['d3'] != 'ohne Geometrie' or o['canvas'] or not o['leerText']:
                rot.append('Raster: Hinweis fehlt / Kiste da: ' + str(o['d3']))
        else:
            if not o['versteckt']:
                rot.append('ohne Rechnung, Abschnitt sichtbar')
        rot_n += bool(rot)
        i = o['info'] or {}
        zeilen.append(f"| {adr} | {o['quelle']} | {o['d3']} | {o['kopf'] if o['d3'] == 'ok' else (o['leerText'] or '–')} | {o['ebenen'] or '–'} | {i.get('abwParzelle', '–')} | {len(F)} | {'ROT ' + '; '.join(rot) if rot else 'gelb: ' + '; '.join(gelb) if gelb else 'grün'} |")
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
    print('| Adresse | Quelle | 3D | Überschrift / Hinweis | Ebenen | Abw. Grundstück % | Konsole | Ergebnis |\n|---|---|---|---|---|---|---|---|'); print('\n'.join(zeilen))
if bed_txt:
    print('\n| Bedienung (' + bed + ') | Ergebnis | Messwert |\n|---|---|---|'); print('\n'.join(bed_txt))
print(f"\n{'ROT: ' + str(rot_n) if rot_n else 'GRÜN'} · {len(zeilen)} Adressen")
sys.exit(1 if rot_n else 0)
