"""R228 Prüfung Handy-Design B (Eduard 15.12.2026): Ergebnisseite am Handy – vier Bildschirme, Ampel, Touch.
python3 tools/rechner/handy_pruefung.py <basis> --adressen "A;B;C" [--bilder <ordner>] [--eingabe]
basis = http://127.0.0.1:<port> oder https://quickestate.at · Adressen kommen vom Aufruf (keine Werte hier).
Prüft je Adresse und Größe (390×844, 375×667): Konsole 0 · kein Quer-Scrollen · Preis + 3 Kennzahlen ohne Scrollen sichtbar ·
jeder Abschnitt ≥ ein Bildschirm · Ampel = Vorzeichen des Grundwerts (Preis-Block, Grundwert-Zeile, aktiver Knopf), auch nach
Tippen auf jede Verwertung · Zeile aufklappen · Tipp-Flächen ≥ 44 px · ein Finger waagrecht dreht das 3D. Exit 1 bei Rot."""
import os, re, sys
from playwright.sync_api import sync_playwright

arg = sys.argv[1:]
basis = (arg[0] if arg else 'https://quickestate.at').rstrip('/')
if not re.fullmatch(r'https://quickestate\.at|http://127\.0\.0\.1:\d{2,5}', basis):
    sys.exit('Basis nicht erlaubt')
opt = lambda n: arg[arg.index(n) + 1] if n in arg else None
ADR = re.compile(r'[A-Za-zÄÖÜäöüß0-9 .,/-]{3,80}')
adressen = [a.strip() for a in (opt('--adressen') or '').split(';') if ADR.fullmatch(a.strip())]
bilder = opt('--bilder')
GROESSEN = [(390, 844), (375, 667)]
TIPP_PX = 44          # R228: Tipp-Flächen mindestens 44 px
FARBE = {'gruen': 'rgb(21, 122, 71)', 'rot': 'rgb(194, 31, 39)'}   # R228: #157A47 / #C21F27

LIES = '''() => { const q = s => document.querySelector(s), b = q('.g-in'), sec = q('#resHaus'), p = q('#resPreis .qd-preis'), f = q('#resMaske .qd-fuss'), an = q('#resPreis .qd-weg.an'), k = q('#resKenn');
  const y = el => el ? Math.round(el.getBoundingClientRect().top - b.getBoundingClientRect().top + b.scrollTop) : null, h = el => el ? Math.round(el.getBoundingClientRect().height) : null;
  const zahl = t => { const m = /-?[\\d.]+(?= €)/.exec(t || ''); return m ? +m[0].replace(/\\./g, '') : null; };
  return { d3: sec ? sec.dataset.d3 || null : null, werte: document.querySelectorAll('#resPreis .qd-weg').length, hoehe: b.clientHeight, quer: document.documentElement.scrollWidth - innerWidth, querBox: b.scrollWidth - b.clientWidth,
    s2: y(q('.g-cols')), s3: y(q('#resRech')), s4: y(sec), hausH: sec ? sec.offsetHeight : 0, hausDa: sec ? !sec.hidden : false, ende: b.scrollHeight,
    kennUnten: k && !k.hidden ? Math.round(k.getBoundingClientRect().bottom) : null, kenn: k ? [...k.querySelectorAll('.d-kz')].map(e => e.textContent) : [],
    ampel: p ? p.dataset.ampel || '' : null, preisFarbe: p ? getComputedStyle(p).backgroundColor : null, preis: p ? zahl(q('.qd-pz').textContent) : null, preisText: p ? q('.qd-pz').textContent : null, pille: q('.qd-amp') ? q('.qd-amp').textContent : null,
    fussAmpel: f ? f.dataset.ampel : null, fussFarbe: f ? getComputedStyle(f).backgroundColor : null, fuss: f ? f.textContent : null, knopfFarbe: an ? getComputedStyle(an).color : null, weg: an ? an.dataset.v : null,
    tipp: [['Ändern', q('#resBack')], ['Verwertung', an], ['Rechen-Zeile', q('#resMaske .qd-sk')], ['Andere Adresse', q('#hausNeu')]].filter(x => x[1] && x[1].offsetParent).map(x => [x[0], h(x[1])]),
    schrift: getComputedStyle(b).fontFamily.split(',')[0], grund: getComputedStyle(b).backgroundColor }; }'''


