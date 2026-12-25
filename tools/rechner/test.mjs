/* Prüfläufe Rechner v4 (Auftrag RECHNER-GESETZBUCH Teil 3). Kurs-Testwerte liegen außerhalb des Repos.
   node tools/rechner/test.mjs kurs [pfad/kurs.json]   → Modus „kurs“ exakt + Modus „geltend“ mit Abweichungen */
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { rechne, pruefeDaten, zahl, vektorTreffer, vektorGrund, schnitt, html, paketFehler } from '../../maske.js';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
export const D = pruefeDaten({ gb: J(R + '/daten/gesetzbuch.json'), ehl: J(R + '/daten/markt/ehl_2025.json'), spm: J(R + '/daten/markt/stellplatz_miete.json') });
export const HOME = os.homedir() + '/qe_planbilder/';
const VJ = f => { const d = J(f), e = paketFehler(d); if (e) { console.error('ABBRUCH (M36): ' + e); process.exit(2); } return d; };   // Vektor-Paket nur mit Regelstand ≥ R203
export function wert(r, k) {   // benannter Wert aus dem Ergebnis
  const lv = n => r.G.find(g => g.name === n || g.name.startsWith(n + ' '));
  if (k === 'gh') return r.fluegel[0].gh; if (k === 'first') return r.Rg[0].dMax; if (k === 'balkonJeGeschoss') return r.G[1].balkW; if (k === 'nfSumme') return r.G.reduce((a, g) => a + g.net, 0);
  if (k.startsWith('netto.')) return lv(k.slice(6)).net; if (k.startsWith('bgf.')) return lv(k.slice(4)).bgf; if (k.startsWith('fak.')) return lv(k.slice(4, -1)).fak * 100;
  if (k.startsWith('kk.')) { const n = k.slice(3).replace('%', ''), v = r.kk[n] != null ? r.kk[n] : r.kk.K[n]; return k.endsWith('%') ? v * 100 : v; }
  return r.w[k];
}
const tol = (k, s) => /%$/.test(k) ? 0.006 : Number.isInteger(s) && Math.abs(s) > 5000 ? 1 : 0.0101;
const GRUND = { geschosse: 'R112 (÷ 2,90 statt Kurs-Raster)', dg: 'R182 (DG 3,00 / oberstes 3,20) · R113', gh: 'R143 / GB-08', first: 'R113', erker: 'R148 / GB-14 (Erker überall wo erlaubt)', balkonJeGeschoss: 'GB-14 (⅔ über G) · R168 (Austritt)', wnfOb: 'R151 (errechnet) · R148', wnfObBalk: 'R151 · R148 · R168', wnf: 'R151 · R148 · R132', egNet: 'R151', egRest: 'R132 · R151 · R153', nfGesamt: 'R151 · R132', nfSumme: 'R151',
  we: 'R139 · R132 (EG Wohnen)', garNetto: 'R159 · R133 · R160 · GB-40 · GB-13', stplRech: 'R159 · R133', stpl: 'R159 · R133', pflicht: 'R145 · R134 / GB-18 (Zone)', abloese: 'R134 · GB-19', a10: 'GB-13 / R144 (15 %, 5 m²)', eck75: 'R157 / GB-09 · GB-10', trakt: '–', hof: '–', bauwerk: 'R154 (3.000 / 1.500 €)', baukosten: 'R154 · R175', nachhaltig: 'R155 (EHL) · R136 · R137 / GB-26' };
