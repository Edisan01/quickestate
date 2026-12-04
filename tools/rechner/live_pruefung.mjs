/* R198 Live-Prüfung als Skript (FIX8, Eduard 30.11.): Adressliste aufrufen, eingebettete Rahmen lesen,
   drei Grundwerte + Quelle + Kopf + Hinweise auslesen, Konsole-Fehler und fehlgeschlagene Abrufe zählen.
   node tools/rechner/live_pruefung.mjs [basis]      basis = https://quickestate.at (Standard) oder http://127.0.0.1:<port>
   Soll-Werte: tools/rechner/live_adressen.json (letzte grüne Live-Prüfung). Abweichung = rot, Exit 1. Ausgabe: Markdown-Tabelle.
   Braucht Playwright: npm-Paket „playwright“ oder das Python-Paket (bringt den node-Treiber mit). 1 Adresse je Sekunde (höflich). */
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
const HIER = path.dirname(new URL(import.meta.url).pathname), L = JSON.parse(fs.readFileSync(HIER + '/live_adressen.json', 'utf8'));
const basis = (process.argv[2] || 'https://quickestate.at').replace(/\/+$/, '');
if (!/^(https:\/\/quickestate\.at|http:\/\/127\.0\.0\.1:\d{2,5})$/.test(basis)) { console.error('Basis nicht erlaubt: nur https://quickestate.at oder http://127.0.0.1:<port>'); process.exit(2); }
const ADR = /^[A-Za-zÄÖÜäöüß0-9 .,\/-]{3,80}$/;   // gleiche Zeichen wie der URL-Parameter der Seite
async function playwright() {
  try { return await import('playwright'); } catch (e) { /* weiter: Treiber des Python-Pakets */ }
  let d; try { d = execFileSync('python3', ['-c', 'import playwright,os;print(os.path.dirname(playwright.__file__))'], { encoding: 'utf8' }).trim(); } catch (e) { d = ''; }
  const f = d && path.join(d, 'driver/package/index.mjs'); if (!f || !fs.existsSync(f)) { console.error('Playwright fehlt: „npm i playwright“ oder „pip install playwright“ + „playwright install chromium“'); process.exit(2); }
  return import(f);
}
const eur = t => { const m = String(t || '').replace(/[^\d-]/g, ''); return m === '' ? null : +m; };
const pw = await playwright(), chromium = pw.chromium || (pw.default && pw.default.chromium), br = await chromium.launch(), zeilen = []; let rotN = 0;
// Stadt-Budget (A5): QE_HAR=<datei> spielt aufgenommene Stadt-Antworten ab – nur gegen den lokalen Stand, nie gegen live; ohne Aufnahme fragt die Seite die Stadt wie live
const hars = basis.startsWith('http://127.0.0.1:') ? String(process.env.QE_HAR || '').split(',').filter(f => f && fs.existsSync(f)) : [], har = hars.length ? hars.map(f => path.basename(f)).join(', ') : null, ctx = await br.newContext();
/* Schnelle Wiedergabe (FIX17B, 04.12.2026): die Aufnahmen werden EINMAL gelesen (URL → Antwort), jeder Abruf ist dann ein Griff in die Tabelle. Vorher ging jeder Abruf durch bis zu 160 MB Aufnahme (routeFromHAR) – sehr langsam.
   Gleiche Regel wie bisher: gleiche URL (GET) → aufgenommene Antwort, spätere Aufnahme gewinnt, nicht Aufgenommenes wird abgebrochen (keine Stadt-Abfrage). */
