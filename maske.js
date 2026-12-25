/* Rechner v4 „Gesetzbuch“ (Auftrag 29.11.2026): Residualwert in drei Verwertungen nach Prüfkette K12.0–K12.12, Gliederung Kurs-Menü residual 1–9 (R156).
   A17: Gesetzeswerte kommen NUR aus daten/gesetzbuch.json (GB-01 … GB-40), Preise aus daten/markt/*.json, alles andere aus einer R-Regel (STD, je Zeile die Nummer).
   Keine adressbezogenen Werte in diesem Code. Rechenkern ohne DOM (läuft in node: tools/rechner/test.mjs); Anzeige ab „Anzeige“. */

/* ── Standards aus R-Regeln (kein Gesetz). Jede Zahl mit Regel-Nr.; „o. R.“ = Standard ohne Regel → Zeile gelb + Vorschlag in REGELN_OFFEN ── */
export const STD = {
  geschoss: 2.90,                    // R112 Wohngeschoß 2,50 + 0,40
  dgGeschoss: 2.90, dgTop: 3.10,     // R182 (E19 Eduard 30.11.): DG 2,50 + 0,40; oberstes DG 2,50 + 0,60
  austritt: 2.10,                    // R168 lichte Türhöhe am Balkon-Austritt
  aw: 0.35, tw: 0.25, iw: 0.10,      // R151 Wanddicken (Kurs Gerstlgasse 18)
  qT: 0.1775, qI: 0.1861,            // R151 Wand-lfm je m² BGF (Gerstlgasse 41 / 43 lfm auf 231 m²) – ANNAHME, gelb (Auftrag Teil 2)
  stiege: 18.60, liftSchacht: 3.78, liftVor: 2.25, schachtJeWE: 0.6, weJeStiege: 4, gangB: 1.50,   // R151 E2 (Eduard 29.11. 21:33); Gangbreite 1,50 ohne Beleg → gelb „Wert offen“ (R199)
  fakMin: 0.72, fakMax: 0.78,        // R151 E2 Kontrolle
  balkonWert: 0.5, loggiaWert: 0.75, terrasseWert: 0.5,   // R131 · R187 · R169
  egMuell: 6, egKiwa: 10,            // R132 Allgemeinflächen EG
  kfzLiftEG: 40, kfzLiftKG: 20, kfzLiftEur: 100000, rampeB: 3,   // R153
  anlaufM: 5, anlaufNeigung: 0.05,   // R153 Anlauf „5 m ≤ 5 %“ – Wortlaut offen → gelb
  kgTiefe: 3.00,                     // R190 Kellertiefe (Vorbelegung, änderbar)
  garWand: 0.5, garStuetzen: 5, garStiege: 25, garLift: 3.78, garTechnik: 15, stpl: 25,   // R133 (E13: Stiegenhaus 25 + Personenliftschacht 3,78 je Stiegenhaus)
  rad: 2.40, lastenrad: 4.00,        // R160
  bau: 3000, garageEur: 1500,        // R154 · R184 · R255: €/m² INKLUSIVE 20 % USt (Kurs-Modus: Werte der Blätter, ohne Umrechnung)
  bnk: 0.17, bt: 0.05, verm: 0.03, gruen: 200,   // R172 · R173 · R174 · R175
  pfand: 1.3 * 0.012, bearb: 0.01,   // R176 · R177
  moAnkauf: 45, moBau: 24, fakBau: 0.5,   // R178
  makler: 0.03, notar: 0.0125, ust: 0.2,  // R138
  abbruchEur: 25,                    // R140
  staffel: [[10e6, 0.15], [20e6, 0.10], [Infinity, 0.07]],   // R142
  stplVerkauf: 20000,                // R161
  rendite: 0.04,                     // R162 Standard (Band 3,5–4,25 %: Bezirkszuordnung offen)
  ausfall: 0.10, afa: 0.015, koest: 0.25,   // R136 · R135
  weg: 80,                           // R139
  zins: 0.0285, ekAnkauf: 0.20, ekBau: 0.20, tilgJahre: 20,   // R190 Vorbelegung Zins · EK Ankauf · EK Bau · Laufzeit (änderbar)
  dachStandard: 4.5,                 // R113 E15: ohne Plandokument-Wert Dachwert 4,5 m, Umriss 45° (GB-11, BO § 81(4)) – Zeile gelb
  hofFlach: 5.0,                     // Vorlage-Kennzeichnung T21 (zuordnung_neu.py, Doku 55) – keine Rechengröße; Rechenschwelle = GB-14 (3 m)
};
const ROEM = ['', 'I', 'II', 'III', 'IV', 'V', 'VI'];
const GB_PFLICHT = ['GB-01', 'GB-02', 'GB-03', 'GB-04', 'GB-05', 'GB-06', 'GB-07', 'GB-08', 'GB-09', 'GB-10', 'GB-11', 'GB-12', 'GB-13', 'GB-14', 'GB-15', 'GB-16', 'GB-17', 'GB-18', 'GB-19', 'GB-20', 'GB-21', 'GB-22', 'GB-23', 'GB-24', 'GB-25', 'GB-26', 'GB-27', 'GB-28', 'GB-29', 'GB-30', 'GB-31', 'GB-32', 'GB-33', 'GB-34', 'GB-35', 'GB-36', 'GB-37', 'GB-38', 'GB-39', 'GB-40', 'GB-43', 'GB-44', 'GB-45', 'GB-46'];

/* ── Daten (Teil 1): fehlt/kaputt → Fehler (rot), keine Rechnung ── */
export function pruefeDaten(D) {
  const f = [];
  if (!D || !D.gb || !Array.isArray(D.gb.eintraege)) f.push('daten/gesetzbuch.json fehlt oder ist kaputt');
  else { const ids = new Set(D.gb.eintraege.map(e => e.id)); GB_PFLICHT.forEach(i => { if (!ids.has(i)) f.push('Gesetzbuch: ' + i + ' fehlt'); }); if (D.gb.eintraege.some(e => !e.werte || !e.fundstelle || typeof e.reihenfolge !== 'number')) f.push('Gesetzbuch: Eintrag ohne Werte/Fundstelle/Reihenfolge'); }
  if (!D || !D.ehl || !D.ehl.bezirke || Object.keys(D.ehl.bezirke).length !== 23) f.push('daten/markt/ehl_2025.json fehlt oder ist kaputt');
  if (!D || !D.spm || !D.spm.bezirke) f.push('daten/markt/stellplatz_miete.json fehlt oder ist kaputt');
  if (f.length) throw new Error(f.join(' · '));
  return D;
}
export async function ladeDaten(basis = '', ver = '') {   // FIX16: ver = Version der Seite – Daten-Dateien nie aus dem Zwischenspeicher einer älteren Version
  const j = async u => { const r = await fetch(basis + u + (/^\d+$/.test(ver) ? '?v=' + ver : '')); if (!r.ok) throw new Error(u + ' nicht ladbar (' + r.status + ')'); return r.json(); };
  const [gb, ehl, spm] = await Promise.all([j('daten/gesetzbuch.json'), j('daten/markt/ehl_2025.json'), j('daten/markt/stellplatz_miete.json')]);
  return pruefeDaten({ gb, ehl, spm });
}

/* ── Geometrie: Fläche + Umfang einer Vereinigung achsparalleler Rechtecke, je Rechteck eigene Ausschnitte (exakt, Koordinaten-Raster) ── */
export function flaecheUmfang(rects) {
  const xs = new Set(), ys = new Set();
  rects.forEach(r => { [r, ...(r.ex || [])].forEach(b => { xs.add(b.x0); xs.add(b.x1); ys.add(b.y0); ys.add(b.y1); }); });
  const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), ins = (b, x, y) => x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1;
  const C = []; for (let i = 0; i < X.length - 1; i++) { C.push([]); for (let k = 0; k < Y.length - 1; k++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[k] + Y[k + 1]) / 2; C[i].push(rects.some(r => ins(r, x, y) && !(r.ex || []).some(e => ins(e, x, y)))); } }
  let a = 0, u = 0; const at = (i, k) => i >= 0 && k >= 0 && i < C.length && k < C[i].length && C[i][k];
  for (let i = 0; i < C.length; i++) for (let k = 0; k < C[i].length; k++) if (C[i][k]) { const w = X[i + 1] - X[i], h = Y[k + 1] - Y[k]; a += w * h; if (!at(i - 1, k)) u += h; if (!at(i + 1, k)) u += h; if (!at(i, k - 1)) u += w; if (!at(i, k + 1)) u += w; }
  return { a, u };
}
/* Geometrie-Schnittstelle (R196): liest NUR das fertige Ergebnis von rechne() (Rg + P) und gibt die
   Footprint-Rechtecke je Geschoß mit FOK-Höhen heraus – dieselben Werte wie maske(L)/schnitt(), nichts neu
   gerechnet. Für den 3D-Prototyp. Ändert keine Zahl im Rechner (rein additiv). */
export function geometrie(r) {
  if (!r || !r.ok) return null;
  const P = r.P, EPS = 1e-9;
  // Restfläche eines Rechtecks minus Löcher (ex) als Liste achsparalleler Rechtecke – gleiches Gitter wie flaecheUmfang
  const rest = (base, ex) => {
    const xs = new Set([base.x0, base.x1]), ys = new Set([base.y0, base.y1]);
    (ex || []).forEach(b => { xs.add(Math.max(base.x0, Math.min(base.x1, b.x0))); xs.add(Math.max(base.x0, Math.min(base.x1, b.x1))); ys.add(Math.max(base.y0, Math.min(base.y1, b.y0))); ys.add(Math.max(base.y0, Math.min(base.y1, b.y1))); });
    const X = [...xs].sort((a, b) => a - b), Y = [...ys].sort((a, b) => a - b), ins = (b, x, y) => x > b.x0 + EPS && x < b.x1 - EPS && y > b.y0 + EPS && y < b.y1 - EPS, out = [];
    for (let i = 0; i < X.length - 1; i++) { let run = null;   // Zeilen waagrecht zusammenfassen (weniger Meshes)
      for (let k = 0; k < Y.length - 1; k++) { const x = (X[i] + X[i + 1]) / 2, y = (Y[k] + Y[k + 1]) / 2, voll = x > base.x0 && x < base.x1 && y > base.y0 && y < base.y1 && !(ex || []).some(e => ins(e, x, y));
        if (voll) run = run ? (run.y1 = Y[k + 1], run) : { x0: X[i], x1: X[i + 1], y0: Y[k], y1: Y[k + 1] }; else if (run) { out.push(run); run = null; } }
      if (run) out.push(run); }
    return out;
  };
  const wings = r.Rg.map(rg => {
    const n = rg.nV + rg.tops.length, lv = [];
    for (let L = 0; L < n; L++) {
      if (L < rg.nV) { const z0 = L ? rg.eg + (L - 1) * P.geschoss : 0, z1 = L ? z0 + P.geschoss : rg.eg;
        lv.push({ L, art: 'voll', z0, z1, rects: [{ x0: rg.x0, x1: rg.x1, y0: rg.y0, y1: rg.y1 }] }); }
      else { const k = L - rg.nV, top = rg.tops[k], z0 = rg.decke + k * P.dgGeschoss, ex = rg.exFn(Math.max(0, top - rg.ghS), Math.max(0, top - rg.ghH));
        lv.push({ L, art: 'dg', z0, z1: top, rects: rest({ x0: rg.x0, x1: rg.x1, y0: rg.y0, y1: rg.y1 }, ex) }); }
    }
    // Terrassen (R196, Darstellung): freie Deckenfläche = Grundriss der unteren Ebene minus Grundriss der Ebene darüber, auf FOK der oberen Ebene. Nur Lage/Fläche aus den Rechner-Grundrissen; keine Wertung (R169 rechnet im Standard keine Dachterrasse)
    const terr = [];
    for (let i = 0; i < lv.length - 1; i++) { const rs = lv[i].rects.flatMap(lr => rest(lr, lv[i + 1].rects)), m2 = rs.reduce((s, q) => s + (q.x1 - q.x0) * (q.y1 - q.y0), 0); if (m2 > EPS) terr.push({ L: lv[i + 1].L, z: lv[i + 1].z0, m2, rects: rs }); }
    return { name: rg.name, hof: !!rg.f.hof, gv: !!rg.f.gv, ghS: rg.ghS, ghH: rg.ghH, dMax: rg.dMax, eg: rg.eg, nV: rg.nV, dg: rg.tops.length, x0: rg.x0, x1: rg.x1, y0: rg.y0, y1: rg.y1, tiefe: rg.y1 - rg.y0, front: rg.x1 - rg.x0, ebenen: lv, terrassen: terr };
  });
  return { wings, P: { geschoss: P.geschoss, dgGeschoss: P.dgGeschoss, dgTop: P.dgTop, kgTiefe: P.kgTiefe }, w: { geschosse: r.w.geschosse, dg: r.w.dg } };
}

/* ── K12.1 Vorlage (Kennzeichnung nach zuordnung_neu, Entscheidungsbaum E0–E6 als Bausteine). orange = keine Vorlage → keine Rechnung ── */
export function waehleVorlage(E) {
  const F = (E.fluegel || []).filter(f => f.bebaubar !== false), H = E.hof || {}, ht = H.hoftrakt || [], B = [], gelb = [];
  const out = (vorlage, untertyp, ohneKurs, leer) => ({ vorlage, untertyp, ohneKurs: ohneKurs || null, leer: !!leer, bausteine: B, gelb });   // R195: ohne Kursbeispiel wird nach Gesetz gerechnet
  if (!F.length && !ht.length) return out('KEINE (kein Bauland/Grünland)', '', 'kein bebaubarer Bauteil im Plan gelesen', true);
  if (E.lage === 'Ecke' || (E.trakte || 1) > 1) { B.push('E0 Ecke / mehrere Trakte: Flügel je Front (R126), Eck-Regel § 75(5) (R157)'); gelb.push('E0: kein ImmoPauker-Kursbeispiel (Eck-Methode aus Buch Cäsargasse / Kurs Herminengasse)'); }
  let v, u, ohne = null;
  if (ht.length) {
    v = 'T47 Theresiengasse'; const gv = ht.every(h => h.gv && h.bk === 1), wohnen = ht.every(h => !h.gv && h.bk === 1), bkx = ht.some(h => h.bk > 1);
    u = bkx ? 'Hoftrakt BK ' + [...new Set(ht.filter(h => h.bk > 1).map(h => ROEM[h.bk]))].sort().join('/') : gv ? 'Hoftrakt W GV I 4,5 m (= Kurs)' : wohnen ? 'Hoftrakt W I 6,5 m (Wohnen)' : 'Hoftrakt gemischt GV I 4,5 + I 6,5';
    if (ht.some(h => h.prozent != null)) u += ' [x %]';
    B.push(gv ? 'E1 Hoftrakt-Geschäft (GV + Flachdach) = Baustein T47' : 'E1 Hoftrakt ohne Kursbeleg'); if (!gv) gelb.push('E1: Hoftrakt Wohnen / BK > I – kein Kursbeispiel (R127)');
  } else if (H.unklar && !(H.g > 0 || H.gBB > 0)) { v = 'OFFEN'; u = 'Hof-Bauland ohne BK'; ohne = 'Hof-Bauland ohne Bauklasse'; }
  else if (!(H.g > 0 || H.gBB > 0 || H.unklar)) { v = 'KEINE (kein Hof)'; u = ''; ohne = 'kein Hof gelesen'; }
  else if (H.tiefe != null && H.tiefe < STD.hofFlach) { v = 'T21 Tigergasse'; u = 'Hof G < 5 m'; }
  else if (H.gBB > 0 && H.g > 0) { v = 'G8 Gartengasse'; u = 'Hof teils BB1 (' + Math.round(H.gBB / (H.g + H.gBB) * 100) + ' % BB1)'; }
  else if (H.gBB > 0) { v = 'G8 Gartengasse'; u = 'Hof ganz BB1 (Kurs: Hälfte)'; }
  else { v = 'L50 Leitermayergasse'; u = F.every(f => f.bk === 4) && E.p754Eingeschraenkt ? 'A2-Kandidat Zentagasse 6 (BK IV, § 75(4) schränkt ein)' : 'A1 Hof G ohne BB'; }
  B.push(H.gBB > 0 || H.bbFreiPct ? 'E2 Garage: BB-Fläche nicht unterbaubar' : H.erdkernPct ? 'E2 Garage: Erdkern laut PD' : 'E2 Garage: ganzer Bauplatz (R159)');
  if (H.hintereGrenze != null) B.push('E3 hintere Grenze ' + H.hintereGrenze + ' m');
  B.push('E4 Vorbauten Straße: ' + [...new Set(F.map(f => f.vorbau || 'erlaubt'))].join(' / '));
  B.push('E5 EG: ' + (F.some(f => f.gv) ? 'Geschäft (GV)' : F.some(f => f.egOhneWohnung) ? 'straßenseitig ohne Wohnung' : 'Wohnen'));
  B.push('E6 Dach: ' + (E.dach && E.dach.wert != null ? E.dach.wert + ' m (' + (E.dach.quelle || '?') + ')' : 'Dach nach Gesetz-Standard 45° / ' + STD.dachStandard.toLocaleString('de-AT', { minimumFractionDigits: 1 }) + ' m – Plandokument nicht geprüft'));
  return out(v, u, ohne);
}