if (process.argv[2] === 'gb') {   // Abgleich daten/gesetzbuch.json ↔ Gesetzbuch der Aufsicht (Quelle der Wahrheit, CLAUDE.md Pflicht-Ablauf): 0 Unterschiede
  const q = J(process.argv[3] || HOME + 'GESETZBUCH.json'), r = J(R + '/daten/gesetzbuch.json'), u = [], S = o => JSON.stringify(o);
  Object.keys({ ...q, ...r }).filter(k => k !== 'eintraege').forEach(k => { if (S(q[k]) !== S(r[k])) u.push('Kopf ' + k); });
  const A = Object.fromEntries(q.eintraege.map(e => [e.id, e])), B = Object.fromEntries(r.eintraege.map(e => [e.id, e]));
  Object.keys({ ...A, ...B }).forEach(id => { if (!A[id]) u.push(id + ': nur im Repo'); else if (!B[id]) u.push(id + ': fehlt im Repo'); else Object.keys({ ...A[id], ...B[id] }).forEach(k => { if (S(A[id][k]) !== S(B[id][k])) u.push(id + '.' + k); }); });
  if (S(q.eintraege.map(e => e.id)) !== S(r.eintraege.map(e => e.id))) u.push('Reihenfolge der Einträge');
  console.log('Gesetzbuch-Abgleich: ' + q.eintraege.length + ' ↔ ' + r.eintraege.length + ' Einträge · Unterschiede: ' + u.length); u.forEach(x => console.log('   ' + x)); process.exit(u.length ? 1 : 0);
}
if (process.argv[2] === 'kurs') {
  const K = J(process.argv[3] || HOME + 'rechner_test/kurs.json'); let fehler = 0, n = 0; const out = [], abw = [];
  for (const b of K.beispiele) {
    const r = rechne(JSON.parse(JSON.stringify(b.E)), D, { modus: 'kurs', P: b.param }), g = rechne(JSON.parse(JSON.stringify(b.E)), D, {});
    if (!r.ok) { console.log('✗', b.name, r.orange); fehler++; continue; }
    let ok = 0; const z = [];
    for (const [k, s] of Object.entries(b.soll)) { let v; try { v = wert(r, k); } catch (e) { v = NaN; } const gut = Math.abs(v - s) <= ((b.toleranz || {})[k] || tol(k, s)) + 1e-9; n++; if (gut) ok++; else fehler++; z.push({ k, soll: s, ist: v, gut });
      if (!k.startsWith('kk.') && !k.startsWith('netto.') && !k.startsWith('bgf.') && !k.startsWith('fak.')) { let gv; try { gv = g.ok ? wert(g, k) : null; } catch (e) { gv = null; } if (k === 'eck75' && g.ok && g.w.eckOffen) abw.push({ bsp: b.name, k, kurs: s, geltend: 'wird geprüft (Kurswert bleibt)', grund: g.w.eckZeile }); else if (gv != null && Math.abs(gv - s) > tol(k, s)) abw.push({ bsp: b.name, k, kurs: s, geltend: gv, grund: GRUND[k] || '?' }); } }
    console.log((ok === z.length ? '✓' : '✗') + ' ' + b.name + ': ' + ok + ' von ' + z.length); z.filter(x => !x.gut).forEach(x => console.log('    ' + x.k + ' Soll ' + x.soll + ' Ist ' + x.ist));
    out.push({ name: b.name, quelle: b.quelle, ok, n: z.length, z, geltend: g.ok ? { vorlage: g.w.vorlage, Vn: g.Vn.map(v => ({ id: v.id, grundwert: Math.round(v.grundwert), g: v.g, gik: Math.round(v.gik) })), empfehlung: g.w.empfehlung, gelb: g.gelb } : { orange: g.orange } });
  }
  const zt = [['2.85', 2.85], ['2,85', 2.85], ['431.906', 431906], ['1.234,5', 1234.5], ['3000', 3000], ['abc', null]].map(([a, b]) => zahl(a) === b); if (zt.includes(false)) { fehler++; console.log('✗ Zahl-Eingabe', zt); } else console.log('✓ Zahl-Eingabe „2.85“ = 2,85 % (M12)');
  fs.writeFileSync(HOME + 'rechner_test/ergebnis_kurs.json', JSON.stringify({ out, abw }, null, 1));
  console.log(fehler ? 'FEHLER ' + fehler + ' von ' + n : 'KURS_OK ' + n + ' von ' + n + ' Werten'); process.exit(fehler ? 1 : 0);
}
/* node tools/rechner/test.mjs eck <geo.json> <wirt.json>   → Alliiertenstraße 12 gegen eck_calc.py / eck_wirt.py
   node tools/rechner/test.mjs alle [bezirk]                 → alle Bauplätze aus PRUEFTEAM_2911/zuordnung_neu.json */
