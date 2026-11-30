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
for (const A of L.adressen) {
  if (!ADR.test(A.adresse)) { zeilen.push({ A, rot: ['Adresse ungültig'] }); rotN++; continue; }
  const pg = await br.newPage(), fehler = [], abruf = [];
  pg.on('console', m => { if (m.type() === 'error') fehler.push(m.text().slice(0, 120)); });
  pg.on('pageerror', e => fehler.push(String(e).slice(0, 120)));
  pg.on('requestfailed', r => abruf.push(r.url().slice(0, 100)));
  pg.on('response', r => { if (r.status() >= 400) abruf.push(r.status() + ' ' + r.url().slice(0, 100)); });
  const lies = async () => { const o = { werte: [], hinweise: [], kopf: null, quelle: null, version: null };
    for (const f of pg.frames()) { if (!f.url().startsWith(basis)) continue;
      const x = await f.evaluate(() => { const t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim(), q = s => [...document.querySelectorAll(s)];
        return { werte: q('.qm-top > div').map(d => ({ name: t(d.querySelector('span')), wert: t(d.querySelector('b')) })),
          hinweise: [...q('.qm-rotbox').map(e => 'ROT ' + t(e)), ...q('.qm-emp').filter(e => /^Hinweis:/.test(t(e))).map(t), ...q('.qm-or').map(t), ...q('#resFakten .qe-flh .g-ct').map(e => 'Kopf gelb: ' + t(e)), ...q('.qm-gelb').map(e => /ohne Kursbeispiel/.test(t(e)) ? 'gelb: ohne Kursbeispiel – nach Gesetz' : '').filter(Boolean)],
          kopf: t(document.querySelector('#resFakten .g-card .g-ct')), quelle: (document.getElementById('resMaske') || { dataset: {} }).dataset.quelle || null,
          version: (q('script[src*="start.js"]')[0] || { getAttribute: () => null }).getAttribute('src') }; }).catch(() => null);
      if (!x) continue; if (x.werte.length) o.werte = x.werte; x.hinweise.forEach(h => { if (!o.hinweise.includes(h)) o.hinweise.push(h); }); o.kopf = o.kopf || x.kopf || null; o.quelle = o.quelle || x.quelle; o.version = o.version || x.version; }
    return o; };
  let o = { werte: [] };
  try { await pg.goto(basis + '/?adresse=' + encodeURIComponent(A.adresse), { waitUntil: 'load', timeout: 60000 });
    for (let i = 0; i < 45 && !(o.werte.length || (o.hinweise || []).some(h => /^Keine Rechnung/.test(h))); i++) { await pg.waitForTimeout(2000); o = await lies(); }
    await pg.waitForTimeout(2000); o = await lies(); } catch (e) { fehler.push('Aufruf: ' + String(e).slice(0, 100)); }
  await pg.close();
  const ist = ['Endkunden', 'Investor', 'Halten'].map(n => { const w = (o.werte || []).find(v => v.name.includes(n)); return w ? eur(w.wert) : null; }), rot = [];
  if (A.soll) A.soll.forEach((s, i) => { if (ist[i] !== s) rot.push(['Endkunde', 'Investor', 'Halten'][i] + ' ' + ist[i] + ' ≠ Soll ' + s); }); else rot.push('kein Soll');
  if (A.quelle && o.quelle !== A.quelle) rot.push('Quelle ' + o.quelle + ' ≠ ' + A.quelle);
  if (A.kopf && !(o.kopf || '').startsWith(A.kopf)) rot.push('Kopf „' + o.kopf + '“ ≠ „' + A.kopf + '“');
  (A.hinweis || []).forEach(h => { if (!(o.hinweise || []).some(x => x.includes(h))) rot.push('Hinweis fehlt: ' + h); });
  if ((o.hinweise || []).some(h => h.startsWith('ROT')) && !A.rotErlaubt) rot.push('roter Hinweis');
  if (fehler.length) rot.push(fehler.length + ' Konsole-Fehler'); if (abruf.length) rot.push(abruf.length + ' Abrufe fehlgeschlagen');
  if (rot.length) rotN++; zeilen.push({ A, o, ist, rot, fehler, abruf }); await new Promise(r => setTimeout(r, 1000));
}
await br.close();
const z = v => v == null ? '–' : v.toLocaleString('de-AT'), kurz = t => t.length > 110 ? t.slice(0, 107) + '…' : t, ver = [...new Set(zeilen.map(x => x.o && x.o.version).filter(Boolean))].join(', ');
const jetzt = new Date(), zeit = jetzt.toLocaleString('de-AT', { dateStyle: 'short', timeStyle: 'short' }), ziel = basis.startsWith('https://') ? 'live' : 'lokal', aus = [];
aus.push('Live-Prüfung ' + basis + ' · ' + (ver || 'Version nicht gelesen') + ' · Soll-Stand ' + L.stand + ' · ' + jetzt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC', '');
aus.push('| Adresse | Endkunde € | Investor € | Halten € | Quelle | Kopf | Hinweise | Konsole | Abrufe | Ergebnis |', '|---|---|---|---|---|---|---|---|---|---|');
for (const x of zeilen) aus.push('| ' + [x.A.adresse, ...(x.ist || [null, null, null]).map(z), (x.o && x.o.quelle) || '–', (x.o && x.o.kopf) || '–', ((x.o && x.o.hinweise) || []).map(kurz).join(' · ') || '–', (x.fehler || []).length, (x.abruf || []).length, x.rot.length ? 'ROT: ' + x.rot.join('; ') : 'grün'].join(' | ') + ' |');
const einzel = zeilen.flatMap(x => [...(x.fehler || []).map(f => 'Konsole: ' + f), ...(x.abruf || []).map(f => 'Abruf: ' + f)].map(f => '  ' + x.A.adresse + ' · ' + f));   // Einzelheiten zu Konsole-Fehlern und fehlgeschlagenen Abrufen
aus.push(...einzel, '', rotN ? 'ROT: ' + rotN + ' von ' + zeilen.length + ' Adressen weichen ab' : 'GRÜN: ' + zeilen.length + ' von ' + zeilen.length + ' Adressen = Soll');
if (L.version && ver && !ver.includes('v=' + L.version)) aus.push('Hinweis: Seite lädt ' + ver + ', Soll-Datei gilt für v=' + L.version);
console.log(aus.join('\n'));
// R198 (FIX13): Ergebnis zusätzlich als Datei außerhalb des Repos – fester Pfad, kein Name aus Eingaben
const ablage = path.join(os.homedir(), 'qe_planbilder', 'rechner_test');
if (fs.existsSync(ablage)) { fs.writeFileSync(path.join(ablage, 'live_pruefung_letzte.md'), ['# Live-Prüfung (letzter Lauf)', '', '- Uhrzeit: ' + zeit, '- Ziel: ' + ziel + ' (' + basis + ')', '- Version: ' + (ver || 'nicht gelesen') + (L.version ? ' · Soll-Datei für v=' + L.version : ''), '- Ergebnis: ' + (rotN ? 'ROT (' + rotN + ' von ' + zeilen.length + ')' : 'GRÜN (' + zeilen.length + ' von ' + zeilen.length + ')'), '', ...aus.slice(2, 4 + zeilen.length), '', '## Je Adresse', ...zeilen.map(x => '- ' + x.A.adresse + ': ' + (x.rot.length ? 'ROT – ' + x.rot.join('; ') : 'GRÜN')), '', '## Konsole-Fehler und fehlgeschlagene Abrufe', ...(einzel.length ? einzel.map(e => '-' + e.slice(1)) : ['- keine']), ''].join('\n')); console.log('Ergebnis geschrieben: ~/qe_planbilder/rechner_test/live_pruefung_letzte.md'); }
else console.log('Ergebnis nicht geschrieben: Ordner ~/qe_planbilder/rechner_test fehlt');
process.exit(rotN ? 1 : 0);
