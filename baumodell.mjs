/* Baumodell – EINE Datenquelle je Adresse (Auftrag PROMPT_BAUMODELL_1, Eduard 13.12.2026; M15-Vorschlag 08.12.2026).
   Liest NUR: das fertige Ergebnis von rechne() (r), geometrie(r) und den Ort (Kataster-Polygone g.polys, Teile des Vektor-Plans).
   Rechnet KEINE Rechner-Zahl neu und erfindet keine. Was der Rechner nicht liefert, bleibt null und steht in modell.fehlt.
   Abgeleitet wird nur Lage/Darstellung (herkunft „abgeleitet“): Platzierung auf dem Grundstück, Trennwände, Balkon-Abschnitte, Türen, Geländer.
   2D-Skizze, 3D und Flächenkontrolle sollen später nur dieses Modell lesen. Das 3D (tools/3d) ist in diesem Schritt NICHT umgebaut. */
import { geometrie } from './maske.js';

/* R216 (Eduard 13.12.2026): Darstellungs-ANNAHMEN – KEINE Rechner-Werte, KEIN Gesetz, im Modell unter `annahmen` und je Bauteil als „ANNAHME“ markiert:
   Türbreite 1,0 m · Geländer 1,10 m · Balkon-Abschnitt ≈ 3,2 m (Lücke bis 0,9 m, Teil der Abschnitt-Annahme). Türhöhe kommt aus dem Rechner (Austritt, R168). */
const ABG = { tuerB: 1.0, gelaender: 1.10, segSoll: 3.2, segLuecke: 0.9 };   // R216 Darstellungs-ANNAHME
const ANNAHMEN = [{ regel: 'R216', was: 'Türbreite', wert_m: ABG.tuerB }, { regel: 'R216', was: 'Geländerhöhe', wert_m: ABG.gelaender }, { regel: 'R216', was: 'Balkon-Abschnitt (Soll-Länge)', wert_m: ABG.segSoll }, { regel: 'R216', was: 'Lücke zwischen Balkon-Abschnitten (höchstens)', wert_m: ABG.segLuecke }].map(a => ({ ...a, art: 'Darstellungs-ANNAHME', hinweis: 'kein Rechner-Wert, kein Gesetz – nur Darstellung' }));
const FERN = 1e4;   // Hof-Flügel liegen im Rechner bei x ≥ 100 000 (ohne Lage) – alles darüber ist „nicht platziert“