import { ausPaket, klassen, strasse75, teileAnzeige } from './paket_eingang.mjs';
const ROEM = { I: 1, II: 2, III: 3, IV: 4, V: 5 }, BKMAX = Object.fromEntries(Object.entries(D.gb.eintraege.find(e => e.id === 'GB-06').werte).filter(([k]) => ROEM[k]).map(([k, v]) => [ROEM[k], v[1]]));
const ZU = () => J(HOME + 'PRUEFTEAM_2911/zuordnung_neu.json');
if (process.argv[2] === 'eck') {
  const geo = J(process.argv[3]), wi = J(process.argv[4]), z = ZU().find(x => /^Alliiertenstraße 12 /.test(x.bauplatz)), p = J(HOME + z.ordner + '/paket.json');
  const E = () => { const e = ausPaket(p, klassen(z), { bezirk: 2 }, BKMAX); e.bestand = { m2: e.trakt, hoehe: 15 }; e.trakt = null; return e; };   // Abbruch wie eck_wirt (Trakt × 15 m), Trakt als Rechtecke wie eck_calc
  const A = rechne(E(), D, { P: { dgGeschoss: 2.9, dgTop: 3.1, nStiegen: 1, liftSchacht: 2.9, liftVor: 0, schachtFix: 1.2, zufahrt: 'rampe' } }), Gl = rechne(E(), D, { P: { zufahrt: 'rampe' } });
  const fl = r => ({ A: r.Rg[0], E: r.Rg[1], S: r.Rg[2] }), ar = x => (x.x1 - x.x0) * (x.y1 - x.y0), Z = [];
  const zl = (name, soll, a, g, pflicht) => Z.push({ name, soll, annahmen: a, geltend: g, dA: soll ? (a - soll) / soll * 100 : 0, dG: soll ? (g - soll) / soll * 100 : 0, pflicht: !!pflicht });
  ['A', 'E', 'S'].forEach(k => zl('Flügel ' + k + ' m²', geo.fl[k], ar(fl(A)[k]), ar(fl(Gl)[k]), 1)); zl('Trakt m²', geo.fl.trakt, A.w.trakt, Gl.w.trakt, 1);
  for (let L = 0; L < 8; L++) { zl('Ebene ' + L + ' BGF', geo.lev[L].bgf, A.G[L].bgf, Gl.G[L].bgf, 1); zl('Ebene ' + L + ' Umfang', geo.lev[L].u, A.G[L].u, Gl.G[L].u, 1); }
  const va = id => r => r.Vn.find(v => v.id === id);
  [['§ 76(10a) m²', wi.A10, r => r.w.a10], ['Hof m²', wi.HOF, r => r.w.hof], ['BGF gesamt', wi.BGF, r => r.w.bgf], ['WNF (ohne Balkone, mit Erker)', wi.WNF, r => r.w.wnf], ['Balkone m²', wi.BALK, r => r.w.balkon], ['Verkaufsfläche', wi.VK, r => r.w.vk], ['Wohnungen', wi.WE, r => r.w.we],
    ['Pflicht 100 %', wi.pf100, r => r.w.pflicht100], ['Pflicht Zone', wi.pfZ, r => r.w.pflicht], ['Fahrradplätze', wi.fr, r => r.w.fahrrad], ['Fahrrad m²', wi.FA, r => r.w.fahrradM2], ['Garage brutto', wi.GBR, r => r.w.garBrutto], ['Garage netto', wi.gn, r => r.w.garNetto], ['Stellplätze', wi.sp, r => r.w.stpl], ['Ablöse Stück', wi.abl, r => r.w.abloese],
    ['Abbruch €', wi.ABB, r => r.w.abbruch], ['Baukosten €', wi.BK, r => r.w.baukosten], ['Errichtung netto €', wi.EN, r => va('b')(r).K.en], ['Errichtung brutto €', wi.res.GIK_V1.en, r => va('a')(r).K.en],
    ['Ertrag Endkunde €', wi.ERTRAG, r => va('a')(r).ertrag], ['Grundwert Endkunde (Kosten brutto) €', wi.res.GIK_V1.kp, r => va('a')(r).grundwert], ['GIK Endkunde €', wi.res.GIK_V1.gik, r => va('a')(r).gik]].forEach(([n, s, f]) => zl(n, s, f(A), f(Gl)));
  Z.forEach(x => console.log((x.pflicht ? (Math.abs(x.dA) <= 1 ? '✓' : '✗') : ' ') + ' ' + x.name.padEnd(38) + String(Math.round(x.soll * 100) / 100).padStart(13) + String(Math.round(x.annahmen * 100) / 100).padStart(13) + (x.dA.toFixed(2) + ' %').padStart(10) + String(Math.round(x.geltend * 100) / 100).padStart(13) + (x.dG.toFixed(2) + ' %').padStart(10)));
  console.log(Gl.w.eckZeile); console.log('Geschoße geltend:', Gl.Rg.map(r => r.name + ' ' + r.nV + '+' + r.tops.length + ' DG ' + r.tops.map(t => t.toFixed(2))).join(' | '), '· Stiegen', Gl.w.nSt, '· RG-Faktor', (Gl.G[1].fak * 100).toFixed(1), '%');
  console.log(Gl.Vn.map(v => v.id + ' ' + v.name + ': Grundwert ' + Math.round(v.grundwert) + ' · GIK ' + Math.round(v.gik) + ' · Fehlbetrag ' + Math.round(v.fehl) + (v.id === 'c' && v.halten && v.halten.ekRendite != null ? ' · Rendite auf EK ' + (v.halten.ekRendite * 100).toFixed(2) + ' %' : '')).join('\n'), '\nEmpfehlung', Gl.w.empfehlung, '\ngelb:', Gl.gelb.join(' | '));
  fs.writeFileSync(HOME + 'rechner_test/ergebnis_eck.json', JSON.stringify({ Z, eck: Gl.w.eckZeile, Vn: Gl.Vn.map(v => ({ id: v.id, name: v.name, grundwert: v.grundwert, gik: v.gik, g: v.g, ertrag: v.ertrag, fehl: v.fehl, ohneGewinn: !!v.ohneGewinn, ekRendite: v.halten ? v.halten.ekRendite : null })), RC: Gl.RC, w: Gl.w, gelb: Gl.gelb }, null, 1));
  const f = Z.filter(x => x.pflicht && Math.abs(x.dA) > 1).length; console.log(f ? 'FEHLER ' + f : 'ECK_OK Geometrie ± 1 %'); process.exit(f ? 1 : 0);
}
if (process.argv[2] === 'vektor') {   // 234-Lauf über daten/vektor/pd….json = gleiche Werte wie aus den Paketen
  const aus75 = (p, z) => { const E = ausPaket(p, klassen(z), { bezirk: 2 }, BKMAX); strasse75(E, teileAnzeige(p), p.fronten75); return E; };   // R258: wie vektor_bauen
  const V = VJ(R + '/daten/vektor/' + process.argv[3]), L = ZU(), ab = []; let gleich = 0, mehrDG = 0, ohneZahl = 0;   // R249: bewusst zurückgenommene Zahlen – verglichen werden die Eingabewerte
  for (const z of L) { const p = J(HOME + z.ordner + '/paket.json'), e = V.bauplaetze.find(b => b.kg === String(p.kg).replace(/^0+/, '') && p.gnr.every(g => b.gnr.includes(g)));
    if (!e) { ab.push(z.bauplatz + ': kein Eintrag'); continue; }
    const a = rechne(aus75(p, z), D, {}), zur = /R244, R249/.test(e.E.rechnetNicht || ''), b = rechne({ ...JSON.parse(JSON.stringify(e.E)), ...(zur ? { rechnetNicht: null } : {}), bezirk: 2 }, D, {}), alt = a.ok ? rechne(aus75(p, z), D, { P: { dgGeschoss: 3.0, dgTop: 3.2 } }) : null;
    if (a.ok && alt.Rg.reduce((s, r) => s + r.tops.length, 0) < a.Rg.reduce((s, r) => s + r.tops.length, 0)) mehrDG++; if (zur) ohneZahl++;
    const ks = ['wnf', 'we', 'stpl', 'pflicht', 'bgf', 'garNetto', 'trakt'], d = a.ok !== b.ok || a.w.vorlage !== b.w.vorlage || (a.ok && (ks.some(k => Math.abs(a.w[k] - b.w[k]) > 0.005 * Math.max(1, Math.abs(a.w[k]))) || a.Vn.some((v, i) => Math.abs(v.grundwert - b.Vn[i].grundwert) > 0.005 * Math.max(1000, v.grundwert))));
    if (d) ab.push(z.bauplatz + ': ' + (a.ok ? ks.map(k => k + ' ' + a.w[k].toFixed(1) + '/' + (b.ok ? b.w[k].toFixed(1) : 'nicht gerechnet')).join(' ') : 'ok ' + a.ok + '/' + b.ok)); else gleich++; }
  console.log('Vektor-Datei = Pakete:', gleich, 'von', L.length, '· mehr DG als mit R182 alt (3,00/3,20):', mehrDG, '· davon Zahl zurückgenommen (R249):', ohneZahl); ab.slice(0, 10).forEach(x => console.log('   ' + x)); process.exit(ab.length ? 1 : 0);
}
if (process.argv[2] === 'live') {   // alle Bauplätze wie live: Zuordnung R193 (Grundstücke des Pakets, Fläche laut Grundstücksverzeichnis) → Rechner; Ergebnisblock bei allen?
  const V = [VJ(R + '/daten/vektor/' + process.argv[3])], L = ZU(), c = { vorlage: 0, nachGesetz: 0, ohneBaumasse: 0, ueber5: 0, gelb2: 0, keinBlock: 0 }, liste = [], kaputt = [];
  for (const z of L) { const p = J(HOME + z.ordner + '/paket.json'), gnr = [...new Set([...p.gnr, ...(p.hofparzellen || [])])], fl = p.grundstueck.gst_verzeichnis_m2.wert, t = vektorTreffer(V, p.kg, gnr, fl);
    if (!t) { c.keinBlock++; liste.push([z.nr, z.bauplatz, 'kein Vektor-Treffer: ' + vektorGrund(V, p.kg, gnr, fl)]); continue; }
    const r = rechne({ ...JSON.parse(JSON.stringify(t.e.E)), masse: 'vektor', bezirk: 2, grundbuch: fl }, D, {}), h = html(r, { ekAnkauf: .2, ekBau: .2, zins: .0285, moAnkauf: 45, moBau: 24, gewinn: null, bau: 3000, garageEur: 1500, preisVerkauf: 1, preisMiete: 1, rendite: .04, weg: 80, gbStand: '' });
    if (!r.ok || /NaN|undefined/.test(h) || r.Vn.some(v => !(v.grundwert >= 0) || !(v.gik >= 0))) { kaputt.push(z.bauplatz); c.keinBlock++; continue; }
    const gw = r.Vn.map(v => Math.round(v.grundwert)), u5 = r.rot.length > 0;
    if (r.leer) c.ohneBaumasse++; else if (r.w.ohneKurs) c.nachGesetz++; else c.vorlage++; if (u5) c.ueber5++; else if (r.w.flaecheAbw > 0.02) c.gelb2++;
    if (r.leer || r.w.ohneKurs || u5) liste.push([z.nr, z.bauplatz, r.leer ? 'ohne Baumasse: ' + r.leer : r.w.ohneKurs ? 'nach Gesetz: ' + r.w.ohneKurs : 'Vektor über 5 %: ' + r.rot[0].split(' (')[0], ...gw, r.leer ? '' : Math.round(r.w.wnf) + ' m² · ' + r.w.we + ' WE']); }
  console.log('Ergebnisblock:', L.length - c.keinBlock, 'von', L.length, JSON.stringify(c), '· kaputt:', kaputt.length); liste.forEach(x => console.log('   ' + x.join(' | ')));
  fs.writeFileSync(HOME + 'rechner_test/ergebnis_live.json', JSON.stringify({ c, liste, kaputt }, null, 1)); process.exit(c.keinBlock || kaputt.length ? 1 : 0);
}
if (process.argv[2] === 'einlage') {   // R197: Zusammenlegen nach Einlagezahl nachstellen → bekommt jede Hausnummer ihren eigenen Plan-Bauplatz?
  const V = [VJ(R + '/daten/vektor/' + process.argv[3])], L = ZU(), P = L.map(z => ({ z, p: J(HOME + z.ordner + '/paket.json') })), EZ = {}, falsch = [], mehr = []; let ok = 0, n = 0;
  for (const { p } of P) { const k = p.kg + '|' + (p.ez && p.ez.wert); (EZ[k] = EZ[k] || { gnr: new Set(), fl: 0, bp: [] }); [...p.gnr, ...(p.hofparzellen || [])].forEach(g => EZ[k].gnr.add(g)); EZ[k].fl += p.grundstueck.gst_verzeichnis_m2.wert; EZ[k].bp.push(p.adressen.join(' = ')); }
  for (const { z, p } of P) { const e = (p.ez && p.ez.wert) ? EZ[p.kg + '|' + p.ez.wert] : { gnr: new Set([...p.gnr, ...(p.hofparzellen || [])]), fl: p.grundstueck.gst_verzeichnis_m2.wert, bp: [1] };
    for (const a of p.adressen) { n++; const t = vektorTreffer(V, p.kg, [...e.gnr], e.fl, a), gut = t && t.e.adressen.join() === p.adressen.join(); if (gut) { ok++; if (t.einlage) { const r = rechne({ ...JSON.parse(JSON.stringify(t.e.E)), masse: 'vektor', bezirk: 2, einlage: t.einlage }, D, {}); if (!r.ok || !r.Z.some(x => /Einlage umfasst weitere/.test(x.t))) falsch.push(a + ': Hinweis-Zeile fehlt'); } } else falsch.push(a + ': ' + (t ? 'falscher Plan-Bauplatz ' + t.e.adressen.join(' = ') : 'kein eindeutiger Treffer → Raster-Leser')); } }
  Object.entries(EZ).filter(([, e]) => e.bp.length > 1).forEach(([k, e]) => mehr.push([k.split('|')[1], e.bp.length, Math.round(e.fl), e.bp.join(' · ')]));
  console.log('Hausnummern:', n, '· richtiger Plan-Bauplatz:', ok, '· falsch/kein Treffer:', falsch.length, '· Einlagen mit mehreren Plan-Bauplätzen:', mehr.length); falsch.slice(0, 12).forEach(x => console.log('   ' + x)); mehr.forEach(x => console.log('   EZ ' + x.join(' | ')));
  fs.writeFileSync(HOME + 'rechner_test/ergebnis_einlage.json', JSON.stringify({ n, ok, falsch, mehr }, null, 1)); process.exit(falsch.length ? 1 : 0);
}
if (process.argv[2] === 'planmehr') {   // R207: Plan-Bauplätze mit Grundstücken in mehreren Einlagen – Live-Bauplatz = nur die Grundstücke mit Adresse (ohne Hofparzelle) → trotzdem Vektor-Treffer?
  const V = [VJ(R + '/daten/vektor/' + process.argv[3])], L = ZU(), zeilen = []; let n = 0, ok = 0;
  for (const z of L) { const p = J(HOME + z.ordner + '/paket.json'); if (!/\+/.test(String(p.ez && p.ez.wert))) continue; const live = p.gnr.filter(g => !(p.hofparzellen || []).includes(g));
    for (const a of p.adressen) { n++; const t = vektorTreffer(V, p.kg, live, 0, a), gut = t && t.planMehr && t.e.adressen.join() === p.adressen.join(); if (gut) ok++; zeilen.push([z.nr, a, live.join(' + '), gut ? 'Vektor, weitere Grundstücke ' + t.planMehr.gnr.join(', ') : 'KEIN Treffer']); } }
  console.log('R207 Hausnummern:', n, '· Vektor-Treffer:', ok); zeilen.forEach(x => console.log('   ' + x.join(' | '))); process.exit(ok === n ? 0 : 1);
}
if (process.argv[2] === 'alle') {
  const bez = +(process.argv[3] || 2), L = ZU(), zaehl = {}, fak = [], falsch = [], kaputt = [], or = {}, sum = { fehl: 0, gerechnet: 0, eck: 0, gelbFak: 0 }, zeilen = [];
  const schlecht = o => Object.entries(o).filter(([k, v]) => typeof v === 'number' && (Number.isNaN(v) || !Number.isFinite(v) || v < 0)).map(([k]) => k);
  for (const z of L) { let r, E; try { E = ausPaket(J(HOME + z.ordner + '/paket.json'), klassen(z), { bezirk: bez }, BKMAX); r = rechne(E, D, {}); } catch (e) { kaputt.push(z.bauplatz + ': ' + e.message); continue; }
    zaehl[r.w.vorlage] = (zaehl[r.w.vorlage] || 0) + 1; if (r.w.vorlage !== z.vorlage || r.w.untertyp !== z.untertyp) falsch.push(z.bauplatz + ': ' + r.w.vorlage + ' · ' + r.w.untertyp + ' ↔ ' + z.vorlage + ' · ' + z.untertyp);
    if (!r.ok) { or[r.orange] = (or[r.orange] || 0) + 1; zeilen.push([z.nr, z.bauplatz, r.w.vorlage, 'orange: ' + r.orange]); continue; }
    if (r.leer) { sum.leer = (sum.leer || 0) + 1; zeilen.push([z.nr, z.bauplatz, r.w.vorlage, 'ohne Baumasse: ' + r.leer]); continue; } if (r.w.ohneKurs) sum.nachGesetz = (sum.nachGesetz || 0) + 1;
    sum.gerechnet++; const b = [...schlecht(r.w), ...r.Vn.flatMap(v => schlecht({ grundwert: v.grundwert, gik: v.gik, ertrag: v.ertrag, f1: v.f1, f2: v.f2 }).map(k => v.id + '.' + k)), ...r.G.flatMap(g => schlecht({ bgf: g.bgf, net: g.net, m2: g.m2 }).map(k => g.name + '.' + k))];
    if (b.length || r.Vn.length !== 3) kaputt.push(z.bauplatz + ': ' + (b.join(',') || r.Vn.length + ' Varianten')); if (r.Vn.some(v => v.fehl)) sum.fehl++; r.Vn.forEach(v => { sum['fehl_' + v.id] = (sum['fehl_' + v.id] || 0) + (v.fehl ? 1 : 0); }); sum['eck_' + E.eckModell] = (sum['eck_' + E.eckModell] || 0) + 1; sum[r.w.lift ? 'liftStr_ja' : 'liftStr_nein'] = (sum[r.w.lift ? 'liftStr_ja' : 'liftStr_nein'] || 0) + 1; r.w.liftHof.forEach(h => { const k = 'liftHof_' + (h.lift ? 'ja' : h.stiege ? 'nein_mit_Stiege' : 'nein_eingeschossig'); sum[k] = (sum[k] || 0) + 1; if (h.lift && h.geschosse <= 2 && h.geschosse + h.dg - 1 <= 2) kaputt.push(z.bauplatz + ': Hoftrakt-Lift ohne Pflicht'); }); if (!r.w.dachPD) sum.dachStandard = (sum.dachStandard || 0) + 1; r.Vn.forEach(v => { sum['pos_' + v.id] = (sum['pos_' + v.id] || 0) + (v.grundwert > 0 ? 1 : 0); }); { const g1 = r.G[1], st = r.fluegel.filter(f => !f.hof); if (g1) fak.push({ nr: z.nr, bp: z.bauplatz, vorlage: r.w.vorlage, lage: z.lage, modell: E.eckModell, fak: g1.fak, bgf: g1.bgf, u: g1.u, we: g1.we, nSt: r.w.nSt, fakBk: r.w.fakBk, lift: r.w.lift, liftHof: r.w.liftHof, regionen: r.Rg.length, hoftrakt: r.fluegel.filter(f => f.hof).length, tiefe: st.length ? Math.min(...st.map(f => f.flaeche && f.front ? f.flaeche / f.front : f.tiefe)) : null, abz: g1.abz }); } if ((r.w.fakBk || []).some(b => b.fak < 0.72 || b.fak > 0.78)) sum.gelbFak++; (r.w.fakBk || []).forEach(b => { const k = 'fak_' + (b.name === 'Straßentrakt' ? 'Strasse' : 'Hoftrakt') + (b.fak < 0.72 ? '_unter' : b.fak > 0.78 ? '_ueber' : '_im_Band'); sum[k] = (sum[k] || 0) + 1; }); sum.dg0 = (sum.dg0 || 0) + (r.w.dg === 0 ? 1 : 0); if (r.w.eckGreift) sum.eck++; if (!/§ 75\(5\) Eck: greift (ja|nein) · .+ · Länge .+ · Mehrfläche/.test(r.w.eckZeile || '')) kaputt.push(z.bauplatz + ': Eck-Zeile fehlt');
    const fehlt = Object.keys(r.RC).length; const best = r.Vn.find(v => v.id === r.w.empfehlung);
    zeilen.push([z.nr, z.bauplatz, r.w.vorlage, Math.round(r.w.wnf), r.w.we, r.w.stpl + '/' + r.w.pflicht, ...r.Vn.map(v => Math.round(v.grundwert)), r.w.empfehlung, fehlt]); }
  console.log('Bauplätze', L.length, '· gerechnet', sum.gerechnet, '· orange', JSON.stringify(or)); console.log('je Vorlage', JSON.stringify(zaehl)); console.log('Vorlage ≠ Zuordnung:', falsch.length); falsch.slice(0, 12).forEach(x => console.log('   ' + x));
  console.log('NaN / negativ / fehlende Zeile:', kaputt.length); kaputt.slice(0, 12).forEach(x => console.log('   ' + x)); console.log('Grundwert 0 (Fehlbetrag) in mind. 1 Variante:', sum.fehl, '· § 75(5) greift:', sum.eck);
  const emp = {}; zeilen.forEach(x => { if (x.length > 5) emp[x[9]] = (emp[x[9]] || 0) + 1; }); console.log('Empfehlung', JSON.stringify(emp), JSON.stringify(sum)); const gw = zeilen.filter(x => x.length > 5).map(x => x[6]).sort((a, b) => a - b); console.log('Grundwert Endkunde min/median/max', gw[0], gw[gw.length >> 1], gw[gw.length - 1]);
  fs.writeFileSync(HOME + 'rechner_test/ergebnis_alle.json', JSON.stringify({ n: L.length, sum, zaehl, or, falsch, kaputt, emp, zeilen, fak }, null, 1));
  process.exit(falsch.length || kaputt.length ? 1 : 0);
}