/* ── Rechenkern ── */
export function rechne(E, D, O = {}) {
  pruefeDaten(D);
  const GB = Object.fromEntries(D.gb.eintraege.map(e => [e.id, e.werte])), kurs = O.modus === 'kurs', P = { ...STD, ...(O.P || {}) };
  const Z = [], RC = {}, gelb = [], w = {};
  const z = (g, t, v, regel, amp) => Z.push({ g, t, v, regel, amp: amp || '' });
  const rc = (id, st, beleg) => { if (!RC[id] || st === 'ja') RC[id] = { st, beleg }; };
  const warn = (t, regel) => { gelb.push(t); z(9, t, '', regel || '', 'gelb'); };
  const rd = v => P.runden != null ? Math.round(v * 10 ** P.runden) / 10 ** P.runden : v;
  const vor = waehleVorlage(E); w.vorlage = vor.vorlage; w.untertyp = vor.untertyp;
  rc('R127', 'ja', 'Vorlage ' + vor.vorlage + (vor.untertyp ? ' · ' + vor.untertyp : '')); rc('R156', 'ja', 'Gliederung 1–9');
  z(1, 'Vorlage (Kennzeichnung)', vor.vorlage + (vor.untertyp ? ' · ' + vor.untertyp : ''), 'R127', vor.ohneKurs || vor.gelb.length ? 'gelb' : '');
  vor.bausteine.forEach(b => z(1, 'Baustein', b, 'R127')); vor.gelb.forEach(t => warn(t, 'R127'));
  const rot = [], leerErg = grund => { warn('ohne Kursbeispiel – ' + grund + ': keine Baumasse, Grundwert nicht gerechnet (wird geprüft)', 'R195'); rc('R195', 'offen', grund); return { ok: true, leer: grund, vorlage: vor, modus: 'geltend', Rg: [], Ebn: [], G: [], Vn: [], Z, RC, gelb, rot, w: { ...w, wnf: 0, we: 0, stpl: 0, pflicht: 0, bgf: 0, trakt: 0, liftHof: [], fakBk: [] }, P, fluegel: [] }; };
  if (vor.leer) return leerErg(vor.ohneKurs);
  if (E.rechnetNicht) return leerErg(E.rechnetNicht);   // PLAN-3: Nutzung laut BB des Plandokuments (z. B. keine Wohnungen) – bildet der Rechner nicht ab
  if (vor.ohneKurs) { warn('ohne Kursbeispiel – nach Gesetz gerechnet (' + vor.ohneKurs + ')', 'R195'); rc('R195', 'ja', vor.ohneKurs + ': Gesetz-Bausteine in Reihenfolge, Maximum (R116)'); if ((E.hof || {}).unklar) warn('Hof-Bauland ohne Bauklasse: Höhe im Plan nicht bestimmt → Hof-Teil nicht bebaut gerechnet (Feld leer)', 'R195'); } else rc('R195', 'nein', 'Kursbeispiel vorhanden');
  w.ohneKurs = vor.ohneKurs;
  if (E.masse === 'vektor') { z(1, 'Maße (Straßenbreite, Trakttiefe, Fronten, Dachvorgabe)', 'Plandokument (Vektor)', 'R191'); rc('R191', 'ja', 'Planzahlen aus dem Vektor-Plandokument'); }
  else if (E.masse === 'raster') { warn('Straßenbreite und Trakttiefe gemessen, nicht aus Plan (Rasterbild ± 0,3 m)', 'R191'); rc('R191', 'offen', 'kein Vektor-Eintrag → Raster-Leser'); }
  else rc('R191', 'nein', 'Eingaben direkt übergeben (Test)');
  // K12.0 Bestand · Abbruch · Bausperre
  if (E.bausperre) { z(1, 'Bausperre (§ 8 BO)', 'Stopp – wird geprüft', 'GB-01 R106', 'rot'); rc('GB-01', 'ja', 'Bausperre gemeldet'); return { ok: false, orange: 'Bausperre – keine Rechnung', vorlage: vor, Z, RC, gelb, w }; }
  rc('GB-01', 'nein', 'keine Bausperre gemeldet');
  rc('GB-02', E.schutzzone || E.baujahrVor1945 ? 'ja' : 'nein', E.schutzzone ? 'Schutzzone: Abbruch bewilligungspflichtig' : E.baujahrVor1945 ? 'Bau vor ' + GB['GB-02'].baujahr_grenze + ': Bestätigung MA 19' : 'kein Auslöser gemeldet');
  if (E.schutzzone || E.baujahrVor1945) z(1, 'Abbruch', E.schutzzone ? 'Schutzzone: bewilligungspflichtig' : 'Bau vor ' + GB['GB-02'].baujahr_grenze + ': Bestätigung MA 19 nötig', 'GB-02 R106', 'gelb');
  rc('GB-03', E.wohnzone ? 'ja' : 'nein', E.wohnzone ? 'Wohnzone: keine Kurzzeit-Verwertung im Ertrag (max. ' + GB['GB-03'].kurzzeit_tage_max + ' Tage)' : 'keine Wohnzone gemeldet');
  if (E.wohnzone) z(1, 'Wohnzone', 'keine Kurzzeitvermietung im Ertrag', 'GB-03 R99');
  rc('GB-28', E.gf ? 'offen' : 'nein', E.gf ? 'Widmung GF: Grundkosten-Deckel, Beleg offen' : 'keine GF-Widmung gemeldet'); if (E.gf) warn('Geförderter Wohnbau (GF): Grundwert gedeckelt – wird geprüft', 'GB-28');
  const abtr = E.abtretung || 0, BP = Math.max((E.bauplatz || 0) - abtr, 0); w.bauplatz = BP;
  rc('GB-04', abtr ? 'ja' : 'nein', abtr ? 'Abtretung ' + abtr.toFixed(2) + ' m² abgezogen' : 'keine Abtretung'); z(2, 'Bauplatz nach Abtretung' + (E.masse === 'vektor' ? ' (Planfläche)' : ''), BP, 'GB-04 R65' + (E.masse === 'vektor' ? ' R193' : ''));
  // R201 (Eduard 30.11.): Werte aus Raster-/Scan-Leser oder nur aus den Stadt-Daten = GELESEN bzw. ein Beleg → nie Tatsache: Grundwert gelb „unsicher – Plan prüfen“; Widerspruch → rot, Teil nicht im Grundwert
  if (!kurs && E.r201) { w.unsicher = E.r201.unsicher || []; z(1, 'Grundwert unsicher – Plan prüfen: ' + w.unsicher.join(' · '), '', 'R201', 'gelb'); (E.r201.widerspruch || []).forEach(x => { rot.push(x); z(2, 'Widerspruch: ' + x, '', 'R201', 'rot'); }); (E.r201.hinweis || []).forEach(x => { gelb.push(x); z(2, x, '', 'R201', 'gelb'); }); (E.fluegel || []).filter(f => f.nurStadt).forEach(f => { const t = f.name + ': ' + Math.round(f.front * f.tiefe) + ' m² – nur aus den Stadt-Daten, im Plan nicht gelesen; mitgerechnet (Form angenommen)'; gelb.push(t); z(2, t, '', 'R201 R116', 'gelb'); }); rc('R201', 'ja', 'gelesen, nicht bestätigt' + ((E.r201.widerspruch || []).length ? '; Widerspruch im Hof (rot)' : '')); } else rc('R201', 'nein', kurs ? 'Kurs-Modus' : 'Maße und Widmung aus dem Vektor-Plandokument (Planzahlen)');
  if (!kurs && E.bestimmungen && E.bestimmungen.length) { w.bestimmungen = E.bestimmungen; w.pdNr = E.pd || null; rc('R206', 'ja', E.bestimmungen.filter(x => x.gilt.some(g => g.gilt)).length + ' von ' + E.bestimmungen.length + ' allgemeinen Bestimmungen gelten hier'); } else rc('R206', 'nein', kurs ? 'Kurs-Modus' : 'kein Textteil im Vektor-Eintrag');
  if (E.einlage) { z(2, 'Einlage umfasst weitere Bauplätze (' + Math.round(E.einlage.weitereM2) + ' m² in ' + E.einlage.weitere + ' weiteren Plan-Bauplätzen; Einlage laut Grundbuch ' + Math.round(E.einlage.m2) + ' m²) – gerechnet nur der Bauplatz dieser Hausnummer', E.bauplatz, 'R197'); rc('R197', 'ja', 'Bauplatz der Hausnummer ' + E.bauplatz + ' m² von Einlage ' + Math.round(E.einlage.m2) + ' m²'); rc('R193', 'ja', 'Planfläche; Flächenvergleich entfällt (Einlage mit mehreren Bauplätzen, R197)'); w.einlage = E.einlage; }
  else if (E.planMehr) { const t = 'Plan-Bauplatz umfasst weitere Grundstücke (' + E.planMehr.gnr.join(', ') + ') – gerechnet der ganze Plan-Bauplatz ' + Math.round(E.bauplatz) + ' m²; diese Einlage laut Grundbuch ' + Math.round(E.planMehr.m2Live) + ' m²'; z(2, t, E.bauplatz, 'R207', 'gelb'); gelb.push(t); w.planMehr = E.planMehr; rc('R207', 'ja', E.planMehr.gnr.join(', ')); rc('R197', 'nein', 'Live-Bauplatz liegt im Plan-Bauplatz'); rc('R193', 'ja', 'Planfläche; Flächenvergleich entfällt (R207)'); }
  else if (E.grundbuch != null) { rc('R197', 'nein', 'Einlage = ein Plan-Bauplatz'); const q = Math.abs(E.grundbuch - E.bauplatz) / E.bauplatz, ab = q > FLAECHE_GELB, gross = q > VEKTOR_TOL;   // R193: gerechnet mit der Planfläche; über 2 % gelb, über 5 % rot
    z(2, 'Grundbuchfläche (nur Hinweis)' + (gross ? ' – Fläche weicht ' + pz(q) + ' % ab – prüfen' : ab ? ' – weicht mehr als 2 % von der Planfläche ' + E.bauplatz.toFixed(2) + ' m² ab' : ''), E.grundbuch, 'R193', gross ? 'rot' : ab ? 'gelb' : '');
    if (gross) rot.push('Fläche weicht ' + pz(q) + ' % ab – prüfen (Grundbuch ' + Math.round(E.grundbuch) + ' m², Plan ' + Math.round(E.bauplatz) + ' m²; gerechnet mit der Planfläche)'); else if (ab) gelb.push('Grundbuchfläche ' + Math.round(E.grundbuch) + ' m² ↔ Planfläche ' + Math.round(E.bauplatz) + ' m² (gerechnet mit der Planfläche, R193)'); w.flaecheAbw = q; rc('R193', 'ja', 'Planfläche ' + E.bauplatz + ' m², Grundbuch ' + E.grundbuch + ' m²' + (gross ? ' – über 5 %, rot' : '')); } else { rc('R193', 'nein', 'kein Vektor-Abgleich'); rc('R197', 'nein', 'kein Vektor-Abgleich'); }
  // K12.1 Bauweise
  const F = E.fluegel.filter(f => f.bebaubar !== false), offen = F.some(f => f.bauweise && f.bauweise !== 'g');
  rc('GB-05', offen ? 'offen' : 'ja', offen ? 'Bauweise nicht g: Abstände § 79 nicht gerechnet' : 'Bauweise g: Grenze zu Grenze'); if (offen) warn('Bauweise nicht geschlossen: Abstandsflächen § 79 nicht gerechnet – wird geprüft', 'GB-05');
  // K12.2 Höhe je Flügel (R143, R129, R126)
  const BK = GB['GB-06'], ZU = GB['GB-08'].zuschlag;
  F.forEach(f => {
    const rahmen = f.bk === 6 ? null : (BK[ROEM[f.bk]] || [])[1]; f.bkMax = f.planhoehe != null ? f.planhoehe : rahmen;   // GB-07 Planhöhe vor Rahmen (A16)
    if (f.bkMax == null) { f.gh = null; return; }
    const bkR = f.bkGegenueber ? Math.min(f.bk, f.bkGegenueber) : f.bk;
    if (f.ghFix != null) { f.gh = Math.min(f.ghFix, f.bkMax); f.grund = (f.sb ? 'Straßenbreite ' + f.sb.toFixed(2) + ' m (' + ({ S: 'schwarze Planzahl', F: 'aus den Fluchtlinien gemessen', K: 'aus dem Kataster gemessen' }[f.sbQ] || 'Planzahl') + ') → ' : '') + 'Höhe des Flügels ' + f.gh.toFixed(2) + ' m laut Vektor-Paket (R126, § 75(4)/(5) dort gerechnet)'; }
    else if (f.schutzzone) { f.gh = f.bkMax; f.grund = 'Schutzzone § 75(6): Plan/BK-Höhe'; rc('GB-10', 'ja', f.name + ': ' + f.grund); }
    else if (f.abs4a) { f.gh = f.bkMax; f.grund = f.sbGrund || '§ 75(4) gilt nicht – Grund nicht im Paket'; }   // R225 (Eduard 14.12.2026 23:40): § 75 Abs. 4a nur in den zwei Fällen des Gesetzes – der Grund steht je Front im Paket (sbGrund), nie stillschweigend „4a“
    else if (f.hof) { f.gh = f.bkMax; f.grund = 'nicht an der Straße: § 75(4) gilt nicht'; }
    else if (f.sb) { const zu = bkR <= 2 ? ZU.I : bkR === 3 ? ZU.III : bkR === 4 ? (f.sb + (f.sbAb || 0) <= 15 ? ZU.IV_bis15 : ZU.IV_ueber15) : null, br = f.sb + (f.sbAb || 0); f.gh75 = zu == null ? br * 2 : br + zu;   // sbAb: Rücksprung hinter der Fluchtlinie (§ 75 Abs. 4b)
      f.ein = f.gh75 < f.bkMax; f.gh = Math.min(f.bkMax, f.gh75); f.grund = (f.sbAb ? '(' + f.sb.toFixed(2) + ' + ' + f.sbAb.toFixed(2) + ' Vorgarten)' : f.sb.toFixed(2)) + (zu == null ? ' × 2' : ' + ' + zu) + ' = ' + f.gh75.toFixed(2) + (f.ein ? ' kleiner als ' : ' nicht kleiner als ') + f.bkMax.toFixed(2); }
    else { f.gh = f.bkMax; f.grund = 'Straßenbreite fehlt → § 75(4) nicht geprüft'; warn(f.name + ': ' + f.grund, 'R143'); }
    f.ghHof = f.bkMax;   // R129 Hofseite volle Höhe
    z(3, 'Gebäudehöhe ' + f.name, f.gh, 'GB-06 GB-07 GB-08 R143', ''); z(3, '· Rechenweg', f.grund, 'R143');
  });
  if (F.some(f => f.gh == null)) return leerErg('Bauklasse VI / Höhe im Plan nicht gelesen');
  rc('GB-06', 'ja', F.map(f => 'BK ' + ROEM[f.bk] + ' → ' + f.bkMax).join(' · ')); rc('GB-07', F.some(f => f.planhoehe != null) ? 'ja' : 'nein', F.some(f => f.planhoehe != null) ? 'Planhöhe vor BK-Rahmen' : 'keine Höhenzahl im Plan');
  rc('GB-08', F.some(f => f.gh75) ? 'ja' : 'nein', F.filter(f => f.grund).map(f => f.grund).join(' · ')); rc('R143', 'ja', F.map(f => f.name + ' ' + f.gh.toFixed(2)).join(' · ')); rc('R129', 'ja', 'Hofseite = Plan/BK-Höhe');
  if (!RC['GB-10']) rc('GB-10', 'nein', 'keine Schutzzone an einer Front');
  // Dach (R113, R118)
  const dachPD = E.dach && E.dach.wert != null, dach0 = dachPD ? E.dach : { wert: P.dachStandard, quelle: 'Gesetz-Standard § 81(4) BO (kein Plandokument-Wert)' }, dach = E.staffelVerbot || E.flachdachBB ? { ...dach0, staffelverbot: dach0.staffelverbot || !!E.staffelVerbot, flachdach: dach0.flachdach || !!E.flachdachBB } : dach0, dachOk = !(dach.flachdach && dach.staffelverbot);
  if (!dachPD) warn('Dachgeschoß nach Gesetz-Standard (45° ab Gebäudehöhe, Dachwert ' + P.dachStandard.toFixed(2) + ' m): Plandokument nicht geprüft – Flachdach/Staffelverbot möglich', 'R113 GB-11'); w.dachPD = dachPD;
  if (!dachOk) warn('Flachdach-Pflicht + Staffelverbot: kein Dachgeschoß (R118)', 'R118');
  rc('R113', 'ja', 'Dachwert ' + dach.wert + ' m · ' + (dach.quelle || '') + (dachPD ? '' : ' (gelb)')); rc('GB-11', dach.wert != null ? 'ja' : 'offen', 'Umriss ' + GB['GB-11'].winkel + '° ab GH, Dachwert ' + (dach.wert != null ? dach.wert : '?') + ' m (höchstens ' + GB['GB-11'].dach_max_m + ')');
  rc('R118', dach.flachdach ? 'ja' : 'nein', dach.flachdach ? (dach.staffelverbot ? 'Flachdach + Staffelverbot → kein DG' : 'Flachdach allein → DG zurückgesetzt zählt') : 'keine Flachdach-Pflicht');
  const stapel = (gh, gv, egMin) => { const eg = Math.max(gv ? GB['GB-15'].fussboden_m : (P.egHoehe || P.geschoss), egMin || 0); const nV = Math.max(1, gh >= eg ? 1 + Math.floor((gh - eg + 1e-9) / P.geschoss) : 1); return { nV, decke: eg + (nV - 1) * P.geschoss, eg }; };
  const dgTops = (decke, dMax) => { let n = 0; while (dachOk && n < 4 && decke + n * P.dgGeschoss + P.dgTop <= dMax + 1e-9) n++; return Array.from({ length: n }, (_, k) => decke + (k + 1 < n ? (k + 1) * P.dgGeschoss : k * P.dgGeschoss + P.dgTop)); };
  // Regionen (Flügel je Front, Eck-Abschnitt) – K12.2 R126, R157
  const Rg = []; let eckZeile = null;
  const reg = (f, name, x0, x1, y0, y1, exFn, ghS) => { const s = stapel(ghS, f.gv, f.egMin), dMax = Math.min(ghS, f.ghHof) + (f.dachM != null ? f.dachM : (dach.wert || 0)); Rg.push({ f, name, x0, x1, y0, y1, exFn, ghS, ghH: f.ghHof, ...s, dMax, tops: dgTops(s.decke, dMax) }); };   // PLAN-3: egMin (EG-Raumhöhe laut PD) · dachM (BB: Dach nicht über der Gebäudehöhe)
  const str = F.filter(f => !f.hof), eck2 = E.lage === 'Ecke' && str.length === 2 && F.length === 2;
  if (eck2) {
    const [a, b] = str, H = a.gh > b.gh || (a.gh === b.gh && a.front >= b.front) ? a : b, N = H === a ? b : a, TH = H.tiefe, TN = N.tiefe;
    let L75 = 0, grund;
    if (H.gh === N.gh) grund = 'beide Fronten gleich hoch (' + H.name + ' ' + H.gh.toFixed(2) + ' m = ' + N.name + ' ' + N.gh.toFixed(2) + ' m, je ' + H.grund + ')';
    else if (H.bkMax !== N.bkMax && !P.eck75) grund = 'Unterschied aus verschiedener Bauklasse/Planhöhe → § 75(5) gilt nicht';
    else if (H.schutzzone && N.schutzzone && !P.eck75) grund = 'beide Fronten in der Schutzzone (Abs. 6, Eingabe schutzzone = ja) → kein Abs. 4 → kein Abs. 5';
    else if (H.schutzzone && !N.schutzzone && N.gh < N.bkMax && !P.eck75) { w.eckAuslegung = true; L75 = Math.max(0, Math.min(GB['GB-43'].eck_laenge_max_m, N.front) - TH); grund = 'Auslegung (GB-43): Schutzzone nur an ' + H.name + ' (Abs. 6), ' + N.name + ' durch Abs. 4 niedriger (' + N.gh.toFixed(2) + ' m) → Abs. 5 greift, größere Höhe auf ' + Math.min(GB['GB-43'].eck_laenge_max_m, N.front).toFixed(2) + ' m ab Außeneck; über den höheren Flügel hinaus (' + GB['GB-43'].eck_laenge_max_m + ' − ' + TH.toFixed(2) + ') × ' + TN.toFixed(2); }   // R157 (4), GB-43
    else if ((H.schutzzone || N.schutzzone) && !P.eck75) { w.eckOffen = true; grund = 'wird geprüft: Schutzzone nur an einer Front (' + (H.schutzzone ? H.name : N.name) + '), die andere Front ist nicht durch Abs. 4 niedriger (' + H.gh.toFixed(2) + ' ↔ ' + N.gh.toFixed(2) + ' m) – ohne Mehrfläche gerechnet'; }
    else { L75 = Math.max(0, Math.min(GB['GB-09'].max_m, N.front) - TH); grund = 'Höhen verschieden nach Abs. 4 → größere Höhe auf ' + Math.min(GB['GB-09'].max_m, N.front).toFixed(2) + ' m ab Außeneck; über den höheren Flügel hinaus (' + GB['GB-09'].max_m + ' − ' + TH.toFixed(2) + ') × ' + TN.toFixed(2); }
    const hof = r => [{ x0: TH - r, x1: TH, y0: TN - r, y1: H.front }, { x0: TH - r, x1: N.front, y0: TN - r, y1: TN }];
    reg(H, 'Flügel ' + H.name + ' (mit Ecke)', 0, TH, 0, H.front, (rS, rH) => [{ x0: 0, x1: rS, y0: 0, y1: H.front }, { x0: 0, x1: TH, y0: 0, y1: rS }, ...hof(rH)], H.gh);
    if (L75 > 0) reg({ ...N, ghHof: H.ghHof }, 'Eck-Abschnitt § 75(5) an ' + N.name, TH, TH + L75, 0, TN, (rS, rH) => [{ x0: TH, x1: TH + L75, y0: 0, y1: rS }, ...hof(rH)], H.gh);
    if (N.front - TH - L75 > 0) reg(N, 'Flügel ' + N.name, TH + L75, N.front, 0, TN, (rS, rH) => [{ x0: TH + L75, x1: N.front, y0: 0, y1: rS }, ...hof(rH)], N.gh);
    w.eck75 = L75 * TN; w.eckGreift = L75 > 0 || (H.gh !== N.gh && (grund.startsWith('Höhen') || !!w.eckAuslegung)); eckZeile = '§ 75(5) Eck: greift ' + (w.eckGreift ? 'ja' : 'nein') + ' · ' + grund + ' · Länge ' + (w.eckGreift ? Math.min(GB['GB-09'].max_m, N.front).toFixed(2) : '0,00') + ' m · Mehrfläche ' + (L75 * TN).toFixed(2) + ' m² je Geschoß';
    rc('R126', 'ja', 'Ecke einmal beim höheren Flügel (' + H.name + ')');
  } else {
    let xs = 0, xh = 1e5; F.forEach(f => { const T = f.flaeche && f.front ? f.flaeche / f.front : f.tiefe, x0 = f.hof ? xh : xs, x1 = x0 + f.front; if (f.hof) xh = x1 + 1000; else xs = x1;   // Flügel eines Straßentrakts liegen aneinander (gemeinsame Wand zählt nicht zum Umfang), Hoftrakt steht frei
      reg(f, (f.hof ? 'Hoftrakt ' : 'Trakt ') + f.name, x0, x1, 0, T, f.frei ? (rS, rH) => [{ x0, x1, y0: 0, y1: rH }, { x0, x1, y0: T - rH, y1: T }, { x0, x1: x0 + rH, y0: 0, y1: T }, { x0: x1 - rH, x1, y0: 0, y1: T }] : (rS, rH) => [{ x0, x1, y0: 0, y1: rS }, { x0, x1, y0: T - rH, y1: T }], f.gh); });
    if (E.lage === 'Ecke') { const ea = F.filter(f => f.eckAbschnitt), em = ea.reduce((x, f) => x + f.front * f.tiefe, 0); w.eck75 = em; w.eckGreift = em > 0; eckZeile = '§ 75(5) Eck: greift ' + (em > 0 ? 'ja' : 'nein') + ' · Ecke mit ' + str.length + ' Flügeln/Abschnitten: Eck-Abschnitt ' + (em > 0 ? 'laut Paket (R126) übernommen' : 'im Paket nicht vorhanden (gleiche Höhe, andere Bauklasse oder Schutzzone)') + ' · Länge ' + (em > 0 ? 'höchstens ' + GB['GB-09'].max_m + ',00' : '0,00') + ' m · Mehrfläche ' + em.toFixed(2) + ' m² je Geschoß'; warn('Ecke mit mehr als 2 Flügeln/Trakt-Teilen: Flügel einzeln gerechnet (Eck-Geometrie vereinfacht)', 'R126'); rc('R126', 'offen', 'mehr als 2 Flügel: vereinfacht'); }
    else { eckZeile = '§ 75(5) Eck: greift nein · keine Ecke (eine Hauptfront) · Länge 0,00 m · Mehrfläche 0,00 m²'; rc('R126', 'nein', 'keine Ecke'); }
  }
  z(3, eckZeile, '', w.eckAuslegung ? 'GB-09 GB-43 R157' : 'GB-09 R157', w.eckOffen || w.eckAuslegung ? 'gelb' : ''); if (w.eckOffen) gelb.push('§ 75(5) Eck-Regel wird geprüft (Schutzzone nur an einer Front)'); if (w.eckAuslegung) gelb.push('§ 75(5) bei Schutzzone an nur einer Front: Auslegung (GB-43)'); rc('GB-43', w.eckAuslegung ? 'ja' : 'nein', w.eckAuslegung ? 'Schutzzone nur an einer Front → Abs. 5 gerechnet (Auslegung, gelb)' : 'keine Schutzzone an nur einer Front'); rc('R157', w.eckOffen ? 'offen' : 'ja', eckZeile); rc('GB-09', w.eckGreift ? 'ja' : 'nein', eckZeile); w.eckZeile = eckZeile;
  // Geschoß-Ebenen: BGF + Umfang je Ebene (R150/R112, R117, R121, R165, R182)
  const maske = L => Rg.map(r => { if (L < r.nV) return { ...r, art: 'voll' }; const k = L - r.nV; if (k >= r.tops.length) return null; const top = r.tops[k]; return { ...r, art: 'dg', top, ex: r.exFn(Math.max(0, top - r.ghS), Math.max(0, top - r.ghH)) }; }).filter(Boolean);
  Rg.forEach(r => { r.tops = r.tops.filter((top, k) => flaecheUmfang([{ ...r, ex: r.exFn(Math.max(0, top - r.ghS), Math.max(0, top - r.ghH)) }]).a > 0.005); });
  Rg.forEach(r => { const g = r.f.geschMax; if (!g) return; const vor = r.nV + '+' + r.tops.length; if (r.nV > g.hg) r.nV = g.hg; r.tops = r.tops.slice(0, g.dg); while (r.nV + r.tops.length > g.summe) { if (r.tops.length) r.tops.pop(); else r.nV--; } r.decke = r.eg + (r.nV - 1) * P.geschoss;   // R231 (A16): Geschoß-Höchstzahl laut Plan – zuerst oberstes DG kürzen, damit die meiste Fläche bleibt
    if (vor !== r.nV + '+' + r.tops.length) { rc('R231', 'ja', r.name + ': ' + vor + ' → ' + r.nV + ' HG + ' + r.tops.length + ' DG (' + g.quelle + ': höchstens ' + g.hg + ' HG, ' + g.dg + ' DG, Summe ' + g.summe + ')'); } });
  Rg.forEach(r => { if (r.f.nutzung && r.f.gv && r.nV === 1 && r.tops.length) { r.tops = []; gelb.push(r.name + ': ' + r.f.nutzung + ' – nur EG Geschäft gerechnet, Dachgeschoße entfallen (R232 (2), A16)'); } });   // R232 (2): Teil mit Nutzungs-BB ohne Wohnungen = nur das Geschäftsgeschoß im EG
  { const mw = Rg.find(r => r.f.nutzung && !(r.f.gv && r.nV === 1 && !r.tops.length)); if (mw) return leerErg(mw.f.nutzung);   // R232 (2): Nutzungs-BB nur auf einem Teil, der hier keine Wohnungen hat (nur EG Geschäft) → gerechnet
    if (Rg.some(r => r.f.nutzung)) rc('R232', 'ja', 'Nutzungs-BB nur auf Teil ohne Wohnungen (' + [...new Set(Rg.filter(r => r.f.nutzung).map(r => r.f.nutzung))].join('; ') + ')'); }
  const sumRect = flaecheUmfang(Rg.filter(r => !r.f.hof).map(r => ({ ...r }))).a, kF = E.trakt && sumRect ? E.trakt / sumRect : 1, htF = Rg.filter(r => r.f.hof).reduce((a, r) => a + (r.x1 - r.x0) * (r.y1 - r.y0), 0);
  w.trakt = sumRect * kF; w.hoftrakt = htF; w.hof = Math.max(BP - w.trakt - htF, 0);
  Rg.forEach(r => z(3, r.name + ': ' + (r.f.gv ? 'EG Geschäft ' + r.eg.toFixed(2) + ' + ' : 'EG + ') + (r.nV - 1) + ' Stock' + (r.tops.length ? ' + ' + r.tops.length + ' DG' : ''), 'GH ' + r.ghS.toFixed(2) + ' · Decke ' + r.decke.toFixed(2) + ' · Dach max ' + r.dMax.toFixed(2), 'R112 R182 R113 R119'));
  rc('R112', 'ja', 'Geschoß ' + P.geschoss.toFixed(2) + ' m'); rc('R150', 'ja', 'in R112: abrunden(GH ÷ ' + P.geschoss.toFixed(2) + '), DG aus Umriss'); rc('R182', 'ja', 'DG ' + P.dgGeschoss.toFixed(2) + ' · oberstes ' + P.dgTop.toFixed(2)); rc('GB-15', F.some(f => f.gv) ? 'ja' : 'nein', F.some(f => f.gv) ? 'GV: EG ' + GB['GB-15'].fussboden_m + ' m Geschäft' : 'kein Geschäftsviertel'); rc('R119', F.some(f => f.gv) ? 'ja' : 'nein', 'GV-EG');
  rc('R117', dachOk ? 'ja' : 'offen', 'DG im 45°-Umriss, Rest-Fläche > 0'); rc('R121', 'ja', 'Rücksprung je Front ab der GH dieser Front'); rc('R165', 'ja', 'Staffel hinter der Baulinie bis BK-Umriss (Hofseite ' + F[0].ghHof + ' m)'); rc('GB-12', 'ja', 'Staffelung bis Bauklassen-Umriss');
  const nL = Math.max(...Rg.map(r => r.nV + r.tops.length)), Ebn = [];
  for (let L = 0; L < nL; L++) { const m = maske(L), fu = flaecheUmfang(m), ht = flaecheUmfang(m.filter(r => r.f.hof)); Ebn.push({ L, bgf: (fu.a - ht.a) * kF + ht.a, u: (fu.u - ht.u) * Math.sqrt(kF) + ht.u, m, dg: m.every(r => r.art === 'dg'), teilDG: m.some(r => r.art === 'dg'), bgfHof: ht.a, uHof: ht.u }); }
  if (P.dgFlaechen) { while (Ebn.length && Ebn[Ebn.length - 1].dg) Ebn.pop(); Ebn.forEach(e => { const v = flaecheUmfang(e.m.filter(r => r.art === 'voll')); e.bgf = v.a * kF; e.u = v.u; e.teilDG = false; }); P.dgFlaechen.forEach(a => Ebn.push({ L: Ebn.length, bgf: a, u: 0, m: [], dg: true, fix: true })); }
  const maxV = Math.max(...Rg.map(r => r.nV)), ab3 = GB['GB-22'].ab_hauptgeschosse, abZ = GB['GB-22'].ab_geschosse_ueber_zugang, jeBk = GB['GB-22'].je_baukoerper, liftBk = rs => { const nH = Math.max(...rs.map(r => r.nV)), oben = Math.max(...rs.map(r => r.nV + r.tops.length)); return P.liftImmer != null ? P.liftImmer : nH >= ab3 || oben - 1 >= abZ; };   // § 111(1)(a) > 2 Hauptgeschoße · (b) Wohnungszugang > 2 Geschoße über dem Zugang (DG zählt)
  const RgS = Rg.filter(r => !r.f.hof), RgH = Rg.filter(r => r.f.hof), lift = RgS.length ? liftBk(jeBk ? RgS : Rg) : false; RgH.forEach(r => { r.stiege = r.nV + r.tops.length > 1; r.lift = r.stiege && liftBk(jeBk ? [r] : Rg); });   // GB-22: je Baukörper (Wert je_baukoerper)
  w.geschosse = maxV; w.dg = Ebn.filter(e => e.dg).length; w.lift = lift; w.liftHof = RgH.map(r => ({ name: r.name, geschosse: r.nV, dg: r.tops.length, stiege: r.stiege, lift: r.lift }));
  const liftTxt = (RgS.length ? 'Straßentrakt ' + Math.max(...RgS.map(r => r.nV)) + ' Hauptgeschoße' + (RgS.some(r => r.tops.length) ? ' + DG' : '') + ': ' + (lift ? 'Pflicht' : 'kein Lift') : '') + RgH.map(r => ' · ' + r.name + ' ' + r.nV + ' Hauptgeschoß(e)' + (r.tops.length ? ' + DG' : '') + ': ' + (r.lift ? 'Pflicht' : 'kein Lift') + (r.stiege ? ', eigenes Stiegenhaus' : ', kein Stiegenhaus')).join('');
  rc('GB-22', 'ja', liftTxt); rc('R149', 'ja', 'je Baukörper: ' + liftTxt);
  if (Math.max(...Rg.map(r => r.tops.length ? r.tops[r.tops.length - 1] : r.decke)) > 35) warn('Oberster Abschluss über 35 m: Hochhaus – wird geprüft', 'R170'); rc('R170', 'nein', 'oberster Abschluss ≤ 35 m');
  // K12.5 Vorbauten (GB-14, R148, R131, R168)
  const V = GB['GB-14'], hofG = (E.hof || {}).g > 0 || (E.hof || {}).gBB > 0, hinten = (E.hof || {}).hintereGrenze;
  const erkerJe = P.erker === false || E.vorbautenVerbot ? [] : str.map(f => { const aus = f.vorbau === 'verboten' ? 0 : P.erkerAusladung != null ? P.erkerAusladung : f.vorbau === 'max06' ? f.vorbauMax : f.schutzzone ? V.erker_m : V.erker_strasse_754_m, len = Math.min(f.front * V.erker_anteil, f.erkerLaengeMax != null ? f.erkerLaengeMax : Infinity); return { f, m2: len * aus, len, aus, txt: f.name + ': ' + len.toFixed(2) + ' m × ' + aus.toFixed(2) + ' m' + (f.vorbau === 'verboten' ? ' (im Plan untersagt)' : '') }; });
  const balkVerbot = (E.hof || {}).balkonVerbot || (hinten != null && hinten <= V.abstand_nachbar_m), bAnt = P.balkonAnteil || (hofG ? V.balkon_anteil_G : V.balkon_anteil);
  /* R214 (Eduard 13.12.2026, Ergänzung 21:14): Ecke mit 2 Flügeln – Hoffassade = das Kleinere aus (Front − Trakttiefe des anderen Flügels) und `hofseite` aus dem Plan (fehlt sie: Front − Trakttiefe) – kein Balkon länger als die echte Hofkante.
     R213 (Eduard 13.12.2026): an der Innenecke zusätzlich die Balkontiefe (GB-14 balkon_m) frei halten, sonst stoßen die Balkone der beiden Flügel zusammen; Nachbarabstand (GB-14) nur am äußeren Ende. */
  const balkJe = balkVerbot ? [] : str.map(f => { const fas = eck2 ? Math.max(0, Math.min(f.front - str.find(x => x !== f).tiefe, f.hofseite != null ? f.hofseite : Infinity)) : f.hofseite != null ? f.hofseite : f.front, len = Math.max(0, Math.min(fas * bAnt, eck2 ? fas - V.abstand_nachbar_m - V.balkon_m : fas - V.abstand_nachbar_m * 2)); return { f, m2: len * V.balkon_m, len, tiefe: V.balkon_m, abstand: V.abstand_nachbar_m, fas, txt: f.name + ': Hoffassade ' + fas.toFixed(2) + ' m' + (eck2 ? (f.hofseite != null && f.hofseite < f.front - str.find(x => x !== f).tiefe ? ' (Hofkante laut Plan)' : ' (Front − Trakttiefe)') : '') + ' → ' + len.toFixed(2) + ' m × ' + V.balkon_m + ' m' }; });
  // additiv (R196/§83/§84): Vorbauten je Front als Daten für die 3D-Darstellung – exakt die berechneten Werte, keine Zahl verändert
  w.vorbau = { erker: (P.erker === false ? [] : erkerJe).filter(e => e.m2 > 0).map(e => ({ front: e.f.name, len: +e.len.toFixed(2), aus: +e.aus.toFixed(2), m2: +e.m2.toFixed(2), fassade: +e.f.front.toFixed(2), anteil: V.erker_anteil, schutzzone: !!e.f.schutzzone })), balkon: (balkVerbot ? [] : balkJe).filter(e => e.m2 > 0).map(e => ({ front: e.f.name, len: +e.len.toFixed(2), tiefe: +e.tiefe.toFixed(2), m2: +e.m2.toFixed(2), fassade: +e.fas.toFixed(2), anteil: +bAnt.toFixed(3), ueberG: hofG, abstand: e.abstand })), austritt: P.austritt === false ? 0 : P.austritt, balkonVerbot: balkVerbot, erkerVerbot: str.filter(f => f.vorbau === 'verboten').map(f => f.name) };
  rc('GB-14', 'ja', 'Erker ⅓ Front × ' + V.erker_strasse_754_m + ' m (Schutzzone ' + V.erker_m + '); Balkon ' + (hofG ? '⅔ über G' : '½') + ' × ' + V.balkon_m + ' m, ' + V.abstand_nachbar_m + ' m zur Nachbargrenze'); rc('R148', P.erker === false ? 'nein' : 'ja', P.erker === false ? 'Kurs-Modus ohne Erker' : erkerJe.map(e => e.txt).join(' · '));
  rc('R131', 'ja', 'Balkon-Wertung ' + pz(P.balkonWert) + ' %'); rc('R168', P.austritt === false ? 'nein' : 'ja', P.austritt === false ? 'Kurs-Modus: Balkon in jedem Geschoß' : 'Balkon nur mit Austritt ≥ ' + P.austritt + ' m'); rc('GB-31', 'ja', 'Balkone hofseitig über EG: Durchgang ≥ ' + GB['GB-31'].durchgangshoehe_m + ' m → keine bebaute Fläche'); rc('GB-32', str.some(f => f.erkerLaengeMax != null) ? 'ja' : 'offen', str.some(f => f.erkerLaengeMax != null) ? 'Erker wegen Straßenbaum gekürzt' : 'Baumabstand ' + GB['GB-32'].stamm_m + ' m nicht geprüft (keine Baumdaten)');
  rc('R213', eck2 && !balkVerbot ? 'ja' : 'nein', eck2 ? (balkVerbot ? 'Balkone untersagt' : 'Innenecke: ' + V.balkon_m + ' m Balkontiefe frei · ' + balkJe.map(e => e.txt).join(' · ')) : 'keine Ecke mit 2 Flügeln'); rc('R214', eck2 ? 'ja' : 'nein', eck2 ? 'Hoffassade = min(Front − Trakttiefe, Hofkante laut Plan)' : 'keine Ecke mit 2 Flügeln');
  rc('R187', 'nein', 'keine Loggia gerechnet'); if (balkVerbot && hinten != null) z(4, 'Hintere Grenze ≤ ' + V.abstand_nachbar_m + ' m: keine Vorbauten hofseitig', '0', 'GB-14 R148', 'gelb');
  const erkerL = L => L >= 1 ? erkerJe.reduce((a, e) => a + (Rg.some(r => r.f.name === e.f.name && L < r.nV && !r.name.startsWith('Eck')) ? e.m2 : 0), 0) : 0;
  const balkL = (L, e) => { if (L < 1 || e.fix && P.austritt !== false) return 0; if (e.fix || P.austritt === false) return balkJe.reduce((a, b) => a + b.m2, 0); return balkJe.reduce((a, b) => { const r = Rg.find(r => r.f.name === b.f.name && L < r.nV + r.tops.length && !r.name.startsWith('Eck')); if (!r) return a; const fok = L < r.nV ? 0 : r.decke + (L - r.nV) * P.dgGeschoss; return a + (L < r.nV || r.ghH - fok >= P.austritt ? b.m2 : 0); }, 0); };
  // K12.4 Nutzfläche (R151 errechnet; Kurs-Modus: Faktoren) + K12.6 EG + K12.8
  const weg = Math.max(E.weg || P.weg, GB['GB-23'].min_m2); rc('GB-23', 'ja', 'Ø Wohnung ' + weg + ' m² ≥ ' + GB['GB-23'].min_m2); rc('R139', 'ja', 'Ø ' + weg + ' m², WE = rund(m² inkl. Balkone ÷ Ø)');
  const bgf0 = r0 => (r0.x1 - r0.x0) * (r0.y1 - r0.y0), gvAnteil = P.egNutzung === 'buero' || P.egNutzung === 'geschaeft' ? 1 : Rg.filter(r0 => r0.f.gv).reduce((a, r0) => a + bgf0(r0), 0) / Rg.reduce((a, r0) => a + bgf0(r0), 0), egGeschaeft = gvAnteil > 0.999, egOhne = !egGeschaeft && F.some(f => f.egOhneWohnung && !f.gv), ohneAnteil = egOhne ? Rg.filter(r0 => r0.f.egOhneWohnung && !r0.f.gv).reduce((a, r0) => a + bgf0(r0), 0) / Rg.reduce((a, r0) => a + bgf0(r0), 0) : 0;   // R124: nur der Flügel an der Front mit der Bestimmung
  const rampeL = P.anlaufM + (P.kgTiefe - P.anlaufM * P.anlaufNeigung) / GB['GB-24'].ueberdeckt, rampe = P.zufahrt ? P.zufahrt === 'rampe' : (E.rampeMax != null ? E.rampeMax >= rampeL : false);
  const hofSt = e => RgH.filter(r => r.stiege && (e.m || []).some(m => m.name === r.name));   // Hoftrakt: eigenes Stiegenhaus (R149 E17)
  let nSt = P.nStiegen || 1, G = [], gang = 0; const LfSt = str.reduce((a, f) => a + f.front, 0) - (eck2 ? Math.min(...str.map(f => f.tiefe)) : 0), FW = GB['GB-44'].fluchtweg_max_m;   // R199: Traktlänge an der Straße (Ecke einmal)
  /* R217 (Eduard 13.12.2026 21:20): Stiegenhäuser werden nach jedem Durchlauf neu bestimmt und fallen weg, wenn die Wohnungen je Geschoß sie nicht mehr brauchen.
     Steht die Zahl (ohne Gang), wird mit einem Stiegenhaus weniger nachgerechnet (Probe): braucht das Geschoß dann nicht mehr als diese Zahl, gilt die kleinere, und es wird weiter geprüft;
     sonst bleibt die bisherige Zahl samt ihrem Ergebnis unverändert (sonst würde die Rechnung zwischen zwei Zahlen pendeln). Ergebnis = kleinste in sich stimmige Zahl. Proben zählen nicht zu den 6 Durchläufen. */
  let probe = null, probeN = 0;
  for (let it = 0; it < 6 + probeN; it++) {
    G = Ebn.map(e => { const L = e.L, name = L === 0 ? 'EG' : e.dg ? (Ebn.filter(x => x.dg && x.L <= L).length) + '.DG' : L + '.Stock' + (e.teilDG ? ' (teils DG)' : '');
      let net, abz = null; const prev = G[L] ? G[L].we : Math.max(1, Math.round(e.bgf * 0.75 / weg));
      if (P.fak) { const fk = L === 0 ? P.fak.eg : e.dg ? (Ebn.filter(x => x.dg && x.L <= L).length === 1 || P.fak.dg2 == null ? P.fak.dg1 : P.fak.dg2) : P.fak.rg; net = rd(((P.dgBrutto || {})[name] || (e.dg && P.dgVoll ? w.trakt : e.bgf)) * fk); if (P.netto && P.netto[name] != null) net = P.netto[name]; }
      else { abz = { aw: e.u * P.aw, tw: e.bgf * P.qT * P.tw, iw: e.bgf * P.qI * P.iw, stiege: (e.bgf - (e.bgfHof || 0) > 0.005 ? nSt * P.stiege : 0) + hofSt(e).length * P.stiege, gang: e.bgf - (e.bgfHof || 0) > 0.005 ? gang : 0, lift: (lift && e.bgf - (e.bgfHof || 0) > 0.005 ? nSt * (P.liftSchacht + P.liftVor) : 0) + hofSt(e).filter(r => r.lift).length * (P.liftSchacht + P.liftVor), schacht: P.schachtFix != null ? P.schachtFix : P.schachtJeWE * prev }; net = Math.max(e.bgf - abz.aw - abz.tw - abz.iw - abz.stiege - abz.gang - abz.lift - abz.schacht, 0); }
      const erk = erkerL(L), balk = balkL(L, e), log = L >= 1 && P.loggiaAbzug ? P.loggiaAbzug : 0;
      return { L, name, bgf: e.bgf, u: e.u, net, abz, fak: e.bgf ? net / e.bgf : 0, erk, balk, balkW: balk * P.balkonWert, log, dg: e.dg, bgfHof: e.bgfHof || 0 }; });
    // EG: Allgemeinflächen (R132), Zufahrt (R153/R185)
    const eg = G[0]; eg.allg = P.egAbzuege ? P.egAbzuege.slice() : [['Müllraum', P.egMuell, 'R132'], ['Kinderwagen / Fahrrad', P.egKiwa, 'R132'], rampe ? ['Rampe ' + P.rampeB + ' m × ' + rampeL.toFixed(2) + ' m (volle Länge, Kopfhöhe offen)', P.rampeB * rampeL, 'R153 R185'] : ['Kfz-Lift inkl. Warten', P.kfzLiftEG, 'R153']]; if (E.oedgEG > 0) eg.allg.push(['Öffentlicher Durchgang (öDg, Plan)', E.oedgEG, 'R229']);   // R229 (1): im EG keine Nutzfläche
    eg.rest = Math.max(eg.net - eg.allg.reduce((a, x) => a + x[1], 0), 0); eg.nutzung = egGeschaeft ? (P.egNutzung === 'buero' ? 'Büro' : 'Geschäft') : egOhne ? 'straßenseitig ohne Wohnung' + (ohneAnteil + gvAnteil < 0.999 ? ' (' + Math.round(ohneAnteil * 100) + ' % des EG)' : '') : gvAnteil > 0 ? 'Wohnen + Geschäft (GV-Teil ' + Math.round(gvAnteil * 100) + ' %)' : 'Wohnen'; eg.wohn = eg.rest * Math.max(1 - gvAnteil - ohneAnteil, 0); eg.gesch = eg.rest * gvAnteil;
    G.forEach(g => { g.wohn = g.L === 0 ? eg.wohn : g.net - g.log + g.erk; g.m2 = g.wohn + g.balkW; g.we = g.L === 0 ? (eg.wohn >= GB['GB-23'].min_m2 ? Math.max(1, Math.round(eg.wohn / weg)) : 0) : g.m2 < GB['GB-23'].min_m2 ? 0 : Math.max(1, Math.round(g.m2 / weg)); });
    if (P.fak || P.nStiegen) break; const weRG = Math.max(...G.filter(g => g.L >= 1 && !g.dg).map(g => g.we * (g.bgf ? (g.bgf - g.bgfHof) / g.bgf : 1)), G[0].we * (G[0].bgf ? (G[0].bgf - G[0].bgfHof) / G[0].bgf : 1), 1), n2 = Math.max(1, Math.ceil(weRG / P.weJeStiege));
    // R199 / R151 E2 (GB-44): Gang statt weiterem Stiegenhaus nur, wenn er mehr Netto ergibt UND der Weg von der entferntesten Wohnungstür zum Stiegenhaus höchstens 40 m ist.
    // ANNAHME (M22): Stiegenhäuser gleichmäßig verteilt, Gang über die ganze Traktlänge → Weg = Traktlänge ÷ (2 × Stiegenhäuser), Gangfläche = Gangbreite × Traktlänge
    const cSt = P.stiege + (lift ? P.liftSchacht + P.liftVor : 0), kG = LfSt / 2 <= GB['GB-44'].stichgang_max_m ? 1 : Math.max(2, Math.ceil(LfSt / (2 * FW) - 1e-9)),   /* FIX10: nur ein Stiegenhaus = Stichgang, höchstens 15 m ab Wohnungstür (GB-44) */
      mitGang = kG < n2 && kG * cSt + P.gangB * LfSt < n2 * cSt, zN = mitGang ? kG : n2, zG = mitGang ? P.gangB * LfSt : 0;
    w.gangPruef = { n2, kG, weg: LfSt / (2 * kG), lf: LfSt, mitGang };
    if (probe != null) { if (n2 > nSt) { w.gangPruef = { ...probe.gp, pendel: { n: nSt, n2, we: Math.ceil(weRG - 1e-9) } }; nSt = probe.nSt; G = probe.G; break; } probe = null; }   // R217: mit einem Stiegenhaus weniger braucht das Geschoß wieder mehr → bisherige Zahl und ihr Ergebnis bleiben
    if ((zN === nSt && zG === gang) || (!mitGang && !gang && n2 <= nSt)) { if (!mitGang && !gang && nSt > 1 && probeN < 40) { probe = { nSt, G, gp: w.gangPruef }; nSt--; probeN++; continue; } break; }   // R217: Probe mit einem Stiegenhaus weniger
    nSt = zN; gang = zG;
  }
  const eg = G[0], ob = G.filter(g => g.L >= 1), WE = G.reduce((a, g) => a + g.we, 0), wnfOb = ob.reduce((a, g) => a + g.wohn, 0), balkSum = ob.reduce((a, g) => a + g.balk, 0), balkW = balkSum * P.balkonWert, erkSum = ob.reduce((a, g) => a + g.erk, 0);
  const wnf = wnfOb + eg.wohn, gesch = eg.gesch, vk = wnf + balkW, BGF = G.reduce((a, g) => a + g.bgf, 0);
  Object.assign(w, { nSt, wnfOb, wnfObBalk: wnfOb + balkW, egNet: eg.net, egRest: eg.rest, wnf, gesch, nfGesamt: wnf + balkW + gesch, vk, we: WE, bgf: BGF, erker: erkSum, balkon: balkSum, rampe });
  if (!P.fak) { { const gp = w.gangPruef; w.gang = gang; if (gp && gp.n2 <= 1 && nSt > 1) z(4, 'Erschließung: ' + nSt + ' Stiegenhäuser' + (gp.pendel ? ' – mit ' + gp.pendel.n + ' wären es ' + gp.pendel.we + ' Wohnungen je Geschoß, dann wieder ' + gp.pendel.n2 + ' nötig' : ''), '', 'R217 R151', '');   /* R217 (Eduard 13.12.2026): Zeile immer, wenn mit mehr als einem Stiegenhaus gerechnet wird */
    if (gp && gp.n2 > 1) { z(4, gang ? 'Erschließung: ' + nSt + ' Stiegenhaus(-häuser) + Gang ' + P.gangB.toFixed(2) + ' m × ' + gp.lf.toFixed(2) + ' m statt ' + gp.n2 + ' Stiegenhäusern – Weg zur entferntesten Wohnungstür ' + gp.weg.toFixed(2) + ' m ≤ ' + (nSt === 1 ? GB['GB-44'].stichgang_max_m + ' m (Stichgang)' : FW + ' m') + ' (Gangbreite: Wert offen)' : 'Erschließung: ' + nSt + ' Stiegenhäuser, Gang-Variante ' + (gp.kG >= gp.n2 ? 'über ' + GB['GB-44'].stichgang_max_m + ' m Stichgang bzw. ' + FW + ' m Fluchtweg' : 'ergibt nicht mehr Netto (Gang ' + (P.gangB * gp.lf).toFixed(2) + ' m² je Geschoß)'), gang ? gang.toFixed(2) + ' m² je Geschoß' : '', 'R199 GB-44 R151', gang ? 'gelb' : ''); if (gang) gelb.push('Gang statt Stiegenhaus: Gangbreite ' + P.gangB.toFixed(2) + ' m = Wert offen, Lage der Stiegenhäuser angenommen (R199)'); } rc('R199', gp && gp.n2 > 1 ? 'ja' : 'nein', gp && gp.n2 > 1 ? (gang ? 'Gang, Weg ' + gp.weg.toFixed(2) + ' m ≤ ' + FW + ' m' : 'Gang geprüft, ' + nSt + ' Stiegenhäuser bleiben') : 'ein Stiegenhaus reicht'); rc('GB-44', gp && gp.n2 > 1 ? 'ja' : 'nein', 'Fluchtweg höchstens ' + FW + ' m'); }
    rc('R151', 'ja', 'Netto = BGF − Wände − ' + nSt + ' Stiegenhaus(-häuser) − Lift − Schächte; RG-Faktor ' + pz((ob.find(g => !g.dg) || eg).fak) + ' %'); rc('R130', 'ja', 'errechneter Faktor gilt immer; Band ' + pz(P.fakMin) + '–' + pz(P.fakMax) + ' % nur Hinweis'); gelb.push('Wand-lfm 0,1775 / 0,1861 je m² BGF = Annahme (R151)');
    const e1 = Ebn[Math.min(1, Ebn.length - 1)], g1 = G[e1.L], bk = [], sch = g1.abz ? g1.abz.schacht : 0;   // R130: Faktor je Baukörper (Straßentrakt, jeder Hoftrakt) – nur Hinweis
    if (g1.abz && e1.bgf > 0) { const bS = e1.bgf - (e1.bgfHof || 0), uS = e1.u - (e1.uHof || 0), ab = (b, u, st, li) => b * P.qT * P.tw + b * P.qI * P.iw + u * P.aw + st * P.stiege + li * (P.liftSchacht + P.liftVor) + sch * b / e1.bgf;
      if (bS > 0.005) bk.push({ name: 'Straßentrakt', bgf: bS, fak: 1 - ab(bS, uS, nSt, lift ? nSt : 0) / bS }); e1.m.filter(r => r.f.hof && r.art === 'voll').forEach(r => { const b = (r.x1 - r.x0) * (r.y1 - r.y0), u = 2 * (r.x1 - r.x0 + r.y1 - r.y0); bk.push({ name: r.name, bgf: b, fak: Math.max(1 - ab(b, u, r.stiege ? 1 : 0, r.lift ? 1 : 0) / b, 0) }); }); }
    w.fakBk = bk; bk.filter(b => b.fak < P.fakMin || b.fak > P.fakMax).forEach(b => warn('Hinweis: Regelgeschoß-Faktor ' + b.name + ' ' + pz(b.fak) + ' % außerhalb ' + pz(P.fakMin) + '–' + pz(P.fakMax) + ' % – der errechnete Wert gilt (R130)', 'R130 R151')); }
  else { rc('R151', 'nein', 'Kurs-Modus: Kurs-Faktoren'); rc('R130', 'ja', 'Kurs-Faktoren'); }
  G.slice().reverse().forEach(g => { if (g.L === 0) return; z(4, g.name + ': BGF ' + g.bgf.toFixed(2) + ' → netto ' + g.net.toFixed(2) + ' (' + pz(g.fak) + ' %)' + (g.erk ? ' + Erker ' + g.erk.toFixed(2) : '') + (g.balk ? ' · Balkon ' + g.balk.toFixed(2) + ' × ' + pz(P.balkonWert) + ' %' : ''), g.m2.toFixed(2) + ' m² · ' + g.we + ' WE', P.fak ? 'R130' : 'R151 R148 R131 R168', ''); });
  z(4, 'Erdgeschoß: BGF ' + eg.bgf.toFixed(2) + ' → netto ' + eg.net.toFixed(2), '', P.fak ? 'R130' : 'R151'); eg.allg.forEach(a => z(4, '· − ' + a[0], a[1].toFixed(2), a[2] || 'R132', /offen/.test(a[0]) ? 'gelb' : ''));
  z(4, 'Erdgeschoß Rest (' + eg.nutzung + ')', eg.rest.toFixed(2), 'R132 R124 GB-15', egOhne ? 'gelb' : ''); if (egOhne) warn('EG straßenseitig ohne Wohnung (R124): Aufteilung Straße/Hof offen → ' + (ohneAnteil + gvAnteil < 0.999 ? 'EG an dieser Front' : 'EG') + ' nicht als Wohnfläche gerechnet', 'R124');
  rc('R132', eg.wohn > 0 ? 'ja' : 'nein', 'EG ' + eg.nutzung + ' ' + eg.rest.toFixed(2) + ' m²'); rc('R124', egOhne ? 'offen' : 'nein', egOhne ? 'Aufteilung offen' : 'kein Fenster-Verbot im EG'); rc('R153', 'ja', rampe ? 'Rampe ' + rampeL.toFixed(2) + ' m passt' : 'keine Rampe möglich/gewählt → Kfz-Lift'); rc('GB-24', 'ja', 'Rampe ≤ ' + pz(GB['GB-24'].ueberdeckt) + ' % überdeckt → ' + rampeL.toFixed(2) + ' m'); rc('R185', rampe ? 'offen' : 'nein', rampe ? 'Kopfhöhe offen → voller Abzug im EG (gelb)' : 'keine Rampe');
  if (rampe) gelb.push('Rampe: Anlauf 5 m ≤ 5 % und Kopfhöhe nicht belegt (R153/R185)');
  z(4, 'Wohnnutzfläche (ohne Balkone, mit Erker)', wnf.toFixed(2), 'R145 GB-16'); z(4, 'Balkone ' + balkSum.toFixed(2) + ' m² × ' + pz(P.balkonWert) + ' %', balkW.toFixed(2), 'R131'); if (gesch) z(4, 'Geschäft / Büro EG', gesch.toFixed(2), 'GB-15'); z(4, 'Wohnungen', WE, 'R139 GB-23');
  rc('GB-16', 'ja', 'Balkone/Loggien/Terrassen nicht in der Wohnnutzfläche'); rc('R169', 'nein', 'Standard Schrägdach 45° (R117): keine Dachterrasse gerechnet'); rc('R188', 'nein', 'Dach-Schalter nicht gewählt (Standard)');
  // Fahrrad · Spielplatz (R160, R147)
  const fr = GB['GB-20'].je_wohnung * WE, lr = Math.floor(fr / GB['GB-20'].lastenrad_jeder), fa = (fr - lr) * P.rad + lr * P.lastenrad, SPL = GB['GB-21'];
  const spiel = WE >= SPL.ab_we_jugend ? SPL.klein_m2 + SPL.jugend_m2 : WE >= SPL.ab_we_klein ? SPL.klein_m2 : 0; Object.assign(w, { fahrrad: fr, lastenrad: lr, fahrradM2: fa, spielplatz: spiel });
  rc('GB-20', 'ja', fr + ' Fahrradplätze, ' + lr + ' Lastenrad'); rc('R160', 'ja', fa.toFixed(2) + ' m² im KG'); rc('GB-21', 'ja', WE + ' WE → Spielplatz ' + spiel + ' m²'); rc('R147', spiel > w.hof ? 'offen' : 'ja', spiel ? spiel + ' m² aus dem Hof (' + w.hof.toFixed(0) + ' m²)' : 'unter ' + SPL.ab_we_klein + ' Wohnungen: kein Spielplatz');
  z(4, 'Fahrradplätze (' + GB['GB-20'].je_wohnung + ' je Wohnung, ' + lr + ' Lastenrad)', fr + ' · ' + fa.toFixed(2) + ' m²', 'GB-20 R160'); z(4, 'Spielplatz' + (Math.abs(WE - SPL.ab_we_klein) <= 2 || Math.abs(WE - SPL.ab_we_jugend) <= 2 ? ' (nahe an der Schwelle ' + SPL.ab_we_klein + ' / ' + SPL.ab_we_jugend + ')' : ''), spiel ? spiel + ' m²' : 'nicht erforderlich', 'GB-21 R147', spiel > w.hof ? 'gelb' : ''); if (spiel > w.hof) warn('Spielplatz ' + spiel + ' m² passt nicht in den Hof → Spielraum im Gebäude prüfen', 'R147');
  z(4, 'Personenaufzug je Baukörper', liftTxt, 'GB-22 R149');
  // K12.7 Garage · Stellplätze (R159, R133, GB-13, GB-29, GB-30, GB-40, R145, R134, R146)
  const A10 = GB['GB-13'], HF = E.hof || {}; let a10 = BP > A10.schwelle_m2 ? (BP - A10.schwelle_m2) * (P.a10Anteil || A10.anteil) : 0; if (a10 < (P.a10Min || A10.min_m2)) a10 = 0;
  const verboten = (HF.gBB || 0) + (HF.bbFreiPct ? HF.bbFreiPct * BP : 0), a10Rest = Math.max(0, a10 - verboten), erdkern = HF.erdkernPct ? HF.erdkernPct * Math.max((HF.g || 0) - a10Rest, 0) : 0;
  let gBr = P.garage && P.garage.brutto != null ? P.garage.brutto : Math.max(BP - verboten - a10Rest - erdkern, 0); const g10b = offen && !F.some(f => f.gv);
  if (g10b && !(P.garage && P.garage.brutto != null)) gBr = Math.min(gBr, BP * (1 - GB['GB-30'].anteil));
  const umf = E.umfang || 4 * Math.sqrt(gBr); if (!E.umfang) warn('Umfang des Bauplatzes fehlt → Außenwand der Garage geschätzt (Quadrat)', 'R133');
  const nHofSt = RgH.filter(r => r.stiege).length, nLift = (lift ? nSt : 0) + RgH.filter(r => r.lift).length; w.stiegen = nSt + nHofSt; w.lifte = nLift;
  const gAbz = P.garage && P.garage.abzuege ? P.garage.abzuege.slice() : [['Stützen', P.garStuetzen, 'R133'], rampe ? ['Rampe ' + P.rampeB + ' m × ' + rampeL.toFixed(2) + ' m', P.rampeB * rampeL, 'R153'] : ['Kfz-Lift', P.kfzLiftKG, 'R153'], [(nSt + nHofSt) + ' Stiegenhaus(-häuser) × ' + P.garStiege, (nSt + nHofSt) * P.garStiege, 'R133'], ...(nLift ? [[nLift + ' Personenliftschacht(-schächte) × ' + P.garLift.toFixed(2), nLift * P.garLift, 'R133 R149']] : []), ['Haustechnik', P.garTechnik, 'R133'], ['Fahrräder ' + (fr - lr) + ' × ' + P.rad.toFixed(2) + ' + ' + lr + ' × ' + P.lastenrad.toFixed(2), fa, 'R160'], ['Kinderwagen KG (Fläche ohne Beleg)', 0, 'R133'], ['Einlagerungsräume (entfallen)', GB['GB-40'].einlagerung_m2, 'GB-40']];
  const wand = P.garage && P.garage.wand != null ? P.garage.wand : umf * P.garWand, gn0 = Math.max(gBr - wand - gAbz.reduce((a, x) => a + x[1], 0), 0), sp0 = Math.floor(gn0 / P.stpl + 1e-9);
  // R200 (GB-45, WGarG § 8 Abs. 1): mehr als 30 Stellplätze → je angefangene 50 ein Behindertenstellplatz 3,50 × 5,00 m; Abzug in R133 (ganze Fläche, Standardmaß nicht im Gesetzbuch → gelb)
  const B45 = GB['GB-45'], behOn = !kurs && !(P.garage && P.garage.abzuege) && sp0 >= B45.ab_stellplaetzen, nBeh = behOn ? Math.ceil(sp0 / B45.je_angefangene) : 0, behM2 = nBeh * B45.mehrflaeche_m2;   // FIX10: nur die Mehrfläche (3,50 × 5,00 statt Standard 2,50 × 5,00 m), der Platz ersetzt einen Standardplatz
  if (nBeh) gAbz.push(['Behindertenstellplätze ' + nBeh + ' × Mehrfläche ' + B45.mehrflaeche_m2.toFixed(2) + ' m² (' + B45.breite_m.toFixed(2) + ' × ' + B45.laenge_m.toFixed(2) + ' statt ' + B45.standard_breite_m.toFixed(2) + ' × ' + B45.standard_laenge_m.toFixed(2) + ' m; Maße OIB-RL 4 2023 prüfen)', behM2, 'R200 GB-45']);
  const gn = Math.max(gn0 - behM2, 0), sp = nBeh ? Math.max(Math.floor(gn / P.stpl + 1e-9), B45.ab_stellplaetzen - 1) : sp0; w.behindert = nBeh;
  rc('R200', nBeh ? 'ja' : 'nein', nBeh ? nBeh + ' Behindertenstellplatz(-plätze) bei ' + sp0 + ' Stellplätzen, Abzug ' + behM2.toFixed(2) + ' m²' : 'Garage mit höchstens ' + (B45.ab_stellplaetzen - 1) + ' Stellplätzen'); rc('GB-45', nBeh ? 'ja' : 'nein', 'ab ' + B45.ab_stellplaetzen + ' Stellplätzen je angefangene ' + B45.je_angefangene + ' einer'); if (nBeh) gelb.push('Behindertenstellplätze: Maße OIB-RL 4 2023 prüfen (R200)');
  const zPz = q => GB['GB-18']['zone_' + q], zonenL = [...new Set((E.zonen && E.zonen.length ? E.zonen : E.zone ? [E.zone] : []).filter(q => zPz(q) != null))].sort(), zonePct = P.zone != null ? P.zone : zonenL.length ? zonenL.reduce((a, q) => a + zPz(q), 0) / zonenL.length : 1, zOhne = !kurs && zonenL.length && E.zoneOhne >= ZONE_OHNE_ZEIGEN ? E.zoneOhne : 0,   // R134 FIX12 (M35): Fläche ohne Zonen-Layer ist eine Datenlücke, keine Zone – zählt nicht in den Mittelwert, nur gelber Hinweis
       // R134 (GB-46, § 50a Abs. 4): gemischt = Mittelwert der Prozentsätze der berührten Zonen
     pfW = Math.floor((kurs && P.pflichtBasis != null ? P.pflichtBasis : wnf) / GB['GB-17'].m2_je_platz_wohnen + 1e-9), pfG = Math.floor(gesch * (P.aufenthaltAnteil != null ? P.aufenthaltAnteil : 1) / GB['GB-17'].m2_je_platz_geschaeft + 1e-9) * (P.pflichtGeschaeft === false ? 0 : 1);
  const pf = Math.floor((pfW + pfG) * zonePct + 1e-9), abl = Math.max(pf - sp, 0), frei = Math.max(sp - pf, 0), ablEur = P.abloese != null ? P.abloese : GB['GB-19'].eur_je_platz;
  Object.assign(w, { a10, verboten, a10Rest, erdkern, garBrutto: gBr, garWand: wand, garNetto: gn, stpl: sp, stplRech: gn / P.stpl, pflicht100: pfW + pfG, pflicht: pf, abloese: abl, frei, zonePct });
  z(4, '§ 76(10a) frei und unversiegelt: (' + BP.toFixed(2) + ' − ' + A10.schwelle_m2 + ') × ' + pz(P.a10Anteil || A10.anteil) + ' %', a10 ? a10.toFixed(2) + ' m²' : 'entfällt', 'GB-13 R144'); rc('GB-13', 'ja', a10 ? a10.toFixed(2) + ' m²' + (a10Rest < a10 ? ', davon ' + (a10 - a10Rest).toFixed(2) + ' auf BB-Fläche angerechnet' : '') : 'entfällt (Bauplatz ≤ ' + A10.schwelle_m2 + ' m² oder < ' + A10.min_m2 + ' m²)'); rc('R144', 'ja', 'wie GB-13');
  z(4, 'Garage brutto: Bauplatz' + (verboten ? ' − BB-Fläche ohne unterirdische Gebäude ' + verboten.toFixed(2) : '') + (a10Rest ? ' − § 76(10a) ' + a10Rest.toFixed(2) : '') + (erdkern ? ' − Erdkern ' + erdkern.toFixed(2) : ''), gBr.toFixed(2), 'R159 GB-13 GB-29'); z(4, '· − Außenwände ' + umf.toFixed(2) + ' lfm × ' + P.garWand, wand.toFixed(2), 'R133'); gAbz.forEach(a => z(4, '· − ' + a[0], a[1].toFixed(2), a[2] || 'R133', /ohne Beleg/.test(a[0]) ? 'gelb' : ''));
  z(4, 'Garage netto ÷ ' + P.stpl + ' m²', gn.toFixed(2) + ' → ' + sp + ' Stellplätze', 'R159 R133'); z(4, 'Pflicht: ' + (pfW + pfG) + ' (Wohnen ' + pfW + (pfG ? ', Geschäft ' + pfG : '') + ') × ' + (zonenL.length > 1 ? 'Zonen ' + zonenL.join(' + ') + ' Mittelwert ' : 'Zone ') + pz(zonePct) + ' %', pf, 'GB-17 GB-18 ' + (zonenL.length > 1 ? 'GB-46 ' : '') + 'R145 R134', !kurs && !zonenL.length ? 'gelb' : ''); if (zOhne) z(4, pz(zOhne) + ' % der Fläche ohne Zonen-Layer – nicht gerechnet (Datenlücke im Stadt-Layer, keine eigene Zone)', '', 'R134', 'gelb'); w.zoneOhne = zOhne; rc('GB-46', zonenL.length > 1 ? 'ja' : 'nein', zonenL.length > 1 ? 'Zonen ' + zonenL.join(' + ') + ' → Mittelwert ' + pz(zonePct) + ' %' : 'eine Zone'); if (!kurs && !zonenL.length) warn('Stellplatz-Zone nicht abrufbar → 100 %', 'R134');
  z(4, abl ? 'Ausgleichsabgabe: ' + abl + ' fehlende × ' + ablEur : frei ? 'Pflicht erfüllt, ' + frei + ' freiwillige Plätze' : 'Pflicht erfüllt', abl ? abl * ablEur : 0, 'GB-19 R146');
  rc('R159', 'ja', 'Garage ' + gBr.toFixed(2) + ' m² brutto'); rc('R133', 'ja', 'netto ' + gn.toFixed(2) + ' → ' + sp); rc('GB-29', HF.g > 0 ? 'ja' : 'nein', HF.g > 0 ? 'Garage unter G mit ≥ ' + GB['GB-29'].erdueberdeckung_m + ' m Erdüberdeckung (Mehrkosten offen)' : 'kein G über der Garage'); rc('GB-30', g10b ? 'ja' : 'nein', g10b ? pz(GB['GB-30'].anteil) + ' % unterirdisch frei' : 'geschlossene Bauweise'); rc('R109', g10b ? 'ja' : 'nein', '§ 76(10b)'); rc('GB-40', 'ja', 'Einlagerung ' + GB['GB-40'].einlagerung_m2 + ' m²');
  rc('GB-17', 'ja', 'floor(' + wnf.toFixed(2) + ' ÷ ' + GB['GB-17'].m2_je_platz_wohnen + ') = ' + pfW + (pfG ? ' + Geschäft ' + pfG : '')); rc('R145', 'ja', 'Basis ohne Balkone, mit Erker, abgerundet'); rc('GB-18', zonenL.length ? 'ja' : 'offen', zonenL.length ? 'Zone ' + zonenL.join(' + ') + ' = ' + pz(zonePct) + ' %' : 'Zone fehlt → 100 %'); rc('R134', zonenL.length ? 'ja' : 'offen', 'Pflicht ' + pf); rc('GB-19', 'ja', abl + ' × ' + ablEur + ' €'); rc('R146', 'ja', 'Ausgleichsabgabe ' + (abl * ablEur));
  const red = Math.floor(pf * GB['GB-33'].max_reduktion); z(4, '§ 50b WGarG (nur Hinweis): Pflicht um bis zu ' + red + ' Platz/Plätze reduzierbar', '', 'GB-33 R186'); rc('GB-33', 'ja', 'Hinweis −' + red); rc('R186', 'ja', 'nicht eingerechnet');
  const ug2 = sp ? P.garageEur * gBr / sp : Infinity; z(4, 'Weiteres Untergeschoß: Baukosten je Platz ' + Math.round(ug2) + ' € ↔ Erlös ' + P.stplVerkauf + ' € / Ablöse ' + ablEur + ' €', ug2 > Math.max(P.stplVerkauf, ablEur) ? 'nicht wirtschaftlich → 1 UG' : 'prüfen', 'R183', ug2 > Math.max(P.stplVerkauf, ablEur) ? '' : 'gelb'); rc('R183', 'ja', '1 UG');
  rc('GB-34', sp >= GB['GB-34'].ab_plaetzen ? 'ja' : 'nein', sp >= GB['GB-34'].ab_plaetzen ? 'Vorverkabelung ' + Math.ceil(sp * GB['GB-34'].vorverkabelung) + ' Plätze, mind. ' + GB['GB-34'].ladepunkte_min + ' Ladepunkt' : 'unter ' + GB['GB-34'].ab_plaetzen + ' Plätzen');
  // K12.9 Kosten (R140, R154, R184, R172–R175, R171)
  const ab = E.bestand ? (E.bestand.m2 || 0) * (E.bestand.hoehe || 0) * (P.abbruchEur) : 0, kBasis = P.kostenBasis === 'mitBalkon' ? wnf + balkW + gesch : wnf + gesch;
  const ohneUst = kurs ? 1 : 1 + P.ust, bauN = P.bau / ohneUst, garN = P.garageEur / ohneUst;   // R255: gerechnet wird netto (2.500 / 1.250), Endkunde bekommt die USt in kosten(1 + P.ust) wieder dazu
  const kGeb = kBasis * bauN, kGar = (gn + behM2) * garN,   /* R200: Fläche der Behindertenstellplätze wird gebaut und bleibt in den Garagenkosten */
     kLift = rampe ? 0 : P.kfzLiftEur, kGruen = w.hof * P.gruen, bauwerk = ab + kLift + kGeb + kGar, baukosten = bauwerk + kGruen;
  Object.assign(w, { abbruch: ab, bauwerk, baukosten });
  z(6, 'Abbruch ' + (E.bestand ? (E.bestand.m2 || 0) + ' m² × ' + (E.bestand.hoehe || 0) + ' m × ' + P.abbruchEur + ' €/m³' : '– Bestand nicht eingegeben'), Math.round(ab), 'R140', E.bestand ? '' : 'gelb'); z(6, 'Gebäude ' + kBasis.toFixed(2) + ' m² × ' + Math.round(bauN) + ' €' + (kurs ? '' : ' netto (' + P.bau + ' € inkl. USt)'), Math.round(kGeb), kurs ? 'R154 R184' : 'R154 R184 R255'); z(6, 'Garage ' + (gn + behM2).toFixed(2) + ' m² × ' + Math.round(garN) + ' €' + (kurs ? '' : ' netto (' + P.garageEur + ' € inkl. USt)'), Math.round(kGar), kurs ? 'R154' : 'R154 R255'); if (kLift) z(6, 'Kfz-Lift', kLift, 'R153');
  z(6, 'Gründach / Begrünung Hof ' + w.hof.toFixed(2) + ' m² × ' + P.gruen + ' € (Bezugsfläche offen)', Math.round(kGruen), 'R175', 'gelb'); z(6, 'Baukosten', Math.round(baukosten), 'R154');
  const lp = sp >= GB['GB-34'].ab_plaetzen ? Math.ceil(sp * GB['GB-34'].vorverkabelung) : 0, baeume = Math.ceil(((HF.g || 0) + (HF.gBB || 0)) / GB['GB-38'].m2_je_baum);
  [['E-Laden: Vorverkabelung ' + lp + ' Plätze', 'GB-34'], ['Photovoltaik: mind. ' + GB['GB-35'].min_kwp + ' kWp (charakteristische Länge fehlt)', 'GB-35 R180'], ['Heizung erneuerbar / Fernwärme', 'GB-36'], ['Regenwasser versickern oder nutzen', 'GB-37'], ['Bäume: ' + baeume + ' Stück (1 je angefangene ' + GB['GB-38'].m2_je_baum + ' m² G)', 'GB-38 R181'], ['Erdüberdeckung ' + GB['GB-29'].erdueberdeckung_m + ' m über der Garage unter G', 'GB-29 R179'], ['Spielplatz ' + spiel + ' m²', 'GB-21 R147'], ['Anliegerbeitrag (nur neue Straße)', 'GB-39']].forEach(x => z(6, 'Pflicht-Kostenzeile ' + x[0], '€-Satz offen', x[1] + ' R171', 'gelb'));
  ['R140', 'R154', 'R184', 'R172', 'R173', 'R174', 'R175'].forEach(r => rc(r, 'ja', 'Kostenzeile gerechnet')); rc('R171', 'offen', 'Mengen aus Gesetzbuch, €-Sätze offen (gelb)'); ['R179', 'R180', 'R181'].forEach(r => rc(r, 'offen', '€-Satz offen')); ['GB-35', 'GB-36', 'GB-37', 'GB-38'].forEach(r => rc(r, 'ja', 'Pflichtzeile, € offen')); rc('GB-39', 'nein', 'bestehende Straße');
  gelb.push('Pflicht-Kostenzeilen (E-Laden, PV, Bäume, Erdüberdeckung, Spielplatz) ohne €-Satz: nicht im Grundwert');
  const kosten = (f, ohneVm) => { const bk = baukosten * f, bt = baukosten * P.bt, bnk = baukosten * P.bnk * f, vm = ohneVm ? 0 : baukosten * P.verm * f, as = abl * ablEur; return { f, bk, bt, bnk, vm, as, en: bk + bt + bnk + vm + as }; };
  // K12.10 Finanzierung (R164, R176–R178) · Ankauf-NK (R138, GB-25)
  const mk = E.makler === false ? 0 : P.makler; if (!kurs && E.makler == null) warn('Makler nicht gewählt → vorläufig mit Makler 3 %', 'R138');
  const nkq = brutto => mk * (brutto ? 1 + P.ust : 1) + GB['GB-25'].grest + GB['GB-25'].eintragung + P.notar * (brutto ? 1 + P.ust : 1), zins = O.zins != null ? O.zins : P.zins;
  const teil = (v, basis) => v == null ? null : typeof v === 'object' ? Math.min(Math.max(v.eur || 0, 0), basis) : v <= 1 ? v * basis : Math.min(v, basis);   // EK als Anteil (≤ 1) oder in € ({ eur }, R164)
  const zins1 = O.zinsAnkauf != null ? O.zinsAnkauf : zins, zins2 = O.zinsBau != null ? O.zinsBau : zins, betragG = Math.max(O.betragGrund || 0, 0), betragB = Math.max(O.betragBau || 0, 0);   // R257: Beträge vom Besucher, Start 0 = kein Kredit
  const fin = (gw, K, brutto, ek1v, ek2v) => { const nk = gw * nkq(brutto), ank = gw + nk, b1 = kurs ? ank : betragG * (1 + nkq(brutto)), b2 = kurs ? K.en : betragB, ek1 = teil(ek1v, b1), k1 = Math.max(b1 - ek1, 0), ek2 = teil(ek2v, b2), k2 = Math.max(b2 - ek2, 0);   // R257: Kredit aus dem eingetragenen Betrag (Grundstück samt Nebenkosten R138), Kurs-Modus wie die Blätter
    const f1 = k1 * zins1 * (O.moAnkauf || P.moAnkauf) / 12 + k1 * P.pfand + k1 * P.bearb, f2 = k2 * zins2 * (O.moBau || P.moBau) / 12 * P.fakBau + k2 * P.pfand + k2 * P.bearb; return { gw, nk, ank, b1, b2, ek1, k1, ek2, k2, f1, f2, gik: ank + f1 + K.en + f2 }; };
  rc('GB-25', 'ja', 'GrESt ' + pz(GB['GB-25'].grest) + ' % + Eintragung ' + pz(GB['GB-25'].eintragung) + ' %'); rc('R138', 'ja', 'NK netto ' + pz(nkq(false)) + ' %, brutto ' + pz(nkq(true)) + ' %'); ['R164', 'R176', 'R177', 'R178'].forEach(r => rc(r, 'ja', 'Finanzierung gerechnet'));
  // K12.12 Ertrag (R155, R161–R163, R136, R137)
  const bz = E.bezirk != null ? String(E.bezirk) : null, eh = bz && D.ehl.bezirke[bz], sm = bz && D.spm.bezirke[bz];
  const pVk = P.preisVerkauf != null ? P.preisVerkauf : O.preisVerkauf != null ? O.preisVerkauf : eh ? eh.eigentum_erstbezug_eur_m2 : null, pMi = O.preisMiete != null ? O.preisMiete : eh ? eh.miete_erstbezug_eur_m2 : null, pSt = O.stplMiete != null ? O.stplMiete : sm ? sm.median_netto : null, rend = O.rendite != null ? O.rendite : P.rendite;
  let mj = null; const ert = [];
  if (P.mieten) { const M = P.mieten; G.slice().reverse().filter(g => g.L >= 1).forEach((g, k) => ert.push([g.name, g.net + g.erk, M.top - k * M.step])); if (eg.rest) ert.push(['EG', eg.rest, M.eg]); mj = (ert.reduce((a, x) => a + x[1] * x[2], 0) + sp * M.stpl) * 12; }
  else if (pMi != null && pSt != null) mj = (wnf * pMi + sp * pSt) * 12;
  const ausf = P.ausfall, rueckl = P.ruecklage != null ? P.ruecklage : GB['GB-26'].eur_m2_monat, rr = (P.kostenBasis === 'mitBalkon' ? wnf + balkW + gesch : wnf) * rueckl * 12, nm = mj == null ? null : mj * (1 - ausf) - rr;
  Object.assign(w, { preisVerkauf: pVk, preisMiete: pMi, stplMiete: pSt, mieteJahr: mj, nachhaltig: nm });
  if (!kurs) { if (pVk == null) warn('Verkaufspreis für den Bezirk fehlt – Variante Endkunde nicht gerechnet', 'R155'); if (pMi == null || pSt == null) warn('Miete für den Bezirk fehlt – Varianten Investor und Halten nicht gerechnet', 'R155'); if (gesch) warn('Geschäftsfläche EG ' + gesch.toFixed(2) + ' m²: kein Preis in der Quelle → nicht im Ertrag', 'R155'); gelb.push('USt je Verwertung: Wortlaut offen (GB-27)'); }
  rc('R155', eh ? 'ja' : 'offen', eh ? 'EHL 2025 Bezirk ' + bz + ': ' + pVk + ' €/m², Miete ' + pMi + ' €/m²' : 'Bezirk/Preis fehlt'); rc('R161', 'ja', 'Stellplatz Verkauf ' + P.stplVerkauf + ' €, Miete Median ' + (pSt != null ? pSt : '–')); rc('R162', mj != null ? 'ja' : 'offen', 'Investor-Erlös = Bruttojahresmiete ' + (mj != null ? Math.round(mj) + ' €' : '–') + ' ÷ ' + pz(rend) + ' % (ohne Mietausfall/Rücklage)'); rc('R136', 'ja', 'Mietausfall ' + pz(ausf) + ' %'); rc('GB-26', 'ja', 'Rücklage ' + rueckl + ' €/m²/Monat'); rc('R137', 'ja', 'wie GB-26'); rc('GB-27', 'offen', 'USt-Wortlaut offen → gelb');
  // K12.11 Residualwert je Verwertung (R141, R142, R158)
  const ek1v = O.ekAnkauf != null ? O.ekAnkauf : P.ekAnkauf, ek2v = O.ekBau != null ? O.ekBau : P.ekBau;
  const residual = (ertrag, K, brutto, gFix) => { const lsg = [], fest = gFix != null ? gFix : O.gewinn; (fest != null ? [[Infinity, fest]] : P.staffel).forEach(([bis, g], i, S) => { const ziel = ertrag / (1 + g), von = i ? S[i - 1][0] : 0; if (fest == null && !(ziel > von && ziel <= bis) && !(i === 0 && ziel <= bis)) return;
      let lo = -5e8, hi = 5e8; for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (fin(m, K, brutto, ek1v, ek2v).gik < ziel) lo = m; else hi = m; } lsg.push({ g, ...fin(lo, K, brutto, ek1v, ek2v) }); });
    let b = lsg.sort((a, c) => c.gw - a.gw)[0], fehl = 0, grenze = ertrag / (1 + b.g);
    if (b.gw < 0) { const n0 = fin(0, K, brutto, ek1v, ek2v), g0 = fest != null ? fest : P.staffel.find(x => n0.gik <= x[0])[1]; grenze = ertrag / (1 + g0); b = { g: g0, ...n0 }; fehl = n0.gik - grenze; }   // F1: bei Grundwert 0 die echten Kosten (Grund 0), Fehlbetrag = GIK − Ertragsgrenze
    return { ...b, ertrag, grenze, fehl, grundwert: Math.max(b.gw, 0), gewinn: ertrag - b.gik, sprung: lsg.length > 1, K }; };
  const Vn = [];
  if (!kurs) {
    if (pVk != null) Vn.push({ id: 'a', name: 'Verkauf an Endkunden', ust: 'unecht steuerfrei, Kosten brutto', ...residual(vk * pVk + sp * P.stplVerkauf, kosten(1 + P.ust), true), ertragTxt: vk.toFixed(2) + ' m² × ' + pVk + ' € + ' + sp + ' Stellplätze × ' + P.stplVerkauf + ' €' });
    if (mj != null) { const ew = mj / rend, t = 'Bruttojahresmiete ' + Math.round(mj) + ' € ÷ ' + pz(rend) + ' %';
      Vn.push({ id: 'b', name: 'Verkauf an Investor', ust: 'Option 20 % USt, Kosten netto', ...residual(ew, kosten(1), false), ertragTxt: t }); Vn.push({ id: 'c', name: 'Vermietung / Halten', ust: 'Miete 10 % Wohnen / 20 % Geschäft + Garage, Kosten netto', ...residual(ew, kosten(1, true), false, 0), ertragTxt: t, ohneGewinn: true }); }
    Vn.forEach(v => { if (v.fehl) warn(v.name + ': Projekt trägt keinen Grundpreis (Fehlbetrag ' + Math.round(v.fehl) + ' €)', 'R141');
      const rk = v.k1 + v.k2, eig = (v.b1 > 0 ? v.b1 : v.ank) + v.K.en - rk,   /* R257: eingesetztes Geld = Grund samt Nebenkosten + Errichtung − Kredite */ zj = v.k1 * zins1 + v.k2 * zins2, af = v.K.en * P.afa, mg = nm == null ? null : nm - zj - af, ka = zj + rk / (O.tilgJahre || P.tilgJahre); v.halten = nm == null ? null : { zj, af, mg, deckung: ka ? (nm - Math.max(mg, 0) * P.koest) / ka : 0, eig, rk, ekRendite: eig > 0 ? (nm - zj) / eig : null }; });
    const best = Vn.filter(v => v.id !== 'c').sort((a, b) => (b.grundwert - b.fehl) - (a.grundwert - a.fehl))[0], hal = Vn.find(v => v.id === 'c'); w.empfehlung = best ? best.id : null;
    if (best) z(9, 'Empfehlung (Endkunde ↔ Investor): ' + best.name + ' – höchster Grundwert ' + Math.round(best.grundwert) + ' €' + Vn.filter(v => v !== best && v.id !== 'c').map(v => ' (vor ' + v.name + ' ' + Math.round(v.grundwert) + ' €)').join(''), '', 'R158 R152');
    if (hal) z(9, 'Vermietung / Halten separat: Grundwert ' + Math.round(hal.grundwert) + ' €' + (hal.halten && hal.halten.ekRendite != null ? ', Rendite auf ' + (hal.halten.rk > 0 ? 'EK' : 'das eingesetzte Geld') + ' ' + pz(hal.halten.ekRendite) + ' %' : '') + ' – ohne Bauträgergewinn, nicht direkt vergleichbar', '', 'R158 R163', 'gelb');
    rc('R141', Vn.length ? 'ja' : 'offen', Vn.length ? 'Grundwert je Verwertung iterativ' : 'kein Preis → kein Residualwert'); rc('R142', Vn.length ? 'ja' : 'offen', Vn.map(v => v.id + ': ' + (v.ohneGewinn ? 'ohne Gewinn (R163)' : pz(v.g) + ' % auf GIK') + (v.sprung ? ' (Stufensprung)' : '')).join(' · ')); rc('R158', Vn.length === 3 ? 'ja' : 'offen', Vn.length + ' von 3 Verwertungen gerechnet'); rc('R163', mj != null ? 'ja' : 'offen', 'Halten = Bruttojahresmiete ÷ Rendite, ohne Vermarktung und ohne Bauträgergewinn; Rendite auf EK ' + (Vn.find(v => v.id === 'c') && Vn.find(v => v.id === 'c').halten && Vn.find(v => v.id === 'c').halten.ekRendite != null ? pz(Vn.find(v => v.id === 'c').halten.ekRendite) + ' %' : '–')); rc('R135', nm != null ? 'ja' : 'offen', 'Mietgewinn mit Zinsabzug'); rc('R152', 'ja', 'Ergebnisblock oben');
    Vn.forEach(v => { const K = v.K, n = v.id + ') ' + v.name + ': ';
      z(6, n + 'Baukosten' + (K.f > 1 ? ' brutto' : ''), Math.round(K.bk), 'R154 R158'); z(6, n + 'Bauträgerkosten ' + pz(P.bt) + ' %', Math.round(K.bt), 'R173'); z(6, n + 'Baunebenkosten ' + pz(P.bnk) + ' %', Math.round(K.bnk), 'R172'); z(6, n + (v.ohneGewinn ? 'Vermarktung entfällt (Halten)' : 'Vermarktung ' + pz(P.verm) + ' %'), Math.round(K.vm), v.ohneGewinn ? 'R163' : 'R174'); z(6, n + 'Ausgleichsabgabe', Math.round(K.as), 'GB-19 R146'); z(6, n + 'Errichtungskosten', Math.round(K.en), 'R142');
      z(6, n + 'Eigenkapital Bau', Math.round(v.ek2), 'R164'); z(6, n + 'Finanzierung Bau (Kredit ' + Math.round(v.k2) + ' €, ' + (O.moBau || P.moBau) + ' Monate × ' + P.fakBau + ')', Math.round(v.f2), 'R164 R176 R177 R178');
      z(7, n + v.ertragTxt, Math.round(v.ertrag), 'R155 R161 R162 R163 R136 R137 GB-26'); z(7, n + 'USt: ' + v.ust + ' (Wortlaut offen)', '', 'GB-27 R158', 'gelb');
      if (!v.ohneGewinn) z(8, n + 'Ertrag − Gewinn ' + pz(v.g) + ' % auf GIK' + (v.sprung ? ' (Stufensprung)' : '') + ' = Ertragsgrenze', Math.round(v.grenze), 'R142'); z(8, n + '− Errichtung − Finanzierung Bau', Math.round(K.en + v.f2), 'R141'); z(8, n + '− Finanzierung Ankauf (EK ' + Math.round(v.ek1) + ' €, Kredit ' + Math.round(v.k1) + ' €, ' + (O.moAnkauf || P.moAnkauf) + ' Monate)', Math.round(v.f1), 'R164 R176 R177 R178'); z(8, n + '− Kaufnebenkosten ' + pz(nkq(K.f > 1)) + ' %', Math.round(v.nk), 'R138 GB-25');
      z(8, n + 'Grundwert (möglicher Kaufpreis)', Math.round(v.grundwert), 'R141', v.fehl ? 'rot' : ''); z(8, n + (v.fehl ? 'GIK bei Grundwert 0' : 'GIK') + (v.ohneGewinn ? '' : v.fehl ? ' · Gewinn bei Grundwert 0' : ' · Gewinn'), Math.round(v.gik) + (v.ohneGewinn ? '' : ' · ' + Math.round(v.gewinn)), 'R142'); if (v.fehl) z(8, n + 'Fehlbetrag = GIK − Ertragsgrenze (' + Math.round(v.grenze) + ' €)', Math.round(v.fehl), 'R141', 'rot');
      if (v.id === 'c' && v.halten && v.halten.ekRendite != null) z(8, n + (v.halten.rk > 0 ? 'Rendite auf Eigenkapital = (Jahresmiete netto ' + Math.round(nm) + ' € − Zinsen ' + Math.round(v.halten.zj) + ' €) ÷ eigenes Geld ' : 'Rendite auf das eingesetzte Geld (ohne Kredit) = Jahresmiete netto ' + Math.round(nm) + ' € ÷ Grund + Errichtung ') + Math.round(v.halten.eig) + ' €', pz(v.halten.ekRendite) + ' %', 'R163 R136 R137 R257');
      if (v.halten && v.id === 'c') z(8, n + 'Mietgewinn (Miete − Zinsen − AfA)' + (v.halten.rk > 0 ? ' · Deckung Kredit' : ''), Math.round(v.halten.mg) + (v.halten.rk > 0 ? ' · ' + pz(v.halten.deckung) + ' %' : ''), 'R135'); });
  }
  // Kurs-Modus: Kaufpreis gegeben (Menü „normal“ der Kursblätter) – nur zur Nachrechnung
  let kk = null;
  if (kurs && P.kp != null) { const K = kosten(1), v = fin(P.kp, K, false, P.ekAnkauf, P.ekBau), gw = K.en * P.gewinnErrichtung, rk = v.k1 + v.k2, zj = rk * zins, af = K.en * P.afa, mg = nm - (P.haltenOhneZinsen ? 0 : zj) - af, ks = Math.max(mg, 0) * P.koest, ka = zj + rk / P.tilgJahre;
    kk = { ...v, K, gewinn: gw, rendite: nm / (v.gik + gw), mietgewinn: mg, deckung: (nm - ks) / ka }; }
  const ekT = v => typeof v === 'object' ? Math.round(v.eur) + ' €' : v <= 1 ? pz(v) + ' %' : Math.round(v) + ' €';
  if (!kurs) { z(5, 'Betrag Grundstück ' + Math.round(betragG) + ' € · Betrag Bau ' + Math.round(betragB) + ' €' + (betragG || betragB ? '' : ' → kein Kredit, keine Finanzierungskosten'), '', 'R257'); rc('R257', 'ja', 'Betrag Grundstück ' + Math.round(betragG) + ' €, Bau ' + Math.round(betragB) + ' €'); }
  z(5, 'Zeitplan: Ankauf-Kredit ' + (O.moAnkauf || P.moAnkauf) + ' Monate · Bau-Kredit ' + (O.moBau || P.moBau) + ' Monate × ' + P.fakBau, '', 'R178'); z(5, 'Zins ' + pz(zins1) + ' %' + (zins2 !== zins1 ? ' / ' + pz(zins2) + ' %' : '') + ' · EK Ankauf ' + ekT(ek1v) + ' · EK Bau ' + ekT(ek2v) + ' · Laufzeit ' + (O.tilgJahre || P.tilgJahre) + ' Jahre (Vorbelegung, änderbar)', '', 'R190 R164'); rc('R190', 'ja', 'Zins ' + pz(zins) + ' % · EK ' + ekT(ek1v) + ' / ' + ekT(ek2v) + ' · ' + (O.tilgJahre || P.tilgJahre) + ' Jahre · Kellertiefe ' + P.kgTiefe.toFixed(2) + ' m');
  ['A14', 'A15', 'A16', 'A17'].forEach((a, i) => rc(a, 'ja', ['jede Zeile mit Regel-/GB-Nr.', 'Regel-Check je Lauf', 'Planhöhe/§ 75(4)/BB vor BK-Rahmen', 'Gesetzeswerte nur aus daten/gesetzbuch.json'][i])); rc('R116', 'ja', 'Maximum: Garage ganzer Bauplatz, DG im Umriss, Erker wo erlaubt');
  return { ok: true, vorlage: vor, modus: kurs ? 'kurs' : 'geltend', Rg, Ebn, G, eg, Vn, kk, Z, RC, gelb: [...new Set(gelb)], rot, w, P, fluegel: F, kostenFn: kosten };
}

