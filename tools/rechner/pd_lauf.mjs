/* PLAN-3 (R212-Tor): rechnet der Rechner JEDEN Bauplatz einer Vektor-Datei? Allgemein für jedes Plandokument, keine Adresswerte.
   node tools/rechner/pd_lauf.mjs pd8311.json [bezirk] [ziel.json]
   Je Bauplatz: rechne(E) wie live (masse 'vektor', Grundbuch = m² der Datei) → ok, keine NaN, Grundwerte ≥ 0, Geschoße/DG je Trakt.
   Exit 0 = jeder Bauplatz liefert einen Ergebnisblock (auch „nicht gerechnet“ mit Grund aus dem Plandokument). */
import fs from 'node:fs'; import path from 'node:path';
import { rechne, pruefeDaten, html, paketFehler } from '../../maske.js';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const D = pruefeDaten({ gb: J(R + '/daten/gesetzbuch.json'), ehl: J(R + '/daten/markt/ehl_2025.json'), spm: J(R + '/daten/markt/stellplatz_miete.json') });
const [datei, bezirk = '15', ziel] = process.argv.slice(2), V = J(R + '/daten/vektor/' + datei), fe = paketFehler(V);
if (fe) { console.error('ABBRUCH (M36): ' + fe); process.exit(2); }
const P = { ekAnkauf: .2, ekBau: .2, zins: .0285, moAnkauf: 45, moBau: 24, gewinn: null, bau: 3000, garageEur: 1500, preisVerkauf: 1, preisMiete: 1, rendite: .04, weg: 80, gbStand: '' };
const out = [], c = { gerechnet: 0, nachGesetz: 0, nichtGerechnet: 0, kaputt: 0 };
for (const b of V.bauplaetze) {
  let r, h, fehler = null;
  try { r = rechne({ ...JSON.parse(JSON.stringify(b.E)), masse: 'vektor', bezirk: +bezirk, grundbuch: b.m2 }, D, {}); h = html(r, P); } catch (e) { fehler = String(e && e.message || e); }
  if (!fehler && r && !r.ok && r.orange) { c.nichtGerechnet++; out.push({ bauplatz: b.adressen.join(' = '), m2: b.m2, leer: r.orange, trakte: [], grundwert: [] }); continue; }   // 17.12.: „Keine Rechnung“ mit Grund (z. B. Bausperre § 8 BO) = Ergebnisblock
  if (fehler || !r.ok || /NaN|undefined/.test(h) || r.Vn.some(v => !(v.grundwert >= 0) || !(v.gik >= 0))) { c.kaputt++; out.push({ bauplatz: b.adressen.join(' = '), kaputt: fehler || 'NaN/undefined oder Grundwert < 0' }); continue; }
  if (r.leer) c.nichtGerechnet++; else if (r.w.ohneKurs) c.nachGesetz++; else c.gerechnet++;
  out.push({ bauplatz: b.adressen.join(' = '), m2: b.m2, vorlage: r.w.vorlage, untertyp: r.w.untertyp, leer: r.leer || null, ohneKurs: r.w.ohneKurs || null,
    trakte: r.Rg.map(g => ({ name: g.name, gh: +g.ghS.toFixed(2), eg: +g.eg.toFixed(2), geschosse: g.nV, dg: g.tops.length })),
    wnf: Math.round(r.w.wnf || 0), we: r.w.we || 0, stpl: r.w.stpl || 0, grundwert: r.Vn.map(v => Math.round(v.grundwert)), gelb: r.gelb.length, rot: r.rot.length });
}
console.log(`${datei}: ${V.bauplaetze.length} Bauplätze · Ergebnisblock ${V.bauplaetze.length - c.kaputt} · ${JSON.stringify(c)}`);
out.filter(x => x.kaputt).forEach(x => console.log('   KAPUTT ' + x.bauplatz + ': ' + x.kaputt));
if (ziel) fs.writeFileSync(ziel, JSON.stringify(out, null, 1));
process.exit(c.kaputt ? 1 : 0);
