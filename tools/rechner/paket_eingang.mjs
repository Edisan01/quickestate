/* Eingang des Rechners aus einem paket.json (rechner_eingabe + Teile) und der Teil-Klasse der Zuordnung (trakt, g, g_bb1, ht_…).
   Nur allgemeine Felder, keine adressbezogenen Werte. */
const W = x => x && typeof x === 'object' && 'wert' in x ? x.wert : x, RZ = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 }, KLEIN = 10;
const DECKE_M = 0.40;   // R112: Wohngeschoß 2,50 licht + 0,40 Decke → EG Fußboden–Fußboden = Mindest-Raumhöhe + Decke (PLAN-3)
export function ausPaket(p, klass, zus = {}, BKMAX = {}, teilZus = []) {   // BKMAX = Höchstmaße aus GB-06 (vom Aufrufer), nur zum Erkennen einer Planhöhe; teilZus je Teil aus der Zuordnung (PLAN-3: egRaum, dachM)
  const re = p.rechner_eingabe, gs = p.grundstueck, E = { bauplatz: W(re.bauplatz_m2), abtretung: W(re.abtretung_m2) || 0, lage: re.lage, zone: W(re.stellplatz_zone) || null, umfang: W(gs.umfang_m), rampeMax: Math.max(W(gs.breite_m) || 0, W(gs.laenge_m) || 0),
    schutzzone: W(re.schutzzone) === 'ja', wohnzone: W(re.wohnzone) === 'ja', bausperre: !['keine', null, undefined].includes(W(re.bausperre)), fluegel: [], hof: { g: 0, gBB: 0, hoftrakt: [] }, dach: {}, p754Eingeschraenkt: !!(re.typ && re.typ.p75_4_eingeschraenkt), ...zus };
  { const zz = [...new Set((re.teile || []).map(t => W(t.stellplatz_zone)).filter(x => typeof x === 'number'))].sort(), dk = W(((gs.zonen || {}).stellplatz_pct)); if (zz.length > 1) E.zonen = zz; if (typeof dk === 'number' && dk < 100) E.zoneOhne = Math.round((100 - dk) * 10) / 1000; }   // R134 (GB-46): mehrere echte Zonen → Mittelwert; Fläche ohne Zonen-Layer nur als Anteil für den Hinweis (FIX12, M35)
  const fr = Object.fromEntries((re.fronten || []).map(f => [W(f.strasse), { laenge: W(f.laenge_m), sb: W(f.strassenbreite_m) }])), tr = [], GG = [], pz = [];
  re.teile.forEach((t, i) => { const k = klass[i], pt = p.teile[i] || {}, m2 = W(t.flaeche_m2) || 0, bk = RZ[W(t.bauklasse)] || null, h = W(t.hoehe_m), txt = pt.text_plan || '';
    const basis = { bk, planhoehe: h != null && bk && h !== BKMAX[bk] ? h : null, gv: /GV/.test(txt), schutzzone: W(t.schutzzone) === 'ja', egOhneWohnung: !!(t.erdgeschoss_keine_wohnung || t.erdgeschoss_strassenseitig), bauweise: W(t.bauweise) || null, vorbau: 'erlaubt' };
    const tz = teilZus[i] || {}; if (tz.egRaum) { basis.egMin = Math.round((tz.egRaum + DECKE_M) * 100) / 100; basis.egMinQuelle = tz.egRaumQuelle || null; } if (tz.dachM != null) { basis.dachM = tz.dachM; basis.dachMQuelle = tz.dachQuelle || null; } if (tz.egOhneWohnung) { basis.egOhneWohnung = true; if ((tz.egOhneFronten || []).length) basis.egFronten = tz.egOhneFronten; } if (tz.geschMax) basis.geschMax = tz.geschMax;   /* R231: Geschoß-Höchstzahl laut Plan */ if (tz.nutzung) basis.nutzung = tz.nutzung;   /* R232 (2): Nutzungs-BB des Teils */ if (tz.balkonVerbot) { E.hof.balkonVerbot = tz.balkonVerbot; E.vorbautenVerbot = tz.balkonVerbot; } if (tz.staffelVerbot) E.staffelVerbot = tz.staffelVerbot; if (tz.flachdach) E.flachdachBB = tz.flachdach;   /* 17.12. A16: BB des Trakts – keine Vorbauten (Balkone), Staffelung unzulässig, Flachdach */   /* TAG-1612: BB an der Fluchtlinie – EG straßenseitig keine Wohnungsfenster → R124 */ if (tz.oedgM2) E.oedgEG = Math.round(((E.oedgEG || 0) + tz.oedgM2) * 10) / 10;   /* R229 (1): öffentlicher Durchgang im EG – keine Nutzfläche */   // PLAN-3: Wortlaut des Plandokuments je Teil
    if (k === 'trakt' || k === 'trakt_umgedeutet') { if (!bk || ['G', null, undefined].includes(W(t.widmung))) return; tr.push({ t, pt, basis, m2 }); (pt.fluegel || []).forEach(f => { const z = f.planzahl_m; if (z && z.ampel === 'gruen' && z.wert) pz.push(z.wert); }); }
    else if (k && k.startsWith('ht_')) { const beb = t.bebaubar_max_m2 != null ? t.bebaubar_max_m2 : m2, b = W(pt.breite_m) || Math.sqrt(m2), l = W(pt.laenge_m) || Math.sqrt(m2), s = Math.sqrt(beb / (b * l || 1));
      E.hof.hoftrakt.push({ bk: bk || 1, gv: basis.gv, prozent: ['keine', null, undefined].includes(W(t.prozent)) ? null : W(t.prozent), flaeche: beb });
      if (beb > 0) E.fluegel.push({ ...basis, name: t.name, hof: true, frei: true, front: b * s, tiefe: l * s, bk: bk || 1 }); }
    else if (k === 'g') { E.hof.g += m2; GG.push(pt); } else if (k === 'g_bb1') { E.hof.gBB += m2; GG.push(pt); }
    else if (/^g_frei\d+$/.test(k || '')) { const a = Math.min(100, +k.slice(6)) / 100; E.hof.gBB += m2 * a; E.hof.g += m2 * (1 - a); GG.push(pt); }   // PLAN-3: BB „auf zumindest p % des Bauplatzteils ober- und unterirdisch untersagt“ → p % nicht unterbaubar
    else if (k === 'hof_unklar') E.hof.unklar = true; });
  E.eckModell = null; E.trakte = tr.length; E.trakt = tr.reduce((a, x) => a + x.m2, 0);
  const fl0 = tr.length === 1 ? (tr[0].pt.fluegel || []).filter(f => !f.stirnseite) : [], zwei = re.lage === 'Ecke' && fl0.length === 2 && W(fl0[0].strasse) !== W(fl0[1].strasse) && fl0.every(f => W(f.front_m) && (W(f.planzahl_m) || W(f.tiefe_leser_m)));
  const aus75 = (f, q) => { if (!q) return f; if (q.grund && q.gilt !== true) f.sbGrund = q.grund;   /* R221/R225: der Grund, warum die Straßenbreite die Höhe nicht begrenzt (oder fehlt), kommt wörtlich aus dem Paket – nie pauschal „4a“ */ if (q.gilt === false) f.abs4a = true; else { f.sb = q.strassenbreite_m || null; const g = RZ[q.bk_rechnung]; if (g && g !== f.bk) f.bkGegenueber = g; if (q.einschraenkung === false && q.gh_max == null) f.abs4a = true; } return f; };
  E.eckModell = re.lage !== 'Ecke' ? 'keine Ecke' : zwei ? 'L (2 Flügel)' : 'Flügel laut Paket'; if (zwei) fl0.forEach((f, j) => E.fluegel.push(aus75({ ...tr[0].basis, name: W(f.strasse) || (tr[0].t.name || 'Trakt') + ' Flügel ' + (j + 1), front: W(f.front_m), tiefe: W(f.planzahl_m) || W(f.tiefe_leser_m), hofseite: W(f.hofseite_m) }, f.p75_4)));
  else tr.forEach(({ t, pt, basis, m2 }) => { const L = (t.fluegel || []).filter(f => f.grundflaeche_m2 > 0);
    if (!L.length) { const T = W((t.trakttiefe_m || [])[0]) || Math.sqrt(m2); E.fluegel.push({ ...basis, name: t.name, front: m2 / T, tiefe: T, sb: null }); return; }
    L.forEach(f => { const T = f.trakttiefe_m || Math.sqrt(f.grundflaeche_m2), q = (pt.fluegel || []).find(x => W(x.strasse) === f.strasse);
      E.fluegel.push(aus75({ ...basis, name: f.name.replace(/^.*· /, ''), front: f.grundflaeche_m2 / T, tiefe: T, ghFix: f.max_gebaeudehoehe_m, eckAbschnitt: f.art === 'eck', hofseite: f.art === 'fluegel' && q ? W(q.hofseite_m) : null }, f.art === 'fluegel' && q ? q.p75_4 : null)); }); });
  { const strn = f => ((/ an (.+?) \(/.exec(f.name) || [])[1] || f.name.replace(/^Flügel /, '')), alle = new Set((re.fronten || []).map(f => W(f.strasse)).filter(Boolean));   // R124: Linien-BB nur an ihrer Front; Flügel ohne Straßennamen bleibt beschränkt
    const an = E.fluegel.filter(f => f.egFronten && f.egFronten.includes(strn(f))).length;   // kein Flügel trägt den Namen dieser Front → Einschränkung bleibt für alle
    E.fluegel.forEach(f => { if (!f.egFronten) return; const n = strn(f); if (an && alle.has(n) && !f.egFronten.includes(n)) f.egOhneWohnung = false; delete f.egFronten; }); }
  const dq = tr.flatMap(x => x.t.fluegel || []).find(f => f.dach_m != null);
  if (dq) E.dach = { wert: dq.dach_m, quelle: dq.dach_quelle, flachdach: /Flachdach/.test(dq.dachform || '') };
  if (GG.length) { const mitte = re.lage === 'Mitte', d1 = mitte ? Math.max(...GG.map(g => W(g.laenge_m) || 0)) : Math.max(...GG.map(g => Math.min(W(g.laenge_m) || 99, W(g.breite_m) || 99)));
    const d2 = mitte && pz.length ? Math.round((W(gs.laenge_m) - Math.max(...pz)) * 100) / 100 : null, v = [d1, d2].filter(x => x != null), alle = v.every(x => x < 5), eins = v.some(x => x < 5);
    E.hof.tiefe = eins && !alle ? (d2 != null ? d2 : d1) : Math.max(...v); if (mitte) E.hof.hintereGrenze = Math.round(Math.min(...v) * 100) / 100; }
  return E;
}
export const klassen = z => z.teile.map(s => (s.match(/→ (\w+) \(/) || [])[1]);
/* R202 Anzeige je Teil vollständig: aus dem Paket je Teil der volle Planinhalt (Plantext mit Widmung · Bauklasse · Höhe m · Bauweise, %-Angabe, BB, Fläche; beim Trakt die Trakttiefe je Front).
   Nur für die Anzeige – gerechnet wird weiter mit E (ausPaket). Jeder Teil einzeln, nie zusammengefasst. */
export function teileAnzeige(p) {
  return (p.teile || []).map(t => { const pr = String(W(t.prozent) || ''), pz = (pr.match(/\[?\s*\d+\s*%\s*\]?/) || [])[0] || null, bb = W(t.bb), fl = t.fluegel || [];
    const o = { name: W(t.name), rolle: W(t.rolle), text: W(t.text_plan) || null, m2: W(t.m2), ampel: W(t.ampel) || null };
    if (W(t.bk)) o.bk = W(t.bk); if (/\d/.test(String(W(t.hoehe_plan) || '')) && W(t.hoehe_m) != null) o.hoehe = W(t.hoehe_m);   // R204: Höhe in m steht im Plantext
    if (o.ampel !== 'gruen' && W(t.ampel_grund)) o.grund = W(t.ampel_grund);
    /* R203 (Eduard 30.11. 20:21) + R110: Vektor-Plan = amtlich; m² aus Koordinaten = erkannt. „m² ohne 2. Beleg …“ (Stadt-Daten nur Kontrolle) ist kein Ampel-Grund, sondern Hinweis.
       R218 (Eduard 13.12.2026 21:36): die Ampel entsteht NUR hier. Ebenfalls grün mit Hinweis: Straßengrund/Abtretung, Hof ohne Zeichen = G geerbt (R18/R24), Widmung ohne Bauklasse, Trakttiefe Planzahl ↔ Koordinaten abweichend.
       R219 (Eduard 13.12.2026 21:36): Trakttiefe ohne Planzahl, aus der Vektor-Linie gemessen = amtlich → grün mit Hinweis „aus Planlinie gemessen“ (ersetzt R191-Gelb für den Vektor-Weg).
       Bleibt kein anderer Grund, ist der Teil grün. Jeder andere Grund bleibt gelb. */
    if (o.grund) { const HIN = [/^m² ohne 2\. Beleg/, /^Straßengrund: nur gemessen/, /^G geerbt/, /^Widmung ohne Bauklasse/, /^Trakttiefe .*Planzahl ↔ Koordinaten/, /^Trakttiefe .* nur gemessen/, /^Trakttiefe .*an der Maßzahl bestätigt/, /^Hinweis: Σ Teile .*Kataster -/], istHin = g => HIN.some(r => r.test(g));
      const teil = String(o.grund).split(/;\s*/).filter(g => g && !/^Kataster ↔ Grundbuch/.test(g)),   // R111: kein Grundbuch-Vergleich (R75 erledigt) · R60: Σ Teile unter Kataster = Hinweis; darüber = Überlappung (R55) bleibt gelb
        hin = teil.filter(istHin).map(g => g.replace(/^(Trakttiefe .*) nur gemessen/, '$1 aus Planlinie gemessen')), rest = teil.filter(g => !istHin(g));
      if (hin.length || !rest.length) { if (hin.length) o.hinweis = hin.join('; '); if (rest.length) o.grund = rest.join('; '); else { delete o.grund; if (o.ampel === 'gelb') o.ampel = 'gruen'; } } }
    if (W(t.stadt_code_unter_teil) || W(t.m2_stadt) != null) o.stadt = { code: W(t.stadt_code_unter_teil) || null, m2: W(t.m2_stadt) != null ? W(t.m2_stadt) : null };   // R203: Stadt-Daten nur Kontrolle
    if (Array.isArray(t.allg_bestimmungen) && t.allg_bestimmungen.length) o._ab = t.allg_bestimmungen.map(a => ({ nr: a.nr, gilt: !!a.gilt, grund: a.grund || '' }));   // R206: allgemeine Bestimmungen des Textteils je Teil
    if (Array.isArray(t._ringe) && t._ringe.length) { o._ringe31256 = t._ringe; if (Array.isArray(t._loecher)) o._loecher31256 = t._loecher; }   // Umriss des Teils im Plan (EPSG:31256) – vektor_bauen rechnet in Länge/Breite um
    if (pz) { o.proz = pz.replace(/\s+/g, ' ').trim(); if (t.bebaubar_max_m2 != null) o.bebMax = W(t.bebaubar_max_m2); }
    if (Array.isArray(bb) && bb.length) o.bb = bb.map(b => b.nr).filter(Boolean);
    if (o.rolle === 'Trakt') o.tiefe = fl.map(f => { const z = f.planzahl_m, plan = z && W(z) && z.ampel === 'gruen'; return { strasse: W(f.strasse) || null, m: plan ? W(z) : W(f.tiefe_senkrecht_m), plan: !!plan }; }).filter(x => x.m != null);
    return o; });
}
/* R258: Straßenbreite je Front aus dem Paket (fronten75, tools/paket/breite75.py). Schreibt je Teil `front` (Anzeige) und berichtigt E.fluegel (Rechnung).
   front: { s Straße, b Breite, q P Planzahl | S schwarze Planzahl | F Fluchtlinie | K Kataster | U mindestens, ab Abstand § 75 Abs. 4b, h Höhe, ein 1/0, og Grund wenn offen, frei Grund wenn § 75 Abs. 4 nicht gilt } */
const kurz = g => /Schutzzone/.test(g) ? 'Schutzzone' : /4a/.test(g) ? 'gegenüber nicht bebaubar' : g;
export function strasse75(E, teile, F75) {
  if (!Array.isArray(F75) || !F75.length) return { offen: false, geaendert: [] };
  const je = new Map(), schl = e => e.teil + '|' + (e.strasse || '');
  for (const e of F75) { const a = je.get(schl(e)), rang = x => x.gilt == null ? -1 : x.h == null ? 1e9 : x.h; if (!a || rang(e) < rang(a) || (rang(e) === rang(a) && (e.laenge || 0) > (a.laenge || 0))) je.set(schl(e), e); }   // mehrere Stücke derselben Straße: das strengste zählt
  for (const t of teile) { const L = [...je.values()].filter(e => e.teil === t.name); if (!L.length) continue;
    t.front = L.map(e => { const o = { s: e.strasse || null }; if (e.m != null) o.b = e.m; if (e.q) o.q = e.q; if (e.ab) o.ab = e.ab; if (e.h != null) o.h = e.h; if (e.gilt === true) o.ein = e.ein ? 1 : 0; else if (e.gilt === false) o.frei = kurz(e.grund); else o.og = e.grund; return o; }); }
  const geaendert = [], offen = [...je.values()].filter(e => e.gilt == null);
  const setz = (f, k, v) => { const a = f[k] == null ? null : f[k]; if (v == null ? a != null : a !== v) { geaendert.push([f.name, k, a, v]); if (v == null) delete f[k]; else f[k] = v; } };
  const trakte = teile.filter(t => t.rolle === 'Trakt').map(t => t.name), strn = n => (/Höhe von (.+?)\)/.exec(n) || [])[1] || n.replace(/^Flügel /, '');
  for (const f of (E.fluegel || [])) { if (f.hof) { const e = [...je.values()].find(x => x.teil === f.name && x.ein); if (e && !E.rechnetNicht) E.rechnetNicht = 'Höhe an der Straße eingeschränkt (§ 75 Abs. 4) – für diesen Teil noch nicht gerechnet'; continue; }
    const n = strn(f.name), L = [...je.values()].filter(e => trakte.includes(e.teil)), e = L.find(x => x.strasse === n) || (trakte.includes(f.name) ? L.filter(x => x.teil === f.name).sort((a, b) => f.sb ? Math.abs((a.m || 0) - f.sb) - Math.abs((b.m || 0) - f.sb) || (b.laenge || 0) - (a.laenge || 0) : (b.laenge || 0) - (a.laenge || 0))[0] : null);   // Trakt mit einem Flügel: dieselbe Front wie bisher (nächste Breite), sonst die längste
    if (!e || e.gilt == null) continue; const eck = /^Eck-Abschnitt/.test(f.name);
    const ohne75 = g => { setz(f, 'sbGrund', g); setz(f, 'sb', null); ['sbQ', 'sbAb', 'bkGegenueber'].forEach(k => delete f[k]); f.abs4a = true; if (f.ghFix != null) setz(f, 'ghFix', e.h); };   // § 75 Abs. 4 schränkt hier nicht ein
    if (e.gilt === false) { if (!eck && !f.schutzzone && /Abs\. 4a/.test(e.grund || '')) ohne75(e.grund); continue; }
    if (e.q === 'U') { if (!eck) ohne75('Straße breiter als ' + String(Math.floor(e.m)).replace('.', ',') + ' m → keine Einschränkung nach § 75 Abs. 4'); continue; }
    if (f.ghFix != null) setz(f, 'ghFix', e.h);
    if (eck) continue;
    delete f.sbGrund; delete f.abs4a; setz(f, 'sb', e.m); ['sbQ', 'sbAb', 'bkGegenueber'].forEach(k => delete f[k]);
    const g = RZ[e.bkR]; if (g && g !== f.bk) f.bkGegenueber = g; if (e.q !== 'P') f.sbQ = e.q; if (e.ab) f.sbAb = e.ab; }
  if (offen.length && !E.rechnetNicht) E.rechnetNicht = 'Straßenbreite nicht sicher (' + [...new Set(offen.map(e => e.strasse || 'Straße ohne Namen'))].join(', ') + ') → erlaubte Höhe nach § 75 Abs. 4 offen';
  return { offen: offen.length > 0, geaendert };
}
