/* Baumodell-Test (Auftrag PROMPT_BAUMODELL_1, 13.12.2026): erzeugt für den festen Test-Satz das Baumodell und lässt die Prüfungen laufen.
   node tools/rechner/baumodell_test.mjs [ausgabe-ordner]     0 Stadt-Abfragen (nur Dateien im Repo). Exit 1, wenn ein Modell nicht erzeugt werden kann. */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { rechne, pruefeDaten, paketFehler } from '../../maske.js';
import { baumodell, pruefeBaumodell } from '../../baumodell.mjs';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const D = pruefeDaten({ gb: J(R + '/daten/gesetzbuch.json'), ehl: J(R + '/daten/markt/ehl_2025.json'), spm: J(R + '/daten/markt/stellplatz_miete.json') });
const pd = J(R + '/daten/vektor/pd8166.json'); { const f = paketFehler(pd); if (f) { console.error('ABBRUCH (M36): ' + f); process.exit(2); } }
const satz = J(R + '/tools/rechner/baumodell_testsatz.json'), aus = process.argv[2] || os.homedir() + '/qe_planbilder/rechner_test/baumodell';
fs.mkdirSync(aus, { recursive: true });
// Kataster-Kachel + Ring-Dekodierung wie in start.js (kataster/16)
const kKachel = (lon, lat, z) => { const n = 2 ** z, la = lat * Math.PI / 180; return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)]; };
const kRing = fl => { const r = []; let x = 0, y = 0; for (let i = 0; i + 1 < fl.length; i += 2) { x += fl[i]; y += fl[i + 1]; r.push([x / 1e7, y / 1e7]); } return r; };
function polys(b) { const pts = b.teile.flatMap(t => (t.ring || []).flat()), c = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length], [tx, ty] = kKachel(c[0], c[1], 16), want = new Set(b.gnr.map(String)), out = [], da = new Set();
  for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const f = `${R}/kataster/16/${tx + dx}_${ty + dy}.json`; if (!fs.existsSync(f)) continue;
    for (const rec of J(f)) if (String(rec[0]).replace(/^0+/, '') === String(b.kg) && want.has(String(rec[1])) && !da.has(rec[1])) { da.add(rec[1]); (rec[3] || []).forEach(pg => out.push(pg.map(kRing))); }
    if (da.size === want.size) break; }
  return out; }
const zeilen = [], fehlt = new Map(); let kaputt = 0;
for (const f of satz.faelle) {
  if (!f.adresse) { zeilen.push({ fall: f.fall, adresse: '–', pr: null, grund: f.grund }); continue; }
  const b = pd.bauplaetze.find(x => (x.adressen || []).some(a => a === f.adresse || a.startsWith(f.adresse + ' ')));
  if (!b) { console.log('✗', f.adresse, 'nicht im Paket'); kaputt++; continue; }
  const r = rechne({ ...JSON.parse(JSON.stringify(b.E)), masse: 'vektor', bezirk: 2, grundbuch: b.m2 }, D, {});
  const m = baumodell(r, { adresse: f.adresse, kg: b.kg, gnr: b.gnr, pd: pd.pd, grundbuch_m2: b.m2, polys: polys(b), teile: b.teile, E: b.E });
  if (!m) { console.log('✗', f.adresse, 'kein Modell'); kaputt++; continue; }
  const pr = pruefeBaumodell(m); m.pruefung = pr;
  fs.writeFileSync(path.join(aus, f.adresse.replace(/[^A-Za-z0-9ÄÖÜäöüß]+/g, '_') + '.json'), JSON.stringify(m, null, 1));
  m.fehlt.forEach(x => { const k = x.feld.replace(/\[[^\]]*\]/g, '[…]'); if (!fehlt.has(k)) fehlt.set(k, { grund: x.grund, wo: [] }); fehlt.get(k).wo.push(f.adresse); });
  zeilen.push({ fall: f.fall, adresse: f.adresse, pr, m });
}
const ids = [...new Set(zeilen.flatMap(z => (z.pr || []).map(p => p.id)))], name = id => zeilen.flatMap(z => z.pr || []).find(p => p.id === id).name;
console.log('| Prüfung | ' + zeilen.map(z => z.fall + (z.adresse !== '–' ? ' (' + z.adresse + ')' : '')).join(' | ') + ' |'); console.log('|---|' + zeilen.map(() => '---').join('|') + '|');
ids.forEach(id => console.log('| ' + id + ' ' + name(id) + ' | ' + zeilen.map(z => { const p = (z.pr || []).find(x => x.id === id); return p ? p.status : z.pr ? '–' : 'keine Adresse'; }).join(' | ') + ' |'));
console.log('\nEinzelheiten:'); zeilen.forEach(z => (z.pr || []).forEach(p => console.log('  ' + z.adresse + ' · ' + p.id + ' ' + p.status + ' · ist ' + (p.ist ?? '–') + ' · soll ' + (p.soll ?? '–') + (p.grund ? ' · ' + p.grund : ''))));
console.log('\nModell-Umfang:'); zeilen.filter(z => z.m).forEach(z => console.log('  ' + z.adresse + ': Grundstück ' + z.m.grundstueck.flaeche_kataster_m2 + ' m² (Grundbuch ' + z.m.grundstueck.grundbuch_m2 + ', ' + z.m.grundstueck.abw_grundbuch_pct + ' %) · Zonen ' + z.m.zonen.length + ' · Trakte ' + z.m.trakte.length + ' (' + z.m.trakte.map(t => t.anbau || 'Lage fehlt').join(', ') + ') · Balkon-Fronten ' + z.m.vorbauten.balkone.length + ' · Erker ' + z.m.vorbauten.erker.length + ' · Terrassen ' + z.m.vorbauten.terrassen.length + ' · Stellplätze ' + z.m.garage.stellplaetze));
console.log('\nFehlt im Rechner:'); [...fehlt].forEach(([k, v]) => console.log('  ' + k + ' — ' + v.grund + ' [' + v.wo.length + ' von ' + zeilen.filter(z => z.m).length + ']'));
console.log('\nModelle: ' + aus); process.exit(kaputt ? 1 : 0);
