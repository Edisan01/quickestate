/* R198 Live-Prüfung als Skript (FIX8, Eduard 30.11.): Adressliste aufrufen, eingebettete Rahmen lesen,
   drei Grundwerte + Quelle + Kopf + Hinweise auslesen, Konsole-Fehler und fehlgeschlagene Abrufe zählen.
   node tools/rechner/live_pruefung.mjs [basis]      basis = https://quickestate.at (Standard) oder http://127.0.0.1:<port>
   Soll-Werte: tools/rechner/live_adressen.json (letzte grüne Live-Prüfung). Abweichung = rot, Exit 1. Ausgabe: Markdown-Tabelle.
   Braucht Playwright: npm-Paket „playwright“ oder das Python-Paket (bringt den node-Treiber mit). 1 Adresse je Sekunde (höflich). */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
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
console.log('Live-Prüfung ' + basis + ' · ' + (ver || 'Version nicht gelesen') + ' · Soll-Stand ' + L.stand + ' · ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC\n');
console.log('| Adresse | Endkunde € | Investor € | Halten € | Quelle | Kopf | Hinweise | Konsole | Abrufe | Ergebnis |\n|---|---|---|---|---|---|---|---|---|---|');
for (const x of zeilen) console.log('| ' + [x.A.adresse, ...(x.ist || [null, null, null]).map(z), (x.o && x.o.quelle) || '–', (x.o && x.o.kopf) || '–', ((x.o && x.o.hinweise) || []).map(kurz).join(' · ') || '–', (x.fehler || []).length, (x.abruf || []).length, x.rot.length ? 'ROT: ' + x.rot.join('; ') : 'grün'].join(' | ') + ' |');
for (const x of zeilen) [...(x.fehler || []).map(f => 'Konsole: ' + f), ...(x.abruf || []).map(f => 'Abruf: ' + f)].forEach(f => console.log('  ' + x.A.adresse + ' · ' + f));   // Einzelheiten zu Konsole-Fehlern und fehlgeschlagenen Abrufen
console.log('\n' + (rotN ? 'ROT: ' + rotN + ' von ' + zeilen.length + ' Adressen weichen ab' : 'GRÜN: ' + zeilen.length + ' von ' + zeilen.length + ' Adressen = Soll'));
if (L.version && ver && !ver.includes('v=' + L.version)) console.log('Hinweis: Seite lädt ' + ver + ', Soll-Datei gilt für v=' + L.version);
process.exit(rotN ? 1 : 0);