/* ── Eingang aus den Live-Daten der Seite (ein Straßentrakt + Hof) ── */
export function eingangEinfach(i) {
  const tr = Math.min(i.front * i.tiefe, i.grund), bbAus = Math.min((i.bb && i.bb.liste || []).filter(bbWirkt).reduce((a, b) => a + b.anteil * i.grund, 0), Math.max(i.grund - tr, 0));
  return { bauplatz: i.grund, masse: 'raster', lage: i.ecke ? 'Ecke' : 'Mitte', bezirk: i.bezirk, zone: i.zone, zonen: i.zonen || null, zoneOhne: i.zoneOhne || 0, r201: i.r201 || null, umfang: i.umfang, weg: i.weg, makler: i.makler, bestand: i.abm2 ? { m2: i.abm2, hoehe: i.abh } : null, schutzzone: i.schutzzone, wohnzone: i.wohnzone, bausperre: i.bausperre, rampeMax: i.rampeMax,
    fluegel: [{ name: 'Straße', front: i.front, tiefe: i.tiefe, bk: i.bk, sb: i.sb || null, gv: !!i.eg_gv, schutzzone: !!i.schutzzone, bauweise: 'g' }],
    hof: { g: Math.max(i.grund - tr - bbAus, 0), gBB: bbAus }, dach: i.dach || {} };
}
/* (a) Aufsicht 30.11. 19:30: Hof-Bauteil, den nur die Stadt-Daten zeigen (eigene Stadt-Fläche im Hof), wird gelb „nur Stadt-Daten“ mitgerechnet (R116 Maximum, R201 ein Beleg).
   Fläche und Bauklasse aus der Stadt-Fläche; Form unbekannt → Quadrat gleicher Fläche (wie paket_eingang ohne Maße). Mindert die G-Fläche des Hofs. */