if (hars.length) { const A = new Map(); for (const f of hars) { for (const e of JSON.parse(fs.readFileSync(f, 'utf8')).log.entries) { const q = e.request, r = e.response, c = r.content || {}; if (q.method !== 'GET' || !/^https:\/\//.test(q.url) || !(r.status > 0) || c.text == null) continue;
      const kopf = { 'access-control-allow-origin': '*' }; for (const h of r.headers || []) if (/^(content-type|access-control-allow-origin)$/i.test(h.name)) kopf[h.name.toLowerCase()] = h.value; A.set(q.url, { status: r.status, headers: kopf, text: c.text, b64: c.encoding === 'base64' }); } }
  await ctx.route(/^https:\/\//, route => { const q = route.request(), a = q.method() === 'GET' ? A.get(q.url()) : null; return a ? route.fulfill({ status: a.status, headers: a.headers, body: a.b64 ? Buffer.from(a.text, 'base64') : a.text }) : route.abort(); }); }
/* Hartes Zeitlimit je Adresse (FIX17B): hängt eine Seite, beendet sich das Skript samt Browser – nichts läuft weiter. */
const LIMIT_S = 60; let wache = null; const wacheStellen = adr => { clearTimeout(wache); wache = setTimeout(() => { console.log('ZEITLIMIT ' + LIMIT_S + ' s bei „' + adr + '“ – abgebrochen, Browser beendet'); try { br.process() && br.process().kill('SIGKILL'); } catch (e) {} process.exit(3); }, LIMIT_S * 1000); };
const nur = String(process.env.QE_NUR || '').split(',').map(x => x.trim()).filter(x => ADR.test(x)); if (nur.length) L.adressen = L.adressen.filter(a => nur.includes(a.adresse));   // QE_NUR="Adresse 1,Adresse 2": nur diese Adressen der Liste
for (const A of L.adressen) {
  if (!ADR.test(A.adresse)) { zeilen.push({ A, rot: ['Adresse ungültig'] }); rotN++; continue; }
  wacheStellen(A.adresse); const pg = await ctx.newPage(), fehler = [], abruf = [];
  pg.on('console', m => { if (m.type() === 'error') fehler.push(m.text().slice(0, 120)); });
  pg.on('pageerror', e => fehler.push(String(e).slice(0, 120)));
  pg.on('requestfailed', r => abruf.push(r.url().slice(0, 100)));
  pg.on('response', r => { if (r.status() >= 400) abruf.push(r.status() + ' ' + r.url().slice(0, 100)); });
  const lies = async () => { const o = { werte: [], hinweise: [], kopf: null, quelle: null, version: null, felder: null, plan: null };
    for (const f of pg.frames()) { if (!f.url().startsWith(basis)) continue;
      const x = await f.evaluate(() => { const t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(), q = s => [...document.querySelectorAll(s)];
        return { werte: q('.qm-top > div, .qm-top > button').map(d => ({ name: d.dataset.n || t(d.querySelector('span')), wert: t(d.querySelector('b')) })),   // ab v438 (R210): Verwertungen sind Knöpfe mit data-n; bis v437 Kästen
          hinweise: [...q('.qm-rotbox').map(e => 'ROT ' + t(e)), ...q('.qm-rothin').map(e => 'Warnung: ' + t(e)),   /* qm-rotbox = Rechnung meldet „Prüfen“ (zählt als ROT); qm-rothin = roter Vorläufig-Hinweis der Seite (z. B. BB nicht geprüft), ab v438 oben statt in der gelben Zeile */ ...q('p.qm-gelb').filter(e => /^Unsicher/.test(t(e))).map(() => 'gelb: Unsicher – Plan prüfen (R201)'), ...q('.qm-emp').filter(e => /^Hinweis:/.test(t(e))).map(t), ...q('.qm-or').map(t), ...q('#resFakten .qe-flh .g-ct').map(e => 'Kopf gelb: ' + t(e)), ...q('.qm-gelb').map(e => /ohne Kursbeispiel/.test(t(e)) ? 'gelb: ohne Kursbeispiel – nach Gesetz' : '').filter(Boolean)],
          kopf: (document.querySelector('#resFakten .k-grund') || { dataset: {} }).dataset.kopf || t(document.querySelector('#resFakten .g-card .g-ct')), quelle: (document.getElementById('resMaske') || { dataset: {} }).dataset.quelle || null, felder: (document.getElementById('resMaske') || { dataset: {} }).dataset.felder || null, plan: (document.getElementById('resMaske') || { dataset: {} }).dataset.plan || null,
          version: (q('script[src*="start.js"]')[0] || { getAttribute: () => null }).getAttribute('src') }; }).catch(() => null);
      if (!x) continue; if (x.werte.length) o.werte = x.werte; x.hinweise.forEach(h => { if (!o.hinweise.includes(h)) o.hinweise.push(h); }); o.kopf = o.kopf || x.kopf || null; o.quelle = o.quelle || x.quelle; if (x.felder && !o.felder) { try { o.felder = JSON.parse(x.felder); } catch (e) { o.felder = null; } } if (x.plan && !o.plan) { try { o.plan = JSON.parse(x.plan); } catch (e) { o.plan = null; } } o.version = o.version || x.version; }
    return o; };
  let o = { werte: [] };
  try { await pg.goto(basis + '/?adresse=' + encodeURIComponent(A.adresse), { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 20 && !(o.werte.length || (o.hinweise || []).some(h => /^Keine Rechnung/.test(h))); i++) { await pg.waitForTimeout(2000); o = await lies(); }
    await pg.waitForTimeout(2000); o = await lies(); } catch (e) { fehler.push('Aufruf: ' + String(e).slice(0, 100)); }
  await pg.close();
  const ist = ['Endkunden', 'Investor', 'Halten'].map(n => { const w = (o.werte || []).find(v => v.name.includes(n)); return w ? eur(w.wert) : null; }), rot = [];
  if (A.soll) A.soll.forEach((s, i) => { if (ist[i] !== s) rot.push(['Endkunde', 'Investor', 'Halten'][i] + ' ' + ist[i] + ' ≠ Soll ' + s); }); else rot.push('kein Soll');
  if (A.quelle && o.quelle !== A.quelle) rot.push('Quelle ' + o.quelle + ' ≠ ' + A.quelle);
  if (A.kopf && !(o.kopf || '').startsWith(A.kopf)) rot.push('Kopf „' + o.kopf + '“ ≠ „' + A.kopf + '“');
  (A.hinweis || []).forEach(h => { if (!(o.hinweise || []).some(x => x.includes(h))) rot.push('Hinweis fehlt: ' + h); });
  if ((o.hinweise || []).some(h => h.startsWith('ROT')) && !A.rotErlaubt) rot.push('roter Hinweis');
  if (fehler.length) rot.push(fehler.length + ' Konsole-Fehler'); if (abruf.length) rot.push(abruf.length + ' Abrufe fehlgeschlagen');
  // R201 Feldvergleich gegen Eduards Wahrheit (nur Vergleich, nie Quelle; ändert das Ergebnis GRÜN/ROT nicht): je Feld grün / gelb / rot
  let feld = null; if (A.wahrheit) { const W = A.wahrheit, F = o.felder || {}, wt = F.widmungTrakt || {}, tt = F.trakttiefe || {}, hs = (F.hofStadt || []).map(h => h.code + (h.m2 != null ? ' ' + Math.round(h.m2) + ' m²' : '')).join(' + ') || 'keine'; feld = [];
    if (!W.widmungTrakt) feld.push(['Widmung Straßentrakt', 'offen', wt.wert || '–', 'gelb', 'Wahrheit offen']); else { const [code, bw] = [W.widmungTrakt.replace(/ [a-z]+$/, ''), (W.widmungTrakt.match(/ ([a-z]+)$/) || [])[1] || null]; feld.push(['Widmung Straßentrakt', W.widmungTrakt, (wt.wert || '–') + (wt.bauweise ? ' ' + wt.bauweise : ''), wt.wert !== code ? 'rot' : wt.status === 'gruen' && wt.bauweise === bw ? 'grün' : 'gelb', wt.wert !== code ? 'falsche Widmung' : 'Widmung/Bauklasse gleich, nur Stadt-Daten' + (bw && !wt.bauweise ? ', Bauweise ' + bw + ' nicht gelesen' : '')]); }
    if (W.trakttiefe != null) { const d = tt.wert == null ? null : Math.abs(tt.wert - W.trakttiefe); feld.push(['Trakttiefe', W.trakttiefe.toFixed(2), tt.wert == null ? '–' : tt.wert.toFixed(2), d == null || d > 0.6 ? 'rot' : tt.status === 'gruen' ? 'grün' : 'gelb', d == null ? 'nicht gelesen' : d > 0.6 ? 'weicht ' + d.toFixed(2) + ' m ab' : 'gemessen ± 0,6 m, keine Planzahl']); }
    if (W.hof) { const bau = W.hof.filter(h => !/^G\b/.test(h.w)), hw = W.hof.map(h => h.w + ' ' + h.m2 + ' m²').join(' + '), hr = (F.hofRechnung || {}).wert || '–'; const ger = F.hofGerechnet || [], fehlt = bau.filter(h => !ger.some(x => x.code === h.w.replace(/ [a-z]+$/, '') && Math.abs(x.m2 - h.m2) <= 0.15 * h.m2));   // (a): Hof-Bauteil aus Stadt-Daten mitgerechnet?
      feld.push(['Hof', hw, 'gerechnet ' + hr + ' · Stadt: ' + hs, fehlt.length ? 'rot' : (F.hofRechnung || {}).status === 'gruen' ? 'grün' : 'gelb', fehlt.length ? fehlt.map(h => h.w + ' ' + h.m2 + ' m²').join(' + ') + ' nicht gerechnet' : bau.length ? bau.map(h => h.w + ' ' + h.m2 + ' m²').join(' + ') + ' aus Stadt-Daten mitgerechnet (ein Beleg, Bauweise nicht gelesen)' : 'G angenommen, nicht gelesen']); } }
  // R202 Anzeige-Vergleich: je Teil der Wahrheit muss der Kopf den vollen Plantext zeigen (Widmung · BK · Höhe m · Bauweise · %), beim Trakt die Trakttiefe
  if (A.anzeige) { const Z = o.plan || []; feld = feld || []; for (const w of A.anzeige) { const tr = /^Trakt/.test(w.teil), kand = Z.filter(z => (z.rolle === 'Trakt') === tr), passt = z => z.wert.startsWith(w.plantext) || z.wert.replace(/BB\d+/, 'BB').startsWith(w.plantext), wort = (w.teil.match(/^Trakt ([A-ZÄÖÜ][\p{L}-]+)/u) || [])[1], t = (wort && kand.find(z => passt(z) && z.titel.includes(wort))) || kand.find(passt), f = [];   // bei Ecken die Zeile der genannten Front
      if (!Z.length) f.push('Kopf zeigt keinen Planinhalt' + (o.quelle === 'raster' ? ' (Raster-Weg, Plandokument nicht gelesen' + (o.felder && o.felder.widmungTrakt ? '; Stadt: ' + o.felder.widmungTrakt.wert : '') + ')' : '')); else if (!t) f.push('Plantext fehlt'); else { if (w.trakttiefe_m != null && !(t.tiefe || []).some(x => x.m === w.trakttiefe_m)) f.push('Trakttiefe ' + w.trakttiefe_m.toFixed(2) + ' fehlt'); if (w.hoehe_m != null && !t.wert.includes(String(w.hoehe_m).replace('.', ',') + ' m')) f.push('Höhe fehlt'); if (w.prozent != null && !t.wert.includes(w.prozent + ' %')) f.push('% fehlt'); if (w.bauweise && !new RegExp(' ' + w.bauweise + '( |$)').test(t.wert)) f.push('Bauweise fehlt'); }
      feld.push([w.teil, w.plantext + (w.trakttiefe_m != null ? ' · Tiefe ' + w.trakttiefe_m.toFixed(2) : ''), t ? t.wert + (t.zusatz ? ' · ' + t.zusatz : '') : kand.map(z => z.wert).join(' / ') || '–', f.length ? 'rot' : t.status === 'gruen' ? 'grün' : 'gelb', f.length ? f.join('; ') : t.status === 'gruen' ? 'vollständig, laut Plandokument (amtlich, R203)' + (t.gemessen ? ' – Trakttiefe gemessen' : '') : 'vollständig, nicht bestätigt']); } }
  if (rot.length) rotN++; zeilen.push({ A, o, ist, rot, fehler, abruf, feld }); if (!hars.length) await new Promise(r => setTimeout(r, 1000));   // höflich warten nur, wenn wirklich die Stadt gefragt wird
}
clearTimeout(wache); await ctx.close(); await br.close();
const z = v => v == null ? '–' : v.toLocaleString('de-AT'), kurz = t => t.length > 110 ? t.slice(0, 107) + '…' : t, ver = [...new Set(zeilen.map(x => x.o && x.o.version).filter(Boolean))].join(', ');
const jetzt = new Date(), zeit = jetzt.toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' }), ziel = basis.startsWith('https://') ? 'live' : 'lokal', aus = [];
aus.push('Live-Prüfung ' + basis + ' · ' + (ver || 'Version nicht gelesen') + ' · Soll-Stand ' + L.stand + ' · ' + jetzt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC', '');
aus.push('| Adresse | Endkunde € | Investor € | Halten € | Quelle | Kopf | Hinweise | Konsole | Abrufe | Ergebnis |', '|---|---|---|---|---|---|---|---|---|---|');
for (const x of zeilen) aus.push('| ' + [x.A.adresse, ...(x.ist || [null, null, null]).map(z), (x.o && x.o.quelle) || '–', (x.o && x.o.kopf) || '–', ((x.o && x.o.hinweise) || []).map(kurz).join(' · ') || '–', (x.fehler || []).length, (x.abruf || []).length, x.rot.length ? 'ROT: ' + x.rot.join('; ') : 'grün'].join(' | ') + ' |');
const einzel = zeilen.flatMap(x => [...(x.fehler || []).map(f => 'Konsole: ' + f), ...(x.abruf || []).map(f => 'Abruf: ' + f)].map(f => '  ' + x.A.adresse + ' · ' + f));   // Einzelheiten zu Konsole-Fehlern und fehlgeschlagenen Abrufen
aus.push(...einzel, '', rotN ? 'ROT: ' + rotN + ' von ' + zeilen.length + ' Adressen weichen ab' : 'GRÜN: ' + zeilen.length + ' von ' + zeilen.length + ' Adressen = Soll');
const fv = zeilen.filter(x => x.feld); if (fv.length) { aus.push('', 'Feldvergleich gegen Eduards Wahrheit (nur Vergleich, R201)', '', '| Adresse | Feld | Wahrheit | Seite | Ampel | Grund |', '|---|---|---|---|---|---|'); fv.forEach(x => x.feld.forEach(f => aus.push('| ' + [x.A.adresse, ...f].join(' | ') + ' |'))); const cnt = k => fv.reduce((a, x) => a + x.feld.filter(f => f[3] === k).length, 0); aus.push('', 'Felder: grün ' + cnt('grün') + ' · gelb ' + cnt('gelb') + ' · rot ' + cnt('rot')); }
if (har) aus.push('Stadt-Antworten aus Aufnahme (' + har + '), keine Stadt-Abfrage');
if (L.version && ver && !ver.includes('v=' + L.version)) aus.push('Hinweis: Seite lädt ' + ver + ', Soll-Datei gilt für v=' + L.version);
console.log(aus.join('\n'));
// R198 (FIX13): Ergebnis zusätzlich als Datei außerhalb des Repos – fester Pfad, kein Name aus Eingaben
const ablage = path.join(os.homedir(), 'qe_planbilder', 'rechner_test');
if (fs.existsSync(ablage)) { fs.writeFileSync(path.join(ablage, 'live_pruefung_letzte.md'), ['# Live-Prüfung (letzter Lauf)', '', '- Uhrzeit: ' + zeit, '- Ziel: ' + ziel + ' (' + basis + ')', '- Version: ' + (ver || 'nicht gelesen') + (L.version ? ' · Soll-Datei für v=' + L.version : ''), '- Ergebnis: ' + (rotN ? 'ROT (' + rotN + ' von ' + zeilen.length + ')' : 'GRÜN (' + zeilen.length + ' von ' + zeilen.length + ')'), '', ...aus.slice(2, 4 + zeilen.length), ...(fv.length ? ['', '## Feldvergleich gegen Eduards Wahrheit (nur Vergleich)', '', '| Adresse | Feld | Wahrheit | Seite | Ampel | Grund |', '|---|---|---|---|---|---|', ...fv.flatMap(x => x.feld.map(f => '| ' + [x.A.adresse, ...f].join(' | ') + ' |'))] : []), '', '## Je Adresse', ...zeilen.map(x => '- ' + x.A.adresse + ': ' + (x.rot.length ? 'ROT – ' + x.rot.join('; ') : 'GRÜN')), '', '## Konsole-Fehler und fehlgeschlagene Abrufe', ...(einzel.length ? einzel.map(e => '-' + e.slice(1)) : ['- keine']), ''].join('\n')); console.log('Ergebnis geschrieben: ~/qe_planbilder/rechner_test/live_pruefung_letzte.md'); }
else console.log('Ergebnis nicht geschrieben: Ordner ~/qe_planbilder/rechner_test fehlt');
process.exit(rotN ? 1 : 0);