def oeffnen(ctx, adr, fehler):
    pg = ctx.new_page()
    pg.on('console', lambda m: fehler.append(m.text[:140]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: fehler.append(str(e)[:140]))
    pg.goto(basis + '/?adresse=' + adr, wait_until='load', timeout=60000)
    o = {}
    for _ in range(30):
        pg.wait_for_timeout(1500)
        o = pg.evaluate(LIES)
        if o['d3'] and (o['d3'] != 'ok' or pg.evaluate('!!window.__haus')):
            break
    pg.wait_for_timeout(800)
    return pg, pg.evaluate(LIES)


rot_n, zeilen = 0, []
with sync_playwright() as p:
    br = p.chromium.launch()
    for (w, h) in GROESSEN:
        ctx = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, device_scale_factor=2)
        if '--eingabe' in arg and bilder:
            pg = ctx.new_page(); pg.goto(basis + '/', wait_until='load'); pg.wait_for_timeout(2500); pg.locator('#cta').click(); pg.wait_for_timeout(1800); pg.screenshot(path=os.path.join(bilder, f'Eingabe_{w}x{h}.png')); pg.close()
        for adr in adressen:
            F = []; pg, o = oeffnen(ctx, adr, F); rot = []; name = adr.split(',')[0].replace(' ', '_')
            setz = lambda y: (pg.evaluate("y => { document.querySelector('.g-in').scrollTop = y; }", y), pg.wait_for_timeout(600))
            bild = lambda n: bilder and pg.screenshot(path=os.path.join(bilder, f'{name}_{w}x{h}_{n}.png'))
            if not o['werte']:
                zeilen.append(f"| {adr} | {w}×{h} | – | – | keine Rechnung | – | – | gelb: Rechner rechnet nicht |"); bild(1); pg.close(); continue
            if o['quer'] > 0 or o['querBox'] > 0:
                rot.append(f"Quer-Scrollen {o['quer']}/{o['querBox']} px")
            if o['grund'] != 'rgb(3, 32, 61)' or 'Inter' not in o['schrift']:
                rot.append(f"Grund/Schrift {o['grund']} {o['schrift']}")
            if o['kennUnten'] is None or o['kennUnten'] > h or len(o['kenn']) != 3:
                rot.append(f"Preis + 3 Kennzahlen nicht im ersten Bildschirm (Unterkante {o['kennUnten']} von {h})")
            if o['s2'] < h or o['s3'] - o['s2'] < h or (o['hausDa'] and o['s4'] - o['s3'] < h):
                rot.append(f"Abschnitt kürzer als ein Bildschirm ({o['s2']}, {o['s3']}, {o['s4']})")

            def ampel(x, wo):
                soll = 'gruen' if (x['preis'] or 0) > 0 else 'rot'
                if x['ampel'] != soll or x['preisFarbe'] != FARBE[soll]:
                    rot.append(f"{wo}: Preis-Block {x['ampel']} {x['preisFarbe']} bei {x['preisText']}")
                if x['fussAmpel'] != soll or x['fussFarbe'] != FARBE[soll] or ('nicht' in (x['fuss'] or '')) != (soll == 'rot'):
                    rot.append(f"{wo}: Grundwert-Zeile {x['fussAmpel']} „{x['fuss']}“")
                if x['knopfFarbe'] != FARBE[soll]:
                    rot.append(f"{wo}: aktiver Knopf {x['knopfFarbe']}")
                if ('nicht' in (x['pille'] or '')) != (soll == 'rot'):
                    rot.append(f"{wo}: Pille „{x['pille']}“")
                return soll
            farben = [ampel(o, 'Start')]
            for t in o['tipp']:
                if t[1] < TIPP_PX:
                    rot.append(f"Tipp-Fläche {t[0]} {t[1]} px")
            bild(1)
            rote_ansicht = None
            for v in ('b', 'c', 'a'):          # jede Verwertung antippen: Ampel schaltet mit
                pg.locator(f'#resPreis .qd-weg[data-v="{v}"]').tap(); pg.wait_for_timeout(500); x = pg.evaluate(LIES)
                if x['weg'] != v:
                    rot.append(f'Tippen auf Verwertung {v} wirkt nicht')
                f = ampel(x, 'Verwertung ' + v); farben.append(f)
                if f == 'rot' and not rote_ansicht:
                    rote_ansicht = v; bilder and pg.screenshot(path=os.path.join(bilder, f'{name}_{w}x{h}_1_rot.png'))
            x = pg.evaluate(LIES)
            setz(x['s2']); bild(2); setz(x['s3']); bild(3)
            zl = pg.locator('#resMaske .qd-sk').first; zl.tap(); pg.wait_for_timeout(400)
            if not pg.evaluate("(() => { const s = document.querySelector('#resMaske .qd-s'); return s.classList.contains('auf') && !s.querySelector('.qd-sd').hidden; })()"):
                rot.append('Zeile klappt nicht auf')
            bild('3_offen'); zl.tap(); pg.wait_for_timeout(300)
            dreh = '–'
            if x['hausDa'] and o['d3'] == 'ok':
                x = pg.evaluate(LIES); setz(x['s4'] + x['hausH'] - h); bild(4)
                if pg.evaluate("document.querySelector('#hausStand').textContent").startswith('fertig') is False:
                    rot.append('3D am Abschnitt-Ende nicht fertig')
                box = pg.locator('#hausSzene').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2; cdp = ctx.new_cdp_session(pg)
                w0 = pg.evaluate('window.__haus.winkel()'); cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': cx - 90, 'y': cy}]})
                for i in range(1, 11):
                    cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': cx - 90 + 18 * i, 'y': cy}]}); pg.wait_for_timeout(16)
                cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []}); pg.wait_for_timeout(500); w1 = pg.evaluate('window.__haus.winkel()')
                dreh = f'{w0:.2f} → {w1:.2f}'
                if abs(w1 - w0) < 0.2:
                    rot.append('ein Finger waagrecht dreht nicht')
                if box['width'] < w - 2 or box['height'] < h * 0.4:
                    rot.append(f"3D nicht bildschirmfüllend ({box['width']:.0f}×{box['height']:.0f})")
            elif x['hausDa']:
                rot.append('3D: ' + str(o['d3']))
            if F:
                rot.append('Konsole: ' + F[0])
            rot_n += bool(rot)
            zeilen.append(f"| {adr} | {w}×{h} | {o['kennUnten']} px | {' · '.join(farben)} | {' · '.join(o['kenn'])} | {dreh} | {len(F)} | {'ROT ' + '; '.join(rot) if rot else 'grün'} |")
            pg.close()
        ctx.close()
    br.close()
print('| Adresse | Größe | Kennzahlen-Unterkante | Ampel (Start · Investor · Vermieten · Endkunden) | Kennzahlen | Drehen (Winkel) | Konsole | Ergebnis |\n|---|---|---|---|---|---|---|---|')
print('\n'.join(zeilen))
print(f"\n{'ROT: ' + str(rot_n) if rot_n else 'GRÜN'} · {len(adressen)} Adressen × {len(GROESSEN)} Größen")
sys.exit(1 if rot_n else 0)