export function hofAusStadt(E, teile) {
  for (const h of teile || []) { if (!(h.m2 > 0) || !h.bk) continue; const s = Math.sqrt(h.m2);
    E.fluegel.push({ name: 'Hof ' + h.code + ' (nur Stadt-Daten)', hof: true, frei: true, front: s, tiefe: s, bk: h.bk, gv: !!h.gv, bauweise: null, nurStadt: true }); E.hof.hoftrakt = (E.hof.hoftrakt || []).concat([{ bk: h.bk, gv: !!h.gv, flaeche: h.m2 }]); E.hof.g = Math.max(E.hof.g - h.m2, 0); }
  return E;
}
/* R193 (E20 + E22 Eduard 30.11.): Vektor-Eintrag gilt für den Live-Bauplatz, wenn alle Plan-Grundstücke im Bauplatz enthalten sind – auch über 5 % Flächenabweichung (dann roter Hinweis).
   Gerechnet wird mit der Planfläche; die Grundbuchfläche ist nur Hinweis (über 2 % Abweichung gelb, in rechne()). */
export const VEKTOR_TOL = 0.05, FLAECHE_GELB = 0.02;   // R193
export const ZONE_OHNE_ZEIGEN = 0.05;   // R134 (FIX13, Aufsicht 30.11. 13:55): gelbe Zeile „x % der Fläche ohne Zonen-Layer“ erst ab 5 % – nur Anzeige, zählt nie in den Mittelwert (M35)
/* M36 (Eduard 13.12.2026 20:58): eine Wahrheit je Datei. Ein Vektor-Paket ohne `regelstand` oder mit Stand unter PAKET_MIN (Ampel nach altem Regelstand) wird NICHT gelesen – Fehlermeldung statt Anzeige. */
export const PAKET_MIN = 219;   // R218/R219 (Eduard 13.12.2026 21:36): die Seite liest die Ampel nur aus der Datei – Pakete vor R219 tragen sie nach altem Stand
export function paketFehler(d) { const m = /^R(\d+)$/.exec(String((d && d.regelstand) || '')), wer = 'Vektor-Paket' + (d && d.pd ? ' PD ' + d.pd : '');
  return !d || !Array.isArray(d.bauplaetze) ? wer + ' ist nicht lesbar' : !m ? wer + ' ohne Regelstand – veraltete Datei, wird nicht verwendet' : +m[1] < PAKET_MIN ? wer + ' hat Regelstand ' + d.regelstand + ' (vor R' + PAKET_MIN + ') – veraltete Datei, wird nicht verwendet' : null; }