const r2 = v => v == null ? null : +(+v).toFixed(2);
const shoe = ring => { let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const inRing = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < (b[0] - a[0]) * (pt[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const inPoly = (pt, poly) => inRing(pt, poly[0]) && !poly.slice(1).some(h => inRing(pt, h));
const polyArea = poly => poly.reduce((s, ring, i) => s + (i ? -1 : 1) * Math.abs(shoe(ring)), 0);
const rectA = q => (q.x1 - q.x0) * (q.y1 - q.y0);
const ov1 = (a, b, c, d) => Math.min(b, d) - Math.max(a, c);

// zusammenhängende Rechtecke (gemeinsame Kante) = eine Fläche
function gruppen(rects) {
  const n = rects.length, g = rects.map((_, i) => i), f = i => g[i] === i ? i : (g[i] = f(g[i])), e = 1e-6;
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) { const a = rects[i], b = rects[k];
    if (((Math.abs(a.x1 - b.x0) < e || Math.abs(a.x0 - b.x1) < e) && ov1(a.y0, a.y1, b.y0, b.y1) > e) || ((Math.abs(a.y1 - b.y0) < e || Math.abs(a.y0 - b.y1) < e) && ov1(a.x0, a.x1, b.x0, b.x1) > e)) g[f(i)] = f(k); }
  const out = {}; rects.forEach((q, i) => (out[f(i)] || (out[f(i)] = [])).push(q)); return Object.values(out);
}
// Tür in der längsten Wand hinter einer Terrassenfläche (Baukörper derselben Ebene), mittig
function wandTuer(tr, ups) {
  let best = null; const eps = 0.06, nimm = (wand, d) => { if (wand >= ABG.tuerB && (!best || wand > best.wand)) best = { ...d, wand }; };
  for (const u of ups) { const cx = (Math.max(u.x0, tr.x0) + Math.min(u.x1, tr.x1)) / 2, cy = (Math.max(u.y0, tr.y0) + Math.min(u.y1, tr.y1)) / 2, ox = ov1(u.x0, u.x1, tr.x0, tr.x1), oy = ov1(u.y0, u.y1, tr.y0, tr.y1);
    if (Math.abs(u.y0 - tr.y1) < eps) nimm(ox, { achse: 'x', fest: tr.y1, mitte: cx });
    if (Math.abs(u.y1 - tr.y0) < eps) nimm(ox, { achse: 'x', fest: tr.y0, mitte: cx });
    if (Math.abs(u.x0 - tr.x1) < eps) nimm(oy, { achse: 'y', fest: tr.x1, mitte: cy });
    if (Math.abs(u.x1 - tr.x0) < eps) nimm(oy, { achse: 'y', fest: tr.x0, mitte: cy }); }
  return best;
}

/* Platzierung der lokalen Flügel-Rechtecke auf das Grundstück (wie 3D-Prototyp 08.12.2026, dort gemessen −0,76 % Fläche):
   gerader Trakt = Kante des Grundstücks mit Länge ≈ Front, am weitesten vom Schwerpunkt; Eck = Außeneck, dessen zwei Kanten die beiden Fronten treffen.
   Findet sich keine passende Kante, gibt es KEINE Platzierung (null) – nicht raten. */
function platziere(ringP, strWings, isEck) {
  const nR = ringP.length, C = [ringP.reduce((s, p) => s + p[0], 0) / nR, ringP.reduce((s, p) => s + p[1], 0) / nR];
  const bX = Math.max(...strWings.map(w => w.x1)), bY = Math.max(...strWings.map(w => w.y1));
  if (isEck) { let best = null;
    for (let i = 0; i < nR; i++) { const v = ringP[i], a = ringP[(i + 1) % nR], b = ringP[(i - 1 + nR) % nR], lenA = Math.hypot(a[0] - v[0], a[1] - v[1]), lenB = Math.hypot(b[0] - v[0], b[1] - v[1]);
      if (lenA < Math.min(bX, bY) * 0.6 || lenB < Math.min(bX, bY) * 0.6) continue;
      const uA = [(a[0] - v[0]) / lenA, (a[1] - v[1]) / lenA], uB = [(b[0] - v[0]) / lenB, (b[1] - v[1]) / lenB], di = [C[0] - v[0], C[1] - v[1]];
      if (di[0] * uA[0] + di[1] * uA[1] <= 0 || di[0] * uB[0] + di[1] * uB[1] <= 0) continue;
      const s1 = Math.abs(lenA - bX) + Math.abs(lenB - bY), s2 = Math.abs(lenA - bY) + Math.abs(lenB - bX), s = Math.min(s1, s2);
      if (!best || s < best.s) best = { s, P0: v, ux: s1 <= s2 ? uA : uB, uy: s1 <= s2 ? uB : uA, kante: Math.max(lenA, lenB) }; }
    return best ? { art: 'Eck', P0: best.P0, ux: best.ux, uy: best.uy, strassenkante_m: best.kante } : null; }
  let edge = null;
  for (let i = 0; i < nR; i++) { const a = ringP[i], b = ringP[(i + 1) % nR], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (Math.abs(len - bX) > bX * 0.25) continue;
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.hypot(mid[0] - C[0], mid[1] - C[1]); if (!edge || d > edge.d) edge = { a, b, len, d }; }
  if (!edge) return null;
  const ux = [(edge.b[0] - edge.a[0]) / edge.len, (edge.b[1] - edge.a[1]) / edge.len]; let uy = [-ux[1], ux[0]];
  if ((edge.a[0] + uy[0] - C[0]) ** 2 + (edge.a[1] + uy[1] - C[1]) ** 2 > (edge.a[0] - C[0]) ** 2 + (edge.a[1] - C[1]) ** 2) uy = [ux[1], -ux[0]];
  return { art: 'gerade', P0: edge.a, ux, uy, strassenkante_m: edge.len };
}

/* baumodell(r, ort)
   r   = Ergebnis von rechne()
   ort = { adresse, kg, gnr, pd, grundbuch_m2, polys: g.polys ([Polygon][Ring][lon, lat]), teile: Teile des Vektor-Plans (name, rolle, text, bk, m2, ring, bb, proz, bebMax, hoehe), E: Eingabe des Rechners (nur gelesen: dach, hof) } */
export function baumodell(r, ort = {}) {
  if (!r || !r.ok) return null;
  const geo = geometrie(r), w = r.w, P = r.P, fehlt = [], E = ort.E || {};
  const F = (feld, grund) => fehlt.push({ feld, grund });

  // ── Projektion WGS84 → Meter (wie 3D-Prototyp: equirektangular am Schwerpunkt) ──
  const polys = ort.polys || [], teile = ort.teile || [];
  const allp = [...polys.flat().flat(), ...teile.flatMap(t => (t.ring || []).flat())];
  let toM = null, toLL = null;
  if (allp.length) { const lon0 = allp.reduce((s, p) => s + p[0], 0) / allp.length, lat0 = allp.reduce((s, p) => s + p[1], 0) / allp.length, kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110574;
    toM = ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky]; toLL = ([x, y]) => [+(lon0 + x / kx).toFixed(7), +(lat0 + y / ky).toFixed(7)]; }
  const polysM = polys.map(pg => pg.map(ring => { const m = ring.map(toM); if (m.length > 1 && Math.hypot(m[0][0] - m[m.length - 1][0], m[0][1] - m[m.length - 1][1]) < 1e-6) m.pop(); return m; }));

  // ── Grundstück ──
  const katM2 = polysM.length ? polysM.reduce((s, pg) => s + polyArea(pg), 0) : null;
  const grundstueck = { kg: ort.kg || null, gnr: ort.gnr || null, polys_wgs84: polys.length ? polys : null, polys_m: polysM.length ? polysM.map(pg => pg.map(ring => ring.map(p => [r2(p[0]), r2(p[1])]))) : null,
    flaeche_kataster_m2: r2(katM2), grundbuch_m2: ort.grundbuch_m2 != null ? r2(ort.grundbuch_m2) : null, bauplatz_m2: r2(w.bauplatz),
    abw_grundbuch_pct: katM2 != null && ort.grundbuch_m2 ? r2(100 * (katM2 - ort.grundbuch_m2) / ort.grundbuch_m2) : null, herkunft: 'Kataster g.polys (R111) · Bauplatz aus rechne() (R35/R65)' };
  if (!polys.length) F('grundstueck.polys', 'kein Katasterpolygon übergeben');
  if (ort.grundbuch_m2 == null) F('grundstueck.grundbuch_m2', 'keine Grundbuchfläche übergeben');

  // ── Zonen (aus den Teilen des Vektor-Plans; Flächen = Planwerte des Pakets, Polygon = Ring des Teils) ──
  const zArt = t => t.rolle === 'Trakt' ? 'bebaubar' : t.rolle === 'Straßengrund' ? 'strassengrund' : /^\s*G(\s|$)/.test(t.text || '') || t.text === 'Epk' ? 'hof_garten' : t.rolle === 'Hof' && t.bk ? 'hof_bebaubar' : 'hof_garten';
  const zHer = { bebaubar: 'Vektor-Plan (R203) · Trakt-Streifen R1 / R3c', hof_bebaubar: 'Vektor-Plan (R203) · Hof-Bereich R18, [x %] R38', hof_garten: 'Vektor-Plan (R203) · Hof = Rest R4 / R18', strassengrund: 'Vektor-Plan (R203) · vor der Baulinie R35' };
  const zonen = teile.map(t => { const art = zArt(t), ringM = t.ring && toM ? t.ring.map(rg => rg.map(toM)) : null;
    return { name: t.name, art, widmung: t.text || null, bk: t.bk || null, hoehe_m: t.hoehe != null ? t.hoehe : null, bb: t.bb || null, m2: r2(t.m2), bebauungsgrad: t.proz || null, bebaubar_max_m2: t.bebMax != null ? r2(t.bebMax) : null,
      polygon_m: ringM ? ringM.map(rg => rg.map(p => [r2(p[0]), r2(p[1])])) : null, m2_polygon: ringM ? r2(Math.abs(polyArea(ringM))) : null, ampel: t.ampel || null, herkunft: zHer[art] + (t.bb ? ' · BB aus PD-Register R12' : '') }; });
  if (!teile.length) F('zonen', 'keine Teile des Vektor-Plans übergeben');
  F('zonen.vorgarten', 'Vorgarten gibt es weder in der Rechner-Eingabe noch im Vektor-Paket (0 von 234 Bauplätzen, 0 Kurs-Beispiele)');
  const zRing = z => z.polygon_m ? z.polygon_m : null;

  // ── Trakte (Flügel aus geometrie(r)) ──
  const strW = geo.wings.filter(x => !x.hof && x.x0 < FERN), hofW = geo.wings.filter(x => x.hof || x.x0 >= FERN);
  const Hw = strW.find(x => /mit Ecke/.test(x.name)) || null, isEck = !!Hw;
  const bX = strW.length ? Math.max(...strW.map(x => x.x1)) : 0, bY = strW.length ? Math.max(...strW.map(x => x.y1)) : 0;
  const haupt = polysM.length ? polysM.slice().sort((a, b) => polyArea(b) - polyArea(a))[0] : null;
  const pl = haupt && strW.length ? platziere(haupt[0], strW, isEck) : null;
  if (!pl) F('trakte.umriss_platziert', polysM.length ? 'keine Grundstückskante passt zur Front (' + r2(bX) + ' m)' + (!isEck && strW.length > 1 ? ' – mehrere Flügel sind im Rechner abgewickelt nebeneinander gerechnet (R126), keine Eck-Geometrie' : '') : 'kein Katasterpolygon');
  const l2m = pl ? (x, y) => [pl.P0[0] + pl.ux[0] * x + pl.uy[0] * y, pl.P0[1] + pl.ux[1] * x + pl.uy[1] * y] : null;
  const imGst = pl ? (x, y) => { const p = l2m(x, y); return polysM.some(pg => inPoly(p, pg)); } : null;
  // Kante klassifizieren: Straße (lokal y = 0, beim Eck-Flügel auch x = 0) · Anschluss an anderen Flügel · freie Fassade (0,6 m außerhalb der Wand noch im Grundstück) · Trennwand (außerhalb = Grundgrenze)
  const artPunkt = (wg, seite, t) => { const p = seite === 'y0' ? [t, wg.y0, 0, -1] : seite === 'y1' ? [t, wg.y1, 0, 1] : seite === 'x0' ? [wg.x0, t, -1, 0] : [wg.x1, t, 1, 0];
    if ((seite === 'y0' && Math.abs(wg.y0) < 1e-6) || (seite === 'x0' && wg === Hw && Math.abs(wg.x0) < 1e-6)) return 'strasse';
    const q = [p[0] + p[2] * 0.6, p[1] + p[3] * 0.6]; if (strW.some(o => o !== wg && q[0] > o.x0 && q[0] < o.x1 && q[1] > o.y0 && q[1] < o.y1)) return 'anschluss';
    return imGst(q[0], q[1]) ? 'fassade' : 'trennwand'; };
  const kanten = wg => { const out = []; for (const seite of ['y0', 'x1', 'y1', 'x0']) { const lo = seite[0] === 'y' ? wg.x0 : wg.y0, hi = seite[0] === 'y' ? wg.x1 : wg.y1, n = Math.max(1, Math.round((hi - lo) / 0.25)); let run = null;
      for (let i = 0; i < n; i++) { const t = lo + (i + 0.5) * (hi - lo) / n, a = artPunkt(wg, seite, t), von = lo + i * (hi - lo) / n, bis = lo + (i + 1) * (hi - lo) / n; if (run && run.art === a) run.bis = bis; else { if (run) out.push(run); run = { seite, art: a, von, bis }; } }
      if (run) out.push(run); } return out.map(k => ({ seite: k.seite, art: k.art, von: r2(k.von), bis: r2(k.bis), laenge_m: r2(k.bis - k.von) })); };
  const zoneFuer = wg => { if (wg.hof) return zonen.find(z => z.art === 'hof_bebaubar' && wg.name.endsWith(z.name)) || (zonen.filter(z => z.art === 'hof_bebaubar').length === 1 ? zonen.find(z => z.art === 'hof_bebaubar') : null);
    const zb = zonen.filter(z => z.art === 'bebaubar'), gv = zb.filter(z => /GV/.test(z.widmung || '') === !!wg.gv); return zb.length === 1 ? zb[0] : zb.find(z => wg.name.endsWith(z.name)) || (gv.length === 1 ? gv[0] : null); };   // mehrere Trakt-Teile: Name, sonst eindeutiges GV-Kennzeichen
  const dachHoehe = E.dach && E.dach.wert != null ? { wert_m: E.dach.wert, quelle: E.dach.quelle || null } : null;
  if (!dachHoehe) F('trakte.dach.hoehe', 'Dachhöhe steht in der Rechner-Eingabe (E.dach), wurde nicht übergeben');
  F('trakte.dach.form', 'Rechner kennt nur den Standard Schrägdach 45° (R117) und die DG-Staffel darin; Dach-Schalter Schräge ↔ Terrasse (R188) ist nicht gebaut');
  if (hofW.length) F('trakte[hof].umriss_platziert', 'Hoftrakt: Rechner liefert nur Fläche, Front, Tiefe, Höhe – keine Lage auf dem Grundstück (M15-Vorschlag 08.12.); Trennwände und „angebaut/freistehend“ daher offen');
  const geschossName = L => (r.G.find(g => g.L === L) || {}).name || null;
  const trakte = geo.wings.map(wg => { const hof = wg.hof || wg.x0 >= FERN, plz = !hof && !!pl, z = zoneFuer(wg), rg = r.Rg.find(x => x.name === wg.name) || { f: {} }, f = rg.f || {};
    const ks = plz ? kanten(wg) : null, tw = ks ? ks.filter(k => k.art === 'trennwand') : null;
    const eck = plz ? [[wg.x0, wg.y0], [wg.x1, wg.y0], [wg.x1, wg.y1], [wg.x0, wg.y1]].map(p => l2m(p[0], p[1])) : null;
    if (!z) F('trakte[' + wg.name + '].widmung', 'kein eindeutiger Plan-Teil zum Flügel (mehrere Trakt-Teile, Namen passen nicht)');
    return { name: wg.name, hof, bk: f.bk != null ? f.bk : null, bauweise: f.bauweise || null, widmung: z ? z.widmung : null, zone: z ? z.name : null, gv: wg.gv, eg_ohne_wohnung: !!f.egOhneWohnung,
      front_m: r2(wg.front), tiefe_m: r2(wg.tiefe), grundflaeche_m2: r2(wg.front * wg.tiefe), hoehe_strasse_m: wg.ghS, hoehe_hof_m: wg.ghH, hoehe_grund: f.grund || null, oberster_abschluss_m: wg.dMax,
      dach: { form: 'Schrägdach 45° (Standard, R117) mit DG-Staffel', hoehe: dachHoehe, dg_ebenen: wg.dg },
      umriss_lokal: hof ? { x0: 0, x1: r2(wg.front), y0: 0, y1: r2(wg.tiefe), lage: null } : { x0: r2(wg.x0), x1: r2(wg.x1), y0: r2(wg.y0), y1: r2(wg.y1) },
      umriss_m: eck ? eck.map(p => [r2(p[0]), r2(p[1])]) : null, umriss_wgs84: eck ? eck.map(toLL) : null,
      kanten: ks, trennwaende: tw, anbau: tw ? (tw.some(k => k.laenge_m >= 1) ? 'angebaut' : 'freistehend') : null, anbau_herkunft: tw ? 'abgeleitet: Wandstück ≥ 1 m an der Grundgrenze' : null,
      geschosse: wg.ebenen.map(e => ({ L: e.L, name: e.art === 'dg' ? (e.L - wg.nV + 1) + '. DG' : e.L === 0 ? 'EG' : e.L + '. Stock', art: e.art, fok_m: r2(e.z0), hoehe_m: r2(e.z1 - e.z0), decke_m: r2(e.z1),
        nutzung: e.L === 0 && wg.gv ? 'Geschäft (GV, R71 / GB-15)' : e.L === 0 && f.egOhneWohnung ? 'EG ohne Wohnung' : 'Wohnen', rechtecke: e.rects.map(q => ({ x0: r2(q.x0 - (hof ? wg.x0 : 0)), x1: r2(q.x1 - (hof ? wg.x0 : 0)), y0: r2(q.y0), y1: r2(q.y1) })), grundflaeche_m2: r2(e.rects.reduce((s, q) => s + rectA(q), 0)) })) }; });
  F('trakte.geschosse.nutzung', 'Nutzung je Geschoß gibt der Rechner nicht einzeln aus – nur GV / EG ohne Wohnung je Flügel und die Geschäftsfläche gesamt');

  // ── Vorbauten (Werte 1:1 aus r.w.vorbau; Lage abgeleitet wie im 3D-Prototyp) ──
  const VB = w.vorbau || { erker: [], balkon: [] }, TH = Hw ? Hw.x1 : 0, andere = strW.filter(x => x !== Hw), TNg = andere.length ? Math.max(...andere.map(x => x.y1)) : (strW[0] ? strW[0].y1 : 0);
  const istEckFront = e => !!Hw && fName(Hw) === e.front;
  const fName = x => ((r.Rg.find(g => g.name === x.name) || {}).f || {}).name;
  const wingFuer = e => strW.find(x => fName(x) === e.front && !x.name.startsWith('Eck')) || null;   // gleiche Zuordnung wie balkL/erkerL in rechne()
  const tuerH = VB.austritt || null;   // Türhöhe = Austritt aus dem Rechner (R168)
  const artStrecke = (achse, fest, a, b) => { if (!pl) return null; const s = new Set(), n = Math.max(1, Math.round((b - a) / 0.25));
    for (let i = 0; i < n; i++) { const t = a + (i + 0.5) * (b - a) / n, wg = strW.find(x => achse === 'x' ? (t > x.x0 - 1e-6 && t < x.x1 + 1e-6 && (Math.abs(x.y1 - fest) < 1e-6 || Math.abs(x.y0 - fest) < 1e-6)) : (t > x.y0 - 1e-6 && t < x.y1 + 1e-6 && (Math.abs(x.x1 - fest) < 1e-6 || Math.abs(x.x0 - fest) < 1e-6)));
      if (!wg) { s.add('keine Wand'); continue; } const seite = achse === 'x' ? (Math.abs(wg.y1 - fest) < 1e-6 ? 'y1' : 'y0') : (Math.abs(wg.x1 - fest) < 1e-6 ? 'x1' : 'x0'); s.add(artPunkt(wg, seite, t)); }
    return [...s]; };
  const balkone = (VB.balkon || []).map(e => { const wg = wingFuer(e), c = istEckFront(e);
    if (!wg) return { front: e.front, trakt: null, fassade_m: e.fassade, laenge_m: e.len, tiefe_m: e.tiefe, m2_je_geschoss: e.m2, anteil: e.anteil, ueber_garten: e.ueberG, abstand_nachbar_m: e.abstand, herkunft: 'rechne() balkJe · GB-14 / R131 / R168', fassade_lokal: null, geschosse: [], abschnitte: [], lage_herkunft: 'kein Flügel zur Front' };
    // freie Hoffassade im Rechteck-Modell. Freihalten: Nachbarabstand (GB-14, aus dem Rechner) am äußeren Ende, Balkontiefe an der Innenecke (sonst stoßen die Balkone zweier Flügel zusammen)
    const fr = c ? { achse: 'y', fest: TH, lo: TNg, hi: bY, cLo: e.tiefe, cHi: e.abstand } : Hw ? { achse: 'x', fest: TNg, lo: TH, hi: bX, cLo: e.tiefe, cHi: e.abstand } : { achse: 'x', fest: wg.y1, lo: wg.x0, hi: wg.x1, cLo: Math.abs(wg.x0) < 1e-6 ? e.abstand : 0, cHi: Math.abs(wg.x1 - bX) < 1e-6 ? e.abstand : 0 };
    const n = Math.max(2, Math.round(e.len / ABG.segSoll)), segW = e.len / n, platz = (fr.hi - fr.cHi) - (fr.lo + fr.cLo), luecke = Math.max(0, Math.min(ABG.segLuecke, (platz - e.len) / (n - 1))), span = n * segW + (n - 1) * luecke, start = (fr.lo + fr.cLo + fr.hi - fr.cHi) / 2 - span / 2;
    // Geschoße mit Balkon: gleiche Bedingung wie balkL in rechne() (R168): Hauptgeschoß über EG, oder DG mit Austritt (Hofhöhe − FOK ≥ Austritt)
    const rg = r.Rg.find(g => g.name === wg.name), fokL = L => L < wg.nV ? wg.eg + (L - 1) * P.geschoss : rg.decke + (L - wg.nV) * P.dgGeschoss;
    const Ls = Array.from({ length: Math.max(0, wg.nV + wg.dg - 1) }, (_, i) => i + 1).filter(L => L < wg.nV || (VB.austritt && wg.ghH - fokL(L) >= VB.austritt));
    const abschnitte = Array.from({ length: n }, (_, k) => { const a = start + k * (segW + luecke), b = a + segW, mitte = (a + b) / 2;
      return { von: r2(a), bis: r2(b), laenge_m: r2(segW), wand: artStrecke(fr.achse, fr.fest, a, b),
        je_geschoss: Ls.map(L => { const fok = fokL(L); return { L, fok_m: r2(fok),
          platte: fr.achse === 'x' ? { x0: r2(a), x1: r2(b), y0: r2(fr.fest), y1: r2(fr.fest + e.tiefe) } : { x0: r2(fr.fest), x1: r2(fr.fest + e.tiefe), y0: r2(a), y1: r2(b) },
          tuer: { achse: fr.achse, fest: r2(fr.fest), mitte: r2(mitte), breite_m: ABG.tuerB, hoehe_m: tuerH, fok_m: r2(fok) }, gelaender_m: ABG.gelaender }; }) }; });
    return { front: e.front, trakt: wg ? wg.name : null, fassade_m: e.fassade, laenge_m: e.len, tiefe_m: e.tiefe, m2_je_geschoss: e.m2, anteil: e.anteil, ueber_garten: e.ueberG, abstand_nachbar_m: e.abstand, herkunft: 'rechne() balkJe · GB-14 / R131 / R168',
      fassade_lokal: { achse: fr.achse, fest: r2(fr.fest), von: r2(fr.lo), bis: r2(fr.hi), frei_m: r2(fr.hi - fr.lo), platz_m: r2(platz), grenz_enden: [fr.cLo === e.abstand && fr.cLo > 0 && !(Hw) ? r2(fr.lo) : null, fr.cHi === e.abstand && fr.cHi > 0 ? r2(fr.hi) : null].filter(v => v != null) }, passt: platz >= e.len - 0.02, geschosse: Ls, abschnitte, lage_herkunft: 'Darstellungs-ANNAHME (R216): Abschnitte ≈ ' + ABG.segSoll + ' m, Lücke bis ' + ABG.segLuecke + ' m, Tür ' + ABG.tuerB + ' m, Geländer ' + ABG.gelaender + ' m, mittig; frei bleiben Nachbarabstand außen (GB-14) und Balkontiefe an der Innenecke (R213, wie der Rechner)' }; });
  const erker = (VB.erker || []).map(e => { const wg = wingFuer(e), c = istEckFront(e), Ls = wg ? Array.from({ length: Math.max(0, wg.nV - 1) }, (_, i) => i + 1) : [];   // Geschoße wie erkerL in rechne(): L < nV
    const mx = Hw || !wg ? bX / 2 : (wg.x0 + wg.x1) / 2;   // Eck: Mitte der ganzen Front; abgewickelte Flügel: Mitte des eigenen Flügels
    const koerper = c ? { x0: r2(-e.aus), x1: 0, y0: r2(bY / 2 - e.len / 2), y1: r2(bY / 2 + e.len / 2) } : { x0: r2(mx - e.len / 2), x1: r2(mx + e.len / 2), y0: r2(-e.aus), y1: 0 };
    return { front: e.front, trakt: wg ? wg.name : null, fassade_m: e.fassade, laenge_m: e.len, ausladung_m: e.aus, m2_je_geschoss: e.m2, anteil: e.anteil, schutzzone: e.schutzzone, herkunft: 'rechne() erkerJe · GB-14 / R148',
      achse: c ? 'y' : 'x', koerper, wand: c ? artStrecke('y', 0, koerper.y0, koerper.y1) : artStrecke('x', 0, koerper.x0, koerper.x1), geschosse: wg ? Ls.map(L => ({ L, fok_m: r2(wg.eg + (L - 1) * P.geschoss), decke_m: r2(wg.eg + L * P.geschoss) })) : [], lage_herkunft: 'abgeleitet (Darstellung): mittig auf der Straßenfront' }; });
  const terrEine = (namen, L, z, gr, ups, off) => { const m2 = gr.reduce((a, q) => a + rectA(q), 0), d = gr.map(q => wandTuer(q, ups)).filter(Boolean).sort((a, b) => b.wand - a.wand)[0];
    return { trakt: namen, L, fok_m: r2(z), m2: r2(m2), rechtecke: gr.map(q => ({ x0: r2(q.x0 - off), x1: r2(q.x1 - off), y0: r2(q.y0), y1: r2(q.y1) })), herkunft: 'geometrie(r).terrassen (R196): Decke der Ebene darunter, frei',
      tuer: d ? { achse: d.achse, fest: r2(d.fest - (d.achse === 'y' ? off : 0)), mitte: r2(d.mitte - (d.achse === 'x' ? off : 0)), wand_m: r2(d.wand), breite_m: ABG.tuerB, hoehe_m: tuerH, fok_m: r2(z) } : null, gelaender_m: ABG.gelaender, wertung: null }; };
  // Straßen-Flügel stehen aneinander: Terrassen gleicher FOK über Flügelgrenzen hinweg sind EINE Terrasse; Wand dahinter = Baukörper irgendeines Flügels auf dieser Höhe
  const zs = [...new Set(strW.flatMap(x => (x.terrassen || []).map(t => r2(t.z))))].sort((a, b) => a - b);
  const terrStr = zs.flatMap(z => { const stk = strW.flatMap(x => (x.terrassen || []).filter(t => r2(t.z) === z).flatMap(t => t.rects.map(q => ({ ...q, wing: x.name, L: t.L })))), ups = strW.flatMap(x => x.ebenen.filter(e => e.z0 <= z + 1e-6 && e.z1 > z + 1e-6).flatMap(e => e.rects));
    return gruppen(stk).map(gr => terrEine([...new Set(gr.map(q => q.wing))].join(' + '), gr[0].L, z, gr, ups, 0)); });
  const terrHof = hofW.flatMap(wg => (wg.terrassen || []).flatMap(t => gruppen(t.rects).map(gr => terrEine(wg.name, t.L, t.z, gr, (wg.ebenen.find(e => e.L === t.L) || { rects: [] }).rects, wg.x0))));
  const terrassen = [...terrStr, ...terrHof].filter(t => t.m2 > 1);
  F('vorbauten.terrassen.wertung', 'Rechner rechnet im Standard keine Dachterrasse (R169 „nein“) – es gibt keine erlaubte/gewertete Terrassenfläche, nur die freie Deckenfläche');
  F('vorbauten.loggien', 'keine Loggia gerechnet (R187 „nein“)');
  F('vorbauten.balkone.abschnitte', 'Anzahl/Lage der Balkon-Abschnitte, Türlage, Türbreite und Geländer sind keine Rechner-Werte (abgeleitet, Darstellung)');
  F('fenster', 'Fenster rechnet der Rechner nicht (im 3D nur angedeutet) – Prüfung „kein Fenster an Trennwand“ am Modell nicht möglich');
  const kontrolle = r.G.filter(g => g.L > 0).map(g => ({ L: g.L, name: g.name, balkon_m2: r2(g.balk), erker_m2: r2(g.erk) }));

  // ── Garage / Stellplätze (nur Werte, die rechne() hat) ──
  const garage = { brutto_m2: r2(w.garBrutto), netto_m2: r2(w.garNetto), wand_m2: r2(w.garWand), tiefe_m: P.kgTiefe != null ? P.kgTiefe : null, stellplaetze: w.stpl, stellplaetze_rechnerisch: r2(w.stplRech), pflicht: w.pflicht, pflicht_100: w.pflicht100, abloese: w.abloese, behindert: w.behindert, rampe: w.rampe, fahrrad: w.fahrrad, fahrrad_m2: r2(w.fahrradM2), umriss: null, herkunft: 'rechne() · R159 / R133 / R145 / GB-18 / GB-19 / GB-20' };
  F('garage.umriss', 'Rechner liefert nur Flächen und Stückzahlen der Garage, keinen Umriss, keine Lage von Rampe/Kfz-Lift');

  return { version: 1, adresse: ort.adresse || null, pd: ort.pd || null, vorlage: w.vorlage, annahmen: ANNAHMEN, rahmen: { einheit: 'm', lokal: 'x entlang der Straßenfront, y Tiefe ins Grundstück (wie geometrie(r))', platzierung: pl ? { art: pl.art, ursprung_m: [r2(pl.P0[0]), r2(pl.P0[1])], ux: pl.ux.map(v => +v.toFixed(5)), uy: pl.uy.map(v => +v.toFixed(5)), strassenkante_m: r2(pl.strassenkante_m), herkunft: 'abgeleitet aus Katasterkante ≈ Front' } : null },
    grundstueck, zonen, trakte, vorbauten: { balkone, erker, terrassen, kontrolle_je_geschoss: kontrolle }, garage, werte: { geschosse: w.geschosse, dg: w.dg, trakt_m2: r2(w.trakt), hoftrakt_m2: r2(w.hoftrakt), hof_m2: r2(w.hof), geschaeft_m2: r2(w.gesch) }, fehlt };
}

/* Prüfungen direkt am Modell (ohne Bild). Status: grün · gelb (Näherung, R215) · rot · offen (nicht prüfbar, mit Grund). Toleranz Flächen 1 % (Auftrag). */
export function pruefeBaumodell(m) {
  const out = [], P = (id, name, status, ist, soll, grund) => out.push({ id, name, status, ist, soll, grund: grund || '' });
  const strT = m.trakte.filter(t => !t.hof), plz = strT.filter(t => t.umriss_m);
  // 1 Summe Zonen = Grundstück
  { const sum = m.zonen.reduce((s, z) => s + (z.m2 || 0), 0), g = m.grundstueck.flaeche_kataster_m2;
    if (!m.zonen.length || g == null) P('P1', 'Summe Zonen = Grundstück (± 1 %)', 'offen', null, null, 'Zonen oder Katasterfläche fehlen');
    else { const d = 100 * (sum - g) / g; P('P1', 'Summe Zonen = Grundstück (± 1 %)', Math.abs(d) <= 1 ? 'grün' : 'rot', r2(sum) + ' m² (' + (d >= 0 ? '+' : '') + d.toFixed(2) + ' %)', g + ' m²', 'Bauplatz laut Rechner ' + m.grundstueck.bauplatz_m2 + ' m²'); } }
  // 2 Trakte nur in bebaubarer Zone (Raster 0,25 m über den platzierten Umriss)
  { const beb = m.zonen.filter(z => z.art === 'bebaubar' && z.polygon_m), pl = m.rahmen.platzierung;
    if (!plz.length || !beb.length || !pl) P('P2', 'Trakte nur in bebaubarer Zone (≥ 99 %)', 'offen', null, null, !pl ? 'keine Platzierung: ' + ((m.fehlt.find(f => f.feld === 'trakte.umriss_platziert') || {}).grund || '') : 'Zonen-Polygon fehlt');
    else { let drin = 0, alle = 0; const det = [];
      for (const t of plz) { const u = t.umriss_lokal, nx = Math.max(1, Math.round((u.x1 - u.x0) / 0.25)), ny = Math.max(1, Math.round((u.y1 - u.y0) / 0.25)); let d = 0;
        for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) { const x = u.x0 + (i + 0.5) * (u.x1 - u.x0) / nx, y = u.y0 + (k + 0.5) * (u.y1 - u.y0) / ny, p = [pl.ursprung_m[0] + pl.ux[0] * x + pl.uy[0] * y, pl.ursprung_m[1] + pl.ux[1] * x + pl.uy[1] * y]; if (beb.some(z => inPoly(p, z.polygon_m))) d++; }
        drin += d; alle += nx * ny; det.push(t.name.replace(/ \(.*/, '') + ' ' + (100 * d / (nx * ny)).toFixed(1) + ' %'); }
      /* R215 (Eduard 13.12.2026): Toleranz bleibt 99 %. Darunter gelb „Rechteck-Näherung“ NUR beim geraden Trakt (ein Flügel = ein Rechteck), wenn die Trakt-Grundfläche des Rechners
         der Trakt-Zone entspricht (Flächen-Toleranz 1 % wie P1): der Rechner rechnet den Trakt als Rechteck, das Grundstück ist schief – Fläche stimmt, nur die Form weicht ab.
         Ecken und mehrere Flügel bleiben unter 99 % rot (dort liegt es an der Platzierung, nicht an der Rechteck-Form). */
      const pct = 100 * drin / alle, aT = plz.reduce((a, t) => a + t.grundflaeche_m2, 0), aZ = beb.reduce((a, z) => a + z.m2, 0), naeh = pct < 99 && plz.length === 1 && aZ > 0 && Math.abs(aT - aZ) / aZ <= 0.01;
      P('P2', 'Trakte nur in bebaubarer Zone (≥ 99 %)', pct >= 99 ? 'grün' : naeh ? 'gelb' : 'rot', pct.toFixed(1) + ' % der Trakt-Grundfläche in der Zone', '≥ 99 %', det.join(' · ') + (naeh ? ' · Rechteck-Näherung (R215): Trakt ' + r2(aT) + ' m² ↔ Zone ' + r2(aZ) + ' m², Form weicht ab' : '')); }
    const hofT = m.trakte.filter(t => t.hof); if (hofT.length) P('P2h', 'Hoftrakt in bebaubarer Hof-Zone', 'offen', null, null, 'Hoftrakt ohne Lage – nur Fläche prüfbar: ' + hofT.map(t => { const z = m.zonen.find(x => x.name === t.zone); return t.name + ' ' + t.grundflaeche_m2 + ' m² ↔ Zone ' + (z ? (z.bebaubar_max_m2 != null ? 'höchstens ' + z.bebaubar_max_m2 : z.m2) + ' m²' : 'fehlt'); }).join(' · ')); }
  // 3 keine Überschneidung von Bauteilen (Quader im lokalen Rahmen)
  { const B = []; strT.forEach(t => t.geschosse.forEach(g => g.rechtecke.forEach(q => B.push({ art: 'Baukörper', von: t.name, ...q, z0: g.fok_m, z1: g.decke_m }))));
    m.vorbauten.balkone.forEach(b => b.abschnitte.forEach((a, i) => a.je_geschoss.forEach(g => B.push({ art: 'Balkon', von: b.front + ' #' + (i + 1), ...g.platte, z0: g.fok_m, z1: g.fok_m + g.gelaender_m, vb: true }))));
    m.vorbauten.erker.forEach(e => e.geschosse.forEach(g => B.push({ art: 'Erker', von: e.front, ...e.koerper, z0: g.fok_m, z1: g.decke_m, vb: true })));
    let n = 0, max = 0; const det = new Set();
    for (let i = 0; i < B.length; i++) for (let k = i + 1; k < B.length; k++) { const a = B[i], b = B[k]; if (!a.vb && !b.vb && a.von === b.von) continue;
      const ox = ov1(a.x0, a.x1, b.x0, b.x1), oy = ov1(a.y0, a.y1, b.y0, b.y1), oz = ov1(a.z0, a.z1, b.z0, b.z1); if (ox > 0.01 && oy > 0.01 && oz > 0.01) { n++; max = Math.max(max, ox * oy * oz); det.add(a.art + ' ' + a.von + ' ↔ ' + b.art + ' ' + b.von + ' (' + (ox * oy).toFixed(2) + ' m²)'); } }
    P('P3', 'Keine Überschneidung von Bauteilen', n ? 'rot' : 'grün', n + ' Überschneidungen' + (n ? ', größte ' + max.toFixed(2) + ' m³' : ''), '0', [...det].slice(0, 4).join(' · ') + (m.trakte.some(t => t.hof) ? (n ? ' · ' : '') + 'Hoftrakt ohne Lage nicht einbezogen' : '')); }
  // 4 Balkon / Erker = Rechner-Werte und ≤ Rechner-Anteil
  { const f = []; const vb = m.vorbauten;
    vb.balkone.forEach(b => { const s = b.abschnitte.reduce((a, x) => a + (x.bis - x.von), 0); if (Math.abs(s - b.laenge_m) > 0.03) f.push('Balkon ' + b.front + ': Abschnitte ' + s.toFixed(2) + ' ≠ ' + b.laenge_m); if (b.laenge_m > b.anteil * b.fassade_m + 0.02) f.push('Balkon ' + b.front + ': ' + b.laenge_m + ' > ' + (b.anteil * b.fassade_m).toFixed(2)); });
    vb.erker.forEach(e => { if (e.laenge_m > e.anteil * e.fassade_m + 0.02) f.push('Erker ' + e.front + ': ' + e.laenge_m + ' > ' + (e.anteil * e.fassade_m).toFixed(2)); const l = e.achse === 'y' ? e.koerper.y1 - e.koerper.y0 : e.koerper.x1 - e.koerper.x0; if (Math.abs(l - e.laenge_m) > 0.03) f.push('Erker ' + e.front + ': Körper ' + l.toFixed(2) + ' ≠ ' + e.laenge_m); });
    // Gegenprobe gegen die Geschoß-Tabelle des Rechners (r.G): Σ m² der Fronten = Balkon-/Erker-m² des Geschoßes
    vb.kontrolle_je_geschoss.forEach(g => { const bs = vb.balkone.filter(b => b.geschosse.includes(g.L)).reduce((a, b) => a + b.m2_je_geschoss, 0), es = vb.erker.filter(e => e.geschosse.some(x => x.L === g.L)).reduce((a, e) => a + e.m2_je_geschoss, 0);
      if (Math.abs(bs - g.balkon_m2) > 0.05) f.push(g.name + ': Balkon ' + bs.toFixed(2) + ' ≠ Rechner ' + g.balkon_m2); if (Math.abs(es - g.erker_m2) > 0.05) f.push(g.name + ': Erker ' + es.toFixed(2) + ' ≠ Rechner ' + g.erker_m2); });
    { const eng = vb.balkone.filter(b => b.fassade_lokal && !b.passt); P('P4a', 'Balkonlänge des Rechners passt auf die freie Hoffassade des Modells', eng.length ? 'rot' : 'grün', eng.length + ' Fronten zu lang', '0', eng.map(b => b.front + ': Rechner ' + b.laenge_m + ' m (Hoffassade ' + b.fassade_m + ' m) ↔ Modell frei ' + b.fassade_lokal.frei_m + ' m, Platz ' + b.fassade_lokal.platz_m + ' m').join(' · ')); }
    P('P4', 'Balkon / Erker = Rechner-Werte und ≤ Rechner-Anteil', f.length ? 'rot' : 'grün', vb.balkone.length + ' Balkon-Fronten, ' + vb.erker.length + ' Erker-Fronten' + (f.length ? ', ' + f.length + ' Abweichungen' : ''), 'gleich', f.slice(0, 4).join(' · ')); }
  // 5 keine Vorbauten an Trennwänden (+ Nachbarabstand der Balkone aus GB-14)
  { const vb = m.vorbauten, pl = m.rahmen.platzierung;
    if (!pl) { P('P5', 'Keine Vorbauten an Trennwänden', vb.balkone.length + vb.erker.length ? 'offen' : 'grün', vb.balkone.length + vb.erker.length ? null : 'keine Vorbauten', null, vb.balkone.length + vb.erker.length ? 'keine Platzierung → Trennwände unbekannt' : ''); }
    else { const f = []; vb.balkone.forEach(b => b.abschnitte.forEach((a, i) => { const s = (a.wand || []).filter(x => x !== 'fassade'); if (s.length) f.push('Balkon ' + b.front + ' #' + (i + 1) + ' an ' + s.join('/')); }));
      vb.erker.forEach(e => { const s = (e.wand || []).filter(x => x !== 'strasse'); if (s.length) f.push('Erker ' + e.front + ' an ' + s.join('/')); });
      P('P5', 'Keine Vorbauten an Trennwänden', f.length ? 'rot' : 'grün', f.length + ' Vorbauten an Trennwand/Anschluss', '0', f.slice(0, 4).join(' · '));
      // Abstand der Balkon-Abschnitte zu den Enden der Hoffassade, die an der Nachbargrenze liegen
      const g = []; vb.balkone.forEach(b => { if (!b.fassade_lokal) return; b.abschnitte.forEach((a, i) => b.fassade_lokal.grenz_enden.forEach(ende => { const d = Math.min(Math.abs(a.von - ende), Math.abs(a.bis - ende)); if (d < b.abstand_nachbar_m - 0.02) g.push('Balkon ' + b.front + ' #' + (i + 1) + ': ' + d.toFixed(2) + ' m'); })); });
      P('P5a', 'Balkon ≥ Nachbarabstand (GB-14) von der Grundgrenze', g.length ? 'rot' : 'grün', g.length + ' Abschnitte zu nah', '0', g.slice(0, 4).join(' · ')); }
    P('P5f', 'Keine Fenster an Trennwänden', 'offen', null, null, 'Fenster fehlen im Rechner und im Modell'); }
  // 6 jede Terrasse / jeder Balkon hat eine Tür
  { const vb = m.vorbauten; let nb = 0, ob = 0; vb.balkone.forEach(b => b.abschnitte.forEach(a => a.je_geschoss.forEach(g => { nb++; if (!g.tuer) ob++; })));
    const ot = vb.terrassen.filter(t => !t.tuer);
    P('P6', 'Jede Terrasse / jeder Balkon hat eine Tür', ob + ot.length ? 'rot' : 'grün', 'Balkone ' + (nb - ob) + ' von ' + nb + ' · Terrassen ' + (vb.terrassen.length - ot.length) + ' von ' + vb.terrassen.length, 'alle', ot.map(t => t.trakt + ' Ebene ' + t.L + ' (' + t.m2 + ' m²) ohne Wand ≥ Türbreite').join(' · ')); }
  return out;
}
