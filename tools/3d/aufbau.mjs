/* 3D-Massenmodell-Prototyp Darwingasse (Prototyp, seit 13.12.2026 mit Eduards Freigabe online unter /tools/3d/darwingasse.html).
   Setzt auf die BESTEHENDE Rechner-Geometrie auf: rechne() + geometrie() aus maske.js.
   Keine neue Geometrie – nur die Werte, die der Rechner heute liefert (Footprint-Rechtecke je Ebene, FOK-Höhen).
   Three.js lokal (lib/three.module.min.js, CSP self). Orbit-Steuerung selbst, keine Bibliothek. */
import { baue } from './modell.mjs?v=2';
import { rechne, geometrie, pruefeDaten, paketFehler } from '../../maske.js';

const ADRESSE = new URLSearchParams(location.search).get('adr') || 'Darwingasse 7';
const $ = s => document.querySelector(s);
const jget = async p => (await fetch(p)).json();

// Kataster-Kachel + Ring-Dekodierung wie in start.js
const kKachel = (lon, lat, z) => { const n = 2 ** z, la = lat * Math.PI / 180; return [Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(la) + 1 / Math.cos(la)) / Math.PI) / 2 * n)]; };
const kRing = fl => { const r = []; let x = 0, y = 0; for (let i = 0; i + 1 < fl.length; i += 2) { x += fl[i]; y += fl[i + 1]; r.push([x / 1e7, y / 1e7]); } return r; };


async function main() {
  // --- Daten laden (Gesetzbuch, Markt) + Bauplatz Darwingasse 7 ---
  const D = pruefeDaten({ gb: await jget('/daten/gesetzbuch.json'), ehl: await jget('/daten/markt/ehl_2025.json'), spm: await jget('/daten/markt/stellplatz_miete.json') });
  const pd = await jget('/daten/vektor/pd8166.json'); { const f = paketFehler(pd); if (f) throw new Error(f); }   // M36: veraltetes Paket wird nicht gezeigt
  const b = pd.bauplaetze.find(x => (x.adressen || []).some(a => a.startsWith(ADRESSE)));
  const trakt = b.teile.find(t => t.rolle === 'Trakt' || /Trakt/.test(t.name || ''));

  // --- echtes Katasterpolygon (g.polys) der Grundstücke des Bauplatzes aus dem lokalen Kataster-Cache ---
  const c0 = trakt.ring[0].reduce((s, p) => [s[0] + p[0] / trakt.ring[0].length, s[1] + p[1] / trakt.ring[0].length], [0, 0]);
  const [tx, ty] = kKachel(c0[0], c0[1], 16);
  const kachel = await jget(`/kataster/16/${tx}_${ty}.json`);
  const want = new Set(b.gnr.map(String));
  const gPolys = []; for (const rec of kachel) if (rec[0] === '0' + b.kg || rec[0] === b.kg || rec[0].replace(/^0+/, '') === String(b.kg)) { if (want.has(String(rec[1]))) (rec[3] || []).forEach(pg => gPolys.push(pg.map(kRing))); }

  // --- Rechner + Geometrie-Schnittstelle (Teil 1) ---
  const r = rechne({ ...JSON.parse(JSON.stringify(b.E)), masse: 'vektor', bezirk: 2, grundbuch: b.m2 }, D, {});
  const geo = geometrie(r);
  // --- Modell zeichnen (Baustein modell.mjs – derselbe wie im Abschnitt „Der Plan wird zum Haus“ der Startseite, R222) ---
  baue($('#szene'), { r, geo, gPolys, gb: D.gb, adresse: ADRESSE, grundFl: b.m2,
    ui: { stand: (n, von, fertig) => { $('#stand').textContent = fertig ? 'fertig' : `Geschoß ${n} / ${von}`; }, kopf: h => { $('#kopf').innerHTML = h; } } });
  window.__ready = true;
}
main().catch(e => { document.querySelector('#kopf').textContent = 'Fehler: ' + e.message; window.__err = String(e && e.stack || e); console.error(e); });