export function vektorTreffer(V, kg, gnr, flaeche, adresse) {
  for (const d of V || []) { const f = paketFehler(d); if (f) { const e = new Error(f); e.paket = true; throw e; } }
  const k = String(kg).replace(/^0+/, ''), C = [];
  for (const d of V || []) for (const b of d.bauplaetze || []) if (b.kg === k && b.gnr.every(n => gnr.includes(n))) C.push({ pd: d.pd, e: b, allg: d.allgemein || null });
  if (C.length === 1) return C[0];
  if (!C.length) {   // R207 (Eduard 30.11. 20:37): Live-Bauplatz (Einlage) kleiner als der Plan-Bauplatz – z. B. Hofparzelle in anderer Einlage → trotzdem der Plan, nie Stadt-Daten
    const K = []; for (const d of V || []) for (const b of d.bauplaetze || []) if (b.kg === k && gnr.length && gnr.every(n => b.gnr.includes(n)) && adresse && (b.adressen || []).includes(adresse)) K.push({ pd: d.pd, e: b, allg: d.allgemein || null });
    return K.length === 1 ? { ...K[0], planMehr: { gnr: K[0].e.gnr.filter(n => !gnr.includes(n)), m2Live: flaeche } } : null; }
  // R197 Bauplatz je Hausnummer (GRUNDREGEL Eduard 25.11.): mehrere Plan-Bauplätze in der Grundbuch-Einlage → nur der mit der eingegebenen Hausnummer, nie ein beliebiger; sonst Raster-Leser
  const A = C.filter(c => adresse && (c.e.adressen || []).includes(adresse)); if (A.length !== 1) return null;
  return { ...A[0], einlage: { m2: flaeche, weitere: C.length - 1, weitereM2: C.filter(c => c !== A[0]).reduce((a, c) => a + c.e.m2, 0) } }; }
/* R202 / R203 / R204 (Eduard 30.11.): Kopf-Zeilen je Teil aus dem Vektor-Eintrag – voller Planinhalt, jeder Teil einzeln; bei Ecken je Front eine Zeile mit vollem Plantext und Trakttiefe.
   R203: Was im Vektor-Plandokument steht, IST der Plan (amtlich) → grün. Stadt-Daten sind nur Kontrolle: Abweichung als Hinweis „Differenz zu Stadt-Daten“, Ampel bleibt grün.
   R218 (Eduard 13.12.2026 21:36): die Farbe je Teil kommt NUR aus dem Feld `ampel` der Paket-Datei – hier wird nie umgefärbt; fehlt das Feld, gilt gelb. Hinweise der Datei (`hinweis`) bleiben als Text sichtbar.
   R219: Trakttiefe ohne Planzahl = aus der Planlinie gemessen → Hinweis, kein Gelb. R204: Höhe in m im Plantext = Höhenbeschränkung (statt Bauklassen-Höchstmaß aus GB-06).
   opt.bkMax = Höchstmaße je Bauklasse (GB-06), opt.hoehen = Flügel der Rechnung ({ name, gh, grund, hof }) für die Höhe im Kopf. */
const PLAN_WORT = { W: 'Wohngebiet', GB: 'Gemischtes Baugebiet', GV: 'Geschäftsviertel (Erdgeschoß Geschäft)', G: 'gärtnerische Ausgestaltung (nicht bebaubar)', g: 'geschlossene Bauweise', o: 'offene Bauweise', gk: 'gekuppelte Bauweise', ogk: 'offene oder gekuppelte Bauweise', gr: 'Gruppenbauweise' };
/* R210 Kennung je Teil – dieselbe in Karte, Plan und Skizze: Straßentrakt „S“ (mehrere Straßen/Trakte: S1, S2 …), Hof-Teile 1, 2, 3 … (Nummer aus dem Plan-Namen „Hof 2“, sonst Reihenfolge). Nie „links/rechts“. */
export function kennSetzen(Z) { const tr = Z.filter(z => z.rolle === 'Trakt'), hf = Z.filter(z => z.rolle === 'Hof'); tr.forEach((z, i) => { z.kenn = tr.length > 1 ? 'S' + (i + 1) : 'S'; });
  const nr = hf.map((z, i) => { const m = /(\d+)\s*$/.exec(z.name || ''); return m ? +m[1] : i + 1; }), eind = new Set(nr).size === nr.length; hf.forEach((z, i) => { z.kenn = String(eind ? nr[i] : i + 1); }); return Z; }
/* R258: je Straßenfront Breite, Quelle, eingeschränkt ja/nein, Höhe – Feld `front` aus dem Vektor-Paket (s Straße · b Breite · q Quelle · ab Vorgarten · h Höhe · ein eingeschränkt · frei Grund, warum § 75 Abs. 4 nicht gilt · og Grund für „offen“) */
export const FRONT_Q = { P: 'Planzahl', S: 'schwarze Planzahl', F: 'gemessen aus den Fluchtlinien', K: 'gemessen aus dem Kataster' };
export function frontText(o) { const de = v => Number(v).toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), n = o.s || 'Straße ohne Namen';
  const br = o.b == null ? '' : o.q === 'U' ? 'über ' + Math.floor(o.b) + ' m breit' : de(o.b) + ' m breit' + (FRONT_Q[o.q] ? ' (' + FRONT_Q[o.q] + ')' : '');
  if (o.ein == null && o.frei == null) return n + ': Straßenbreite nicht sicher' + (o.og ? ' – ' + o.og : '') + '. Die erlaubte Höhe ist hier noch offen';
  const h = o.h != null ? de(o.h) + ' m' : '';
  if (o.frei != null) return n + (br ? ': ' + br : '') + ' – die Straßenbreite begrenzt die Höhe hier nicht (' + o.frei + ')' + (h ? ', höchstens ' + h : '');
  return n + ': ' + br + (o.ab ? ' + ' + de(o.ab) + ' m Vorgarten' : '') + ' – Höhe ' + (o.ein ? 'dadurch eingeschränkt auf ' : 'nicht eingeschränkt, höchstens ') + h; }
export function planZeilen(b, opt = {}) {
  const de = (v, n = 2) => Number(v).toLocaleString('de-AT', { minimumFractionDigits: n, maximumFractionDigits: n }), T = (b && b.teile) || [], nTr = T.filter(t => t.rolle === 'Trakt').length, RZ = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 }, HO = opt.hoehen || [], out = [];
  const erkl = t => { const L = []; (t.text || '').split(/\s+/).forEach(w => { if (PLAN_WORT[w]) L.push(w + ' = ' + PLAN_WORT[w]); else if (RZ[w]) L.push(w + ' = Bauklasse ' + w); else if (/^BB\d*$/.test(w)) L.push(w + ' = Besondere Bestimmung laut Textteil des Plandokuments'); });
    if (t.hoehe != null) L.push(de(t.hoehe, t.hoehe % 1 ? 1 : 0) + ' m = höchste zulässige Gebäudehöhe (Höhenbeschränkung)'); if (t.proz) L.push(t.proz + ' = höchstens dieser Anteil des Teils darf bebaut werden'); return L.join(' · '); };
  for (const t of T) { const str = t.rolle === 'Trakt', zus = [], hin = [];
    const bkM = opt.bkMax && t.bk ? opt.bkMax[RZ[t.bk]] : null; if (t.hoehe != null && bkM != null && t.hoehe < bkM) zus.push('Gebäudehöhe höchstens ' + de(t.hoehe, t.hoehe % 1 ? 1 : 0) + ' m (statt ' + de(bkM, 0) + ' m laut BK ' + t.bk + ')');   // R204
    if (t.m2 != null) zus.push(de(t.m2, 0) + ' m²' + (str && t.tiefe && t.tiefe.length > 1 ? ' (Trakt gesamt)' : '')); if (t.proz && t.bebMax != null) zus.push('höchstens ' + de(t.bebMax, 1) + ' m² bebaubar'); if (t.bb && t.bb.length && !t.bb.every(n => (t.text || '').includes(n))) zus.push(t.bb.join(', '));
    const hT = String(t.hinweis || '').split(/;\s*/).filter(Boolean), amp = t.ampel === 'gruen' || t.ampel === 'rot' ? t.ampel : 'gelb';   // R218: Ampel aus der Datei
    if (hT.some(h => /^m² ohne 2\. Beleg/.test(h)) || (t.grund && /Stadt|Beleg/.test(t.grund))) hin.push('Differenz zu Stadt-Daten: ' + (t.stadt && t.stadt.code ? 'Stadt-Fläche „' + t.stadt.code + '“' + (t.stadt.m2 != null ? ' ' + de(t.stadt.m2, 0) + ' m²' : '') : 'keine eigene Stadt-Fläche') + ' – der Plan gilt');   // R203: nur Hinweis
    const jeFront = h => { const m = /^Trakttiefe (.*) aus Planlinie gemessen/.exec(h); return !!m && (t.tiefe || []).some(x => !x.plan && (x.strasse || '?') === m[1]); };   // diese Front zeigt die gemessene Tiefe schon mit Zahl (`gemessen`)
    [...new Set(hT.filter(h => !/^m² ohne 2\. Beleg/.test(h) && !jeFront(h)))].forEach(h => hin.push(h));   // R218: übrige Hinweise der Datei im Wortlaut
    if (amp !== 'gruen' && t.grund) hin.push(t.grund);
    const basis = { wert: t.text ? t.text + (t.proz ? ' ' + t.proz : '') : t.rolle === 'Straßengrund' ? 'kein Bauplatz' : 'nicht gelesen', rolle: t.rolle, proz: t.proz || null, bebMax: t.bebMax != null ? t.bebMax : null, hoehe: t.hoehe != null ? t.hoehe : null, erklaerung: erkl(t), ring: t.ring || null, name: t.name || '', m2: t.m2 != null ? t.m2 : null, bb: t.bb || [], front: t.front || [], bkHoehe: t.hoehe != null && bkM != null && t.hoehe < bkM ? 'statt ' + de(bkM, 0) + ' m laut Bauklasse ' + t.bk : null };   // R210: Angaben einzeln für die Teil-Karte
    const hoehe = name => { const f = HO.find(x => x.name === name && !!x.hof === !str) || (str && HO.filter(x => !x.hof).length === 1 ? HO.find(x => !x.hof) : null); return f && f.gh != null && !(t.hoehe != null && bkM != null && t.hoehe < bkM && Math.abs(f.gh - t.hoehe) < 0.005) ? 'Gebäudehöhe ' + (str ? 'an der Straße ' : '') + 'höchstens ' + de(f.gh) + ' m' + (f.grund ? ' (' + f.grund + ')' : '') : null; };   // (f) Höhe aus Bauklasse / § 75(4) / Planhöhe wie in der Rechnung
    if (str && t.tiefe && t.tiefe.length > 1) {   // Ecke / mehrere Fronten: je Front voller Plantext + Trakttiefe (Darwingasse 35)
      t.tiefe.forEach(x => { const h = hoehe(x.strasse); out.push({ ...basis, titel: 'Straßentrakt ' + (nTr > 1 ? t.name + ' ' : '') + (x.strasse || ''), zusatz: ['Trakttiefe ' + de(x.m) + ' m', ...zus, h].filter(Boolean).join(' · '), status: amp, tiefe: [x], strasse: x.strasse || '', front: (t.front || []).filter(o => o.s === x.strasse).length ? (t.front || []).filter(o => o.s === x.strasse) : t.front || [], hoeheT: h, gemessen: x.plan ? null : 'Trakttiefe ' + de(x.m) + ' m aus der Planlinie gemessen – im Plan keine Maßzahl an dieser Front', hinweise: hin }); });
    } else { const x = str && t.tiefe && t.tiefe[0], h = hoehe(t.name);
      out.push({ ...basis, titel: str ? (nTr > 1 ? 'Straßentrakt ' + t.name : 'Straßentrakt') : t.rolle === 'Hof' ? t.name : t.rolle === 'Straßengrund' ? 'Straßengrund (vor der Baulinie)' : t.name, zusatz: [x ? 'Trakttiefe ' + de(x.m) + ' m' : null, ...zus, h].filter(Boolean).join(' · '),
        status: amp, tiefe: str ? t.tiefe || [] : null, strasse: (x && x.strasse) || '', hoeheT: h, gemessen: x && !x.plan ? 'Trakttiefe ' + de(x.m) + ' m aus der Planlinie gemessen – im Plan keine Maßzahl' : null, hinweise: hin }); } }
  kennSetzen(out); return out;
}
/* R206 (Eduard 30.11. 20:37): allgemeine Bestimmungen des Textteils je Bauplatz – Nr., Wortlaut, gilt hier ja/nein mit Grund je Teil (aus dem Vektor-Eintrag; gleiche Angaben mehrerer Teile zusammengefasst). */
export function bestimmungen(b, allg) {
  if (!b || !allg || !allg.texte) return []; const T = (b.teile || []).filter(t => t.ab && t.ab.length), nrs = [...new Set(T.flatMap(t => t.ab.map(a => a[0])))].sort((x, y) => x.localeCompare(y, 'de', { numeric: true }));
  return nrs.map(nr => { const je = T.map(t => { const a = t.ab.find(x => x[0] === nr); return a ? { teil: t.name, gilt: !!a[1], grund: (allg.gruende || [])[a[2]] || '' } : null; }).filter(Boolean), gleich = je.every(x => x.gilt === je[0].gilt && x.grund === je[0].grund);
    return { nr, text: allg.texte[nr] || '', gilt: gleich ? [{ teil: 'alle Teile', gilt: je[0].gilt, grund: je[0].grund }] : je }; });
}
export function vektorGrund(V, kg, gnr, flaeche) { const k = String(kg).replace(/^0+/, ''); let grund = 'kein Plan-Bauplatz mit diesen Grundstücken';
  for (const d of V || []) for (const b of d.bauplaetze || []) { if (b.kg !== k || !b.gnr.some(n => gnr.includes(n))) continue;
    if (!b.gnr.every(n => gnr.includes(n))) grund = 'Plan-Bauplatz hat Grundstücke außerhalb des Live-Bauplatzes'; else return null; }
  return grund; }
export const bbWirkt = b => b.anteil > 0 && b.st === 'gruen' && (b.wk || []).some(w => /^keine_(unterirdischen_)?gebaeude$/.test(w.feld) && !w.bedingung);

/* ── Anzeige (R152: Ergebnis oben, darunter Gliederung 1–9 mit Regel-/GB-Nr. je Zeile) ── */
const pz = v => (Math.round(v * 10000) / 100).toLocaleString('de-AT', { maximumFractionDigits: 2 });   // Prozent auf 2 Stellen (F2)
const e0 = v => Math.round(v).toLocaleString('de-AT'), d2 = v => v.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const zahl = s => { let t = String(s).replace(/\s/g, '').replace(/[€%]/g, ''); if (/,/.test(t)) t = t.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); const v = parseFloat(t); return isNaN(v) ? null : v; };   // „2.85“ = 2,85 (Fehler M12 behoben)
const TITEL = ['', 'Allgemeine Infos', 'Widmung auswerten', 'Gebäudehöhe', 'Nutzfläche · Garage · Stellplätze', 'Zeitplan', 'Kosten ohne Grund', 'Ertrag', 'Wert der Liegenschaft', 'Zusammenfassung'];
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* R210 Design D (Eduard 30.11. 23:10): Preisblock oben (große Zahl + 3 Verwertungen, Empfehlung markiert und vorgewählt), „So rechnen wir.“ als 6 aufklappbare Zeilen.
   Die Gliederung 1–9 liegt vollständig in den Zeilen – jede Zeile der Rechnung genau einmal, Zeilen einer Verwertung („a) …“) nur bei der gewählten. Nur Anzeige: keine Zahl der Rechnung wird hier geändert;
   einzige abgeleitete Anzeige-Zahl ist „€ je m² Grundstück“ (R237: auf 10 € gerundet, darunter Rechenzeile) = Grundwert ÷ Grundstücksfläche laut Grundbuch (st.grundFl; Eduard 04.12.2026: nicht die Planfläche; fehlt sie, wird die Zahl nicht gezeigt). Styles über Klassen (CSP style-src 'self'), nie inline. */
const pkt = v => Math.round(v).toLocaleString('de-DE'), mio = v => Math.abs(v) >= 1e6 ? '≈ ' + (v / 1e6).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Mio €' : pkt(v) + ' €';
const WEG = { a: ['Endkunden', 'Grundwert bei Verkauf an Endkunden', 'Endkunden'], b: ['Investor', 'Grundwert bei Verkauf an Investor', 'Investor'], c: ['Selbst vermieten', 'Grundwert beim Selbst-Vermieten', 'Vermieten'] };
const SCHRITT = [['flaeche', 'Fläche'], ['ertrag', 'Ertrag'], ['baukosten', 'Baukosten'], ['finanz', 'Finanzierung'], ['gewinn', 'Gewinn'], ['grundwert', 'Grundwert']];
const EIN = { flaeche: ['weg'], ertrag: ['preisVerkauf', 'preisMiete', 'rendite'], baukosten: ['bau', 'garageEur'], finanz: [],   /* R257: eigene Felder, siehe finanzFelder */  gewinn: ['gewinn'], grundwert: [] };
const schrittVon = x => x.g <= 4 ? 'flaeche' : x.g === 7 ? 'ertrag' : x.g === 5 ? 'finanz' : x.g === 6 ? (/Eigenkapital Bau|Finanzierung Bau/.test(x.t) ? 'finanz' : 'baukosten') : x.g === 8 ? (/Finanzierung Ankauf/.test(x.t) ? 'finanz' : /Gewinn/.test(x.t) ? 'gewinn' : 'grundwert') : 'grundwert';
/* R257 (Eduard 25.12.2026): Beträge starten mit 0, Eigenkapital 20 % voreingetragen; Hinweis nur unter 20 %, gerechnet wird trotzdem. Eingaben nur im Speicher der Seite. */
const EK_MIN = 0.2, FIN0 = () => ({ betragGrund: 0, betragBau: 0, ekAnkauf: STD.ekAnkauf, ekBau: STD.ekBau, zinsAnkauf: STD.zins, zinsBau: STD.zins, moAnkauf: STD.moAnkauf, moBau: STD.moBau });
export const ekAnteil = (ek, basis) => typeof ek === 'object' ? (basis > 0 ? Math.min(ek.eur / basis, 1) : null) : ek;
export const ekZuWenig = (ek, basis) => typeof ek === 'object' ? basis > 0 && ek.eur < EK_MIN * basis - 0.5 : ek < EK_MIN - 1e-9;   // € sind auf ganze Euro gerundet
function finanzFelder(st, V) {
  const F = { ...FIN0(), ...st }, feld = (k, t, v, e) => `<label>${t} <input data-k="${k}" value="${v}" inputmode="decimal"> ${e}</label>`;
  const block = (titel, betrag, tB, ek, zi, mo, basis, extra) => { const a = ekAnteil(F[ek], basis), eur = typeof F[ek] === 'object' ? F[ek].eur : F[ek] * basis, kredit = Math.max(basis - Math.min(eur, basis), 0);
    return `<h4>${titel}</h4><div class="qm-ein qm-fin">${feld(betrag, tB, pkt(F[betrag]), '€')}${extra}${feld(ek, 'Eigenkapital', a == null ? '' : d2(a * 100), '%')}${feld(ek + 'Eur', 'Eigenkapital', pkt(eur), '€')}${feld(zi, 'Zins', d2(F[zi] * 100), '%')}${feld(mo, 'Laufzeit', F[mo], 'Monate')}</div>${ekZuWenig(F[ek], basis) ? '<p class="qm-gelb qm-ekhin">Banken verlangen meist mindestens 20 % Eigenkapital.</p>' : ''}<p class="qd-satz">Kredit ${pkt(kredit)} € · Kosten ${pkt(betrag === 'betragGrund' ? V.f1 : V.f2)} €</p>`; };
  const d = F.betragGrund - V.grundwert, vgl = F.betragGrund > 0 ? `<p class="qd-satz qm-kpv">${Math.abs(d) < 1 ? 'Der Kaufpreis entspricht dem Grundwert.' : `Der Kaufpreis liegt ${pkt(Math.abs(d))} € ${d > 0 ? 'über' : 'unter'} dem Grundwert (${pkt(V.grundwert)} €).`}</p>` : '';
  return block('Grundstück', 'betragGrund', 'Kaufpreis', 'ekAnkauf', 'zinsAnkauf', 'moAnkauf', V.b1, '') + (F.betragGrund > 0 ? `<p class="qd-satz">Kaufpreis samt Nebenkosten: ${pkt(V.b1)} €</p>` : '') + vgl + block('Bau', 'betragBau', 'Baubetrag', 'ekBau', 'zinsBau', 'moBau', V.b2, `<button type="button" class="qm-knopf" data-fin="bau">Baukosten übernehmen (${pkt(V.K.en)} €)</button>`) + '<button type="button" class="qm-knopf" data-fin="null">Finanzierung zurücksetzen</button>';
}
export const wegVon = (r, ui) => r.Vn.find(v => v.id === (ui && ui.v)) || r.Vn.find(v => v.id === r.w.empfehlung) || r.Vn[0] || null;   // gewählte Verwertung, sonst die Empfehlung (R158)
export function htmlTeile(r, st, ui = {}, hinweise = []) {
  const kopf = '<div class="qm qd">', hw = hinweise || [];
  if (!r.ok) return { oben: '', unten: `${kopf}<p class="qm-or">Keine Rechnung: ${esc(r.orange)}</p></div>` };
  if (r.leer) return { oben: `${kopf}<div class="qd-preis"><div class="qd-pt">Grundwert</div><div class="qd-pz">–</div><div class="qd-pu">${esc(r.leer)}</div><div class="qm-top qd-wege" hidden></div></div></div>`, unten: `${kopf}<p class="qm-gelb"><b>Wird geprüft:</b> ${r.gelb.map(esc).join(' · ')}</p></div>` };
  const best = r.Vn.find(v => v.id === r.w.empfehlung), V = wegVon(r, ui), wert = v => typeof v === 'number' ? (Number.isInteger(v) ? e0(v) : d2(v)) : esc(v), offen = ui.offen || new Set();
  const gw = v => v.fehl ? '0 €' : pkt(v.grundwert) + ' €', traegtNicht = v => (v.id === 'a' ? 'Der Verkaufserlös' : 'Die Miete') + ' trägt den Grundpreis hier nicht';
  const jeM2 = v => !v.fehl && st.grundFl > 0 && v.grundwert > 0 ? Math.round(v.grundwert / st.grundFl / 10) * 10 : null;   // R237: € je m² Grundstück, Anzeige auf 10 € gerundet (Teiler = Grundbuchfläche, Eduard 04.12.)
  const unter = v => [v.fehl ? traegtNicht(v) : v.ohneGewinn ? 'ohne Bauträgergewinn' : '', jeM2(v) != null ? 'rund ' + pkt(jeM2(v)) + ' € je m² Grundstück' : '', r.w.unsicher ? 'unsicher – Plan prüfen' : ''].filter(Boolean).join(' · ');
  const rechenZ = v => jeM2(v) != null ? `<div class="qd-pr">${esc(st.grundFl.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m² × ' + pkt(jeM2(v)) + ' € = ' + (v.grundwert >= 1e6 ? (v.grundwert / 1e6).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' Mio. €' : pkt(v.grundwert) + ' €'))}</div>` : '';   // R237: Rechenzeile Grundbuchfläche × €/m² ≈ Grundwert (Grundwert ungerundet aus der Rechnung)
  const amp = V ? (!V.fehl && V.grundwert > 0 ? 'gruen' : 'rot') : '', ampT = amp === 'gruen' ? 'Geht sich aus' : 'Geht sich nicht aus';   // R228 (Eduard 15.12.2026): Rot/Grün nur als Ampel – grün, wenn der Grundwert der gewählten Verwertung > 0 ist, sonst rot; schaltet mit jeder Neuberechnung
  const preis = V ? `<div class="qd-preis" data-ampel="${amp}"><div class="qd-pt">${esc((WEG[V.id] || [0, V.name])[1])}</div><div class="qd-amp"><span aria-hidden="true">● </span>${ampT}</div><div class="qd-pz">${gw(V)}</div><div class="qd-pu">${V === best ? '<span class="qd-pm">Empfohlen · </span>' : ''}${esc(unter(V))}</div>${rechenZ(V)}
<div class="qm-top qd-wege" role="group" aria-label="Verwertung wählen">${r.Vn.map(v => `<button type="button" class="qd-weg${v === V ? ' an' : ''}" data-v="${v.id}" data-n="${esc(v.name)}" aria-pressed="${v === V}"><span class="qd-wl"><span class="qd-lang">${esc((WEG[v.id] || [v.name])[0])}</span><span class="qd-kurz">${esc((WEG[v.id] || [0, 0, v.name])[2])}</span></span><b>${gw(v)}</b><i>${v === best ? 'Empfohlen' : ''}</i></button>`).join('')}</div></div>`
    : '<div class="qd-preis"><div class="qd-pt">Grundwert</div><div class="qd-pz">Preis fehlt</div><div class="qm-top qd-wege" hidden></div></div>';
  const rotH = hw.filter(h => /class="rot"/.test(h)), restH = hw.filter(h => !/class="rot"/.test(h));
  const oben = `${kopf}${preis}
${r.w.unsicher ? `<p class="qm-gelb qd-hin"><b>Unsicher – Plan prüfen:</b> gelesen, nicht bestätigt (${r.w.unsicher.map(esc).join(' · ')}). Der Grundwert ist ein Richtwert, keine Tatsache.</p>` : ''}
${r.rot && r.rot.length ? `<p class="qm-rot qm-rotbox qd-hin"><b>Prüfen:</b> ${r.rot.map(esc).join(' · ')}</p>` : ''}
${rotH.length ? `<p class="qm-rothin qd-hin">${rotH.join(' · ')}</p>` : ''}
${r.w.planMehr ? `<p class="qm-emp qd-hin"><b>Hinweis:</b> ${esc(r.Z.find(x => x.regel === 'R207').t)}</p>` : ''}
${r.w.einlage ? `<p class="qm-emp qd-hin"><b>Hinweis:</b> ${esc(r.Z.find(x => x.regel === 'R197').t)} (${wert(r.Z.find(x => x.regel === 'R197').v)} m²)</p>` : ''}</div>`;
  const LBL = { gewinn: ['Gewinn (leer = Staffel)', '%', st.gewinn == null ? '' : d2(st.gewinn * 100)], bau: ['Baukosten inkl. USt', '€/m²', st.bau], garageEur: ['Garage inkl. USt', '€/m²', st.garageEur], preisVerkauf: ['Verkaufspreis', '€/m²', st.preisVerkauf == null ? '' : st.preisVerkauf], preisMiete: ['Miete', '€/m²', st.preisMiete == null ? '' : d2(st.preisMiete)], rendite: ['Investor-Rendite', '%', d2(st.rendite * 100)], weg: ['Ø Wohnung', 'm²', st.weg] };
  const ein = k => `<label>${LBL[k][0]} <input data-k="${k}" value="${LBL[k][2]}" inputmode="decimal"> ${LBL[k][1]}</label>`;
  const meine = x => { const m = /^([abc])\) [^:]+: /.exec(x.t); return !m || !V || m[1] === V.id; }, kurz = t => t.replace(/^[abc]\) [^:]+: /, '');
  const zeile = x => `<tr class="${x.amp ? 'qm-' + x.amp : ''}"><td>${esc(kurz(x.t))}</td><td>${wert(x.v)}</td><td class="qm-r">${esc(x.regel)}</td></tr>`;
  const skizzen = ui.ohneSkizze ? '' : r.Rg.filter(x => !x.name.startsWith('Eck')).map(x => `<p class="qm-skt">Skizze Gebäudehöhe · ${esc(x.name)}</p>` + schnitt(r, x)).join('');
  const WERT = V ? { flaeche: pkt(r.w.wnf) + ' m²', ertrag: mio(V.ertrag), baukosten: mio(V.K.bk), finanz: V.f1 + V.f2 > 0 ? mio(V.f1 + V.f2) : '0 €', gewinn: V.ohneGewinn ? 'ohne' : pz(V.g) + ' %', grundwert: gw(V) } : {};
  const SATZ = V ? { flaeche: `${pkt(r.w.wnf)} m² Verkaufsfläche (Wohnnutzfläche) · ${r.w.we} Wohnungen · ${r.w.stpl} Stellplätze${r.w.abloese ? ' (' + r.w.abloese + ' abgelöst)' : ''}.`, ertrag: `${esc(V.name)}: ${esc(V.ertragTxt || '')}.`, baukosten: `Wohnen ${pkt(st.bau)} €/m² · Garage ${pkt(st.garageEur)} €/m² (inkl. USt) · Baukosten ${pkt(V.K.bk)} €${V.K.f > 1 ? '' : ' netto'}, mit Nebenkosten ${pkt(V.K.en)} € (Errichtung).`,
    finanz: V.b1 > 0 || V.b2 > 0 ? `Kreditkosten Grundstück ${pkt(V.f1)} € + Bau ${pkt(V.f2)} €, vom Grundwert abgezogen.` : 'Ohne Kredit gerechnet: keine Finanzierungskosten. Wer finanziert, trägt Kaufpreis und Baubetrag ein.', gewinn: V.ohneGewinn ? 'Selbst vermieten: ohne Bauträgergewinn' + (V.halten && V.halten.ekRendite != null ? ' · Rendite auf ' + (V.halten.rk > 0 ? 'Eigenkapital ' : 'das eingesetzte Geld ') + pz(V.halten.ekRendite) + ' % – nicht direkt vergleichbar.' : '.') : `Bauträgergewinn ${pz(V.g)} % auf die Gesamtinvestition = ${pkt(V.gewinn)} €.`,
    grundwert: `Ertrag minus alle Kosten minus Gewinn = was das Grundstück wert ist. Gesamtinvestition (GIK) ${V.fehl ? 'bei Grundwert 0 ' : ''}${pkt(V.gik)} €${V.fehl ? ' · Fehlbetrag ' + pkt(V.fehl) + ' €' : ''}.${!V.fehl && st.grundFl > 0 ? ' Je m² Grund: ' + pkt(V.grundwert) + ' € ÷ ' + pkt(st.grundFl) + ' m² Grundstücksfläche laut Grundbuch = rund ' + pkt(V.grundwert / st.grundFl) + ' €.' : ''}` } : {};
  const reihe = (id, titel, wertT, innen, auf) => `<div class="qd-s${auf ? ' auf' : ''}" data-s="${id}"><button type="button" class="qd-sk" aria-expanded="${!!auf}"><span class="qd-st">${titel}</span><span class="qd-sw">${wertT}</span><span class="qd-sz" aria-hidden="true">${auf ? '−' : '+'}</span></button><div class="qd-sd"${auf ? '' : ' hidden'}>${innen}</div></div>`;
  const schritt = ([id, titel]) => { const L = r.Z.filter(x => schrittVon(x) === id && meine(x)), G = [...new Set(L.map(x => x.g))].sort((a, b) => a - b);
    return reihe(id, titel, WERT[id] || '', `<p class="qd-satz">${SATZ[id] || ''}</p>${EIN[id].length ? `<div class="qm-ein">${EIN[id].map(ein).join('')}</div>` : ''}${id === 'finanz' && V ? finanzFelder(st, V) : ''}${G.map(g => `<h4>${g} ${TITEL[g]}</h4><table>${L.filter(x => x.g === g).map(zeile).join('')}</table>${g === 3 ? skizzen : ''}`).join('')}`, offen.has(id)); };
  const best9 = r.w.bestimmungen && r.w.bestimmungen.length ? reihe('bestimmungen', `Allgemeine Bestimmungen des Plandokuments${r.w.pdNr ? ' ' + esc(r.w.pdNr) : ''}`, r.w.bestimmungen.length + ' Punkte', `<p class="qd-satz">Textteil des Plandokuments: gilt je Teil, soweit er zutrifft.</p><table>${r.w.bestimmungen.map(x => `<tr><td><b>${esc(x.nr)}</b> ${esc(x.text)}</td><td>${x.gilt.map(g => (x.gilt.length > 1 ? esc(g.teil) + ': ' : '') + (g.gilt ? 'gilt hier' : 'gilt hier nicht') + (g.grund ? ' – ' + esc(g.grund) : '')).join('<br>')}</td><td class="qm-r">R206</td></tr>`).join('')}</table>`, offen.has('bestimmungen')) : '';
  const annN = r.gelb.length + restH.length, ann = annN ? reihe('annahmen', 'Annahmen und offene Punkte', String(annN), `${r.gelb.length ? `<p class="qm-gelb"><b>Wird geprüft / Annahmen:</b> ${r.gelb.map(esc).join(' · ')}</p>` : ''}${restH.length ? `<p class="qm-gelb"><b>Vorläufig:</b> ${restH.join(' · ')}</p>` : ''}`, offen.has('annahmen')) : '';
  const unten = `${kopf}<div class="qd-schritte">${SCHRITT.map(schritt).join('')}</div>${V ? `<p class="qd-fuss" data-ampel="${amp}">Grundwert ${gw(V)} · ${ampT.toLowerCase()}</p>` : ''}${best9 || ann ? `<div class="qd-schritte qd-neben">${best9}${ann}</div>` : ''}
<p class="qm-q">Richtwert nach Residualwertverfahren · Bauordnung für Wien · keine Rechts- oder Anlageberatung. Preise: EHL Wohnungsmarktbericht 2025 (Bezirk), Stellplatz-Miete: Median aus Angebotsmieten. Gesetzeswerte: Gesetzbuch, Stand ${esc(st.gbStand || '')}.</p></div>`;
  return { oben, unten };
}
export function html(r, st, ui, hinweise) { const t = htmlTeile(r, st, ui, hinweise); return t.oben + t.unten; }
/* Skizze Gebäudehöhe aus den Rechnerwerten (Schnitt quer zur Straße, Straße links): Geschoße R112, DG R182, Umriss 45° ab GH (R113/GB-11) */
export function schnitt(r, reg) {   // R196: je Flügel/Baukörper; ohne Angabe der erste Straßenflügel
  const g = reg || (r.Rg && (r.Rg.find(x => !x.f.hof) || r.Rg[0])); if (!r.ok || !g) return '';
  const P = r.P, T = g.f.tiefe || (g.y1 - g.y0), kg = P.kgTiefe, top = Math.max(g.dMax, g.ghH) + 1.2, k = 330 / (top + kg + 0.6), bw = Math.min(T * k * 1.5, 250), kx = bw / T, x0 = 150, W = 640, y = h => 14 + (top - h) * k, m = v => v.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const rect = (xa, xb, ha, hb, c) => `<rect x="${xa.toFixed(1)}" y="${y(hb).toFixed(1)}" width="${(xb - xa).toFixed(1)}" height="${((hb - ha) * k).toFixed(1)}" fill="${c}" stroke="#03203D"/>`, txt = (x, h, t, o = '') => `<text x="${x.toFixed(1)}" y="${(y(h) + 4).toFixed(1)}" ${o}>${t}</text>`;
  let o = `<svg viewBox="0 0 ${W} ${(y(-kg) + 30).toFixed(0)}" class="qm-schnitt" role="img" aria-label="Skizze Gebäudehöhe" font-family="sans-serif" font-size="10.5">`;
  o += `<line x1="20" y1="${y(0)}" x2="${x0}" y2="${y(0)}" stroke="#03203D" stroke-width="1.5"/>` + txt(22, 0.35, 'Gehsteig ±0,00') + rect(x0, x0 + bw + 90, -kg, 0, '#d8cdb8') + txt(x0 + 6, -kg / 2, 'KG / Garage · FOK −' + m(kg)) + `<rect x="${x0 + bw}" y="${y(0) - 5}" width="90" height="5" fill="#6aa86a"/>` + txt(x0 + bw + 6, -0.9, 'Garten', 'fill="#2f6b2f"');
  for (let L = 0; L < g.nV; L++) { const a = L ? g.eg + (L - 1) * P.geschoss : 0, b = L ? a + P.geschoss : g.eg; o += rect(x0, x0 + bw, a, b, '#fff') + txt(x0 + 6, (a + b) / 2, (L ? L + '. Stock' : g.f.gv ? 'EG Geschäft' : 'EG') + ' · Raum ' + m(b - a - 0.4) + ' + Decke 0,40') + txt(x0 + bw + 100, a, 'FOK ' + m(a)); }
  g.tops.forEach((t, i) => { const a = g.decke + i * P.dgGeschoss, rs = Math.max(0, t - g.ghS) * kx, rh = Math.max(0, t - g.ghH) * kx, letzt = i === g.tops.length - 1; if (bw - rs - rh <= 0) return;
    o += rect(x0 + rs, x0 + bw - rh, a, t, '#EFE6D6') + txt(x0 + rs + 6, (a + t) / 2, (i + 1) + '. DG · Raum 2,50 + ' + (letzt ? 'Dach ' + m(t - a - 2.5) : 'Decke ' + m(t - a - 2.5))) + txt(x0 + bw + 100, a, 'FOK ' + m(a)); });
  const first = g.tops.length ? g.tops[g.tops.length - 1] : g.decke, d45 = (g.dMax - g.ghS) * kx, h45 = (g.dMax - g.ghH) * kx;
  o += `<polyline points="${x0},${y(g.ghS)} ${x0 + Math.min(d45, bw)},${y(g.ghS + Math.min(d45, bw) / kx)} ${Math.max(x0 + bw - Math.max(h45, 0), x0)},${y(g.dMax)} ${x0 + bw},${y(Math.min(g.ghH, g.dMax))}" fill="none" stroke="#EB2F33" stroke-dasharray="5 3"/>`;
  o += `<line x1="${x0 - 60}" y1="${y(g.ghS)}" x2="${x0 + 14}" y2="${y(g.ghS)}" stroke="#EB2F33"/>` + txt(20, g.ghS, 'GH Straße ' + m(g.ghS), 'fill="#EB2F33"') + `<line x1="${x0 + bw - 14}" y1="${y(g.ghH)}" x2="${x0 + bw + 185}" y2="${y(g.ghH)}" stroke="#EB2F33" stroke-dasharray="2 3"/>` + txt(x0 + bw + 190, g.ghH, 'GH Hof ' + m(g.ghH), 'fill="#EB2F33"') + txt(20, g.dMax, 'Dach max ' + m(g.dMax), 'fill="#EB2F33"') + txt(x0 + bw + 190, first, 'Oberkante ' + m(first));
  o += `<text x="${x0}" y="${(y(-kg) + 18).toFixed(0)}">Straße · Trakttiefe ${m(T)} m</text><text x="${x0 + bw + 6}" y="${(y(-kg) + 18).toFixed(0)}">Hof</text></svg>`;
  return o + '<p class="qm-q">Geschoß 2,50 + Decke 0,40 (R112) · Dachgeschoß 2,50 + 0,40, oberstes + 0,60 (R182) · rote Linie = Umriss 45° ab der Gebäudehöhe bis Dach max (R113) · FOK = Fußbodenoberkante über Gehsteig · Breite nicht maßstäblich.</p>';
}
/* Neu zeichnen erst, wenn das Feld verlassen und die Maustaste/der Finger wieder oben ist – sonst gehen Fokus (Tab) und Klick auf einen Knopf verloren */
let zeiger = false; if (typeof document !== 'undefined') { document.addEventListener('pointerdown', () => { zeiger = true; }, true); ['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { zeiger = false; }, true)); }
const spaeter = f => { const lauf = () => zeiger ? setTimeout(lauf, 30) : setTimeout(f, 0); setTimeout(lauf, 0); };
export function zeige(box, E, hinweise, D, opt = {}) {
  const st = { ...FIN0(), gewinn: null, bau: STD.bau, garageEur: STD.garageEur, preisVerkauf: null, preisMiete: null, rendite: STD.rendite, weg: E.weg || STD.weg, gbStand: D && D.gb ? D.gb.stand : '', grundFl: opt.grundFl != null ? opt.grundFl : E.grundbuch != null ? E.grundbuch : null };   // grundFl = Grundstücksfläche laut Grundbuch, nur für die Anzeige „€ je m² Grundstück“
  const PCT = ['ekAnkauf', 'ekBau', 'zinsAnkauf', 'zinsBau', 'gewinn', 'rendite'], NICHT_NEG = ['betragGrund', 'betragBau', 'ekAnkauf', 'ekBau', 'ekAnkaufEur', 'ekBauEur', 'zinsAnkauf', 'zinsBau', 'moAnkauf', 'moBau'];
  const ui = { v: null, offen: new Set(['finanz']),   /* R257: Felder der Finanzierung immer sichtbar */ ohneSkizze: !!opt.ohneSkizze }, oben = opt.oben || null; let r = null;   // R210: gewählte Verwertung + offene Zeilen bleiben über jede Neuberechnung
  const fehler = t => { if (oben) oben.textContent = ''; box.innerHTML = '<div class="qm"><p class="qm-rot">Rechnung nicht möglich: ' + esc(t) + '</p></div>'; };
  function zeichne() { const t = htmlTeile(r, st, ui, hinweise); if (oben) { oben.innerHTML = t.oben; box.innerHTML = t.unten; } else box.innerHTML = t.oben + t.unten;
    const wo = oben ? [oben, box] : [box];
    wo.forEach(w => w.querySelectorAll('.qd-weg').forEach(b => b.addEventListener('click', () => { if (ui.v === b.dataset.v) return; ui.v = b.dataset.v; zeichne(); const n = (oben || box).querySelector('.qd-weg.an'); if (n) n.focus({ preventScroll: true }); })));   // Klick wechselt große Zahl, Untertitel und „So rechnen wir.“
    box.querySelectorAll('.qd-sk').forEach(b => b.addEventListener('click', () => { const s = b.parentElement, auf = !s.classList.contains('auf'), id = s.dataset.s; s.classList.toggle('auf', auf); b.setAttribute('aria-expanded', auf); s.querySelector('.qd-sd').hidden = !auf; s.querySelector('.qd-sz').textContent = auf ? '−' : '+'; if (auf) ui.offen.add(id); else ui.offen.delete(id); }));
    box.querySelectorAll('[data-k]').forEach(x => x.addEventListener('change', () => { const k = x.dataset.k, v = zahl(x.value); if ((v == null && k !== 'gewinn') || (NICHT_NEG.includes(k) && v < 0) || (/^ek(Ankauf|Bau)$/.test(k) && v > 100)) { x.classList.add('qm-fehler'); return; }
      if (/^ek.*Eur$/.test(k)) st[k.slice(0, -3)] = { eur: v }; else st[k] = v == null ? null : PCT.includes(k) ? v / 100 : v;
      spaeter(() => { const a = document.activeElement, kA = a && box.contains(a) && a.dataset.k; render(); const n = kA && box.querySelector(`[data-k="${kA}"]`); if (n) { n.focus({ preventScroll: true }); n.select(); } }); }));
    box.querySelectorAll('[data-fin]').forEach(b => b.addEventListener('click', () => { const w = b.dataset.fin; if (w === 'bau') { render(); st.betragBau = Math.round(wegVon(r, ui).K.en); } else Object.assign(st, FIN0()); render(); const n = box.querySelector(`[data-fin="${w}"]`); if (n) n.focus({ preventScroll: true }); }));   // R257
    if (opt.nach) opt.nach(r, ui); }
  function render() {
    try { r = rechne({ ...E, weg: st.weg }, D, { betragGrund: st.betragGrund, betragBau: st.betragBau, zinsAnkauf: st.zinsAnkauf, zinsBau: st.zinsBau, ekAnkauf: st.ekAnkauf, ekBau: st.ekBau, moAnkauf: st.moAnkauf, moBau: st.moBau, gewinn: st.gewinn, rendite: st.rendite, preisVerkauf: st.preisVerkauf, preisMiete: st.preisMiete, P: { bau: st.bau, garageEur: st.garageEur } }); }
    catch (e) { fehler(e.message); return; }
    if (r.ok && st.preisVerkauf == null) { st.preisVerkauf = r.w.preisVerkauf; st.preisMiete = r.w.preisMiete; }
    zeichne();
  }
  render();
}
