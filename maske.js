/* Maske Typ L50 für jede Adresse (Eduard 29.11.): Rechnung 1–10 wie Beispiel Hochstettergasse 4 / Kurs Leitermayergasse 50.
   Regeln: Regelwerk R129–R140, pruefschema.rechenwerte.kalkulation. Keine adressbezogenen Werte in diesem Code.
   Eingänge, die nicht aus dem geprüften Plan stammen, sind „vorläufig“ (gelb). */
const BKH = { 1: 9, 2: 12, 3: 16, 4: 21, 5: 26 }, Z754 = { 3: 3, 4: 4 };   // § 75 BO Höhe je Bauklasse · § 75(4) Zuschlag (bestätigt III/IV)
export const FIX = { eg: 0.74, og: 0.76, dg1: 0.74, dg2: 0.65, lift: 40, muell: 6, kiwa: 10, wand: 0.5, stuetzen: 5, liftKG: 20, stiege: 25, technik: 15,
  rad: 2.4, lasten: 4, stpl: 25, autolift: 100000, gruen: 200, bt: 0.05, bnk: 0.17, verm: 0.03, abloese: 16200, gewinn: 0.065, ekBau: 0.2,
  pfand: 1.3 * 0.012, bearb: 0.01, grest: 0.035, gb: 0.011, notar: 0.0125, makler: 0.03, ausfall: 0.10, rueckl: 1.12, afa: 0.015, kest: 0.25,
  mDG2: 20, mStep: 0.5, mEG: 17.5, mStpl: 80, abbruch: 25 };

export const bbWirkt = b => b.anteil > 0 && b.st === 'gruen' && (b.wk || []).some(w => /^keine_(unterirdischen_)?gebaeude$/.test(w.feld) && !w.bedingung);
export function geometrie(i) {   // i: grund, front, tiefe, sb, bk, umfang
  const trakt = Math.min(i.front * i.tiefe, i.grund), hof = Math.max(i.grund - trakt, 0);
  const bkH = BKH[i.bk] || null, z = Z754[i.bk], gh75 = i.sb && z ? i.sb + z : null;
  const gh = bkH ? (gh75 ? Math.min(bkH, gh75) : bkH) : null, ein = !!(gh75 && bkH && gh75 < bkH);
  const nv = gh ? Math.max(1, Math.floor(gh / 3)) : 0;   // EG + Obergeschoße à 3,00 m (2,60 + 0,40)
  return { trakt, hof, bkH, gh75, gh, ein, nv, ndg: 2 };
}

export function rechne(i) {   // i: grund, front, tiefe, sb, bk, umfang, weg, kp, mks ('', '1', '0'), ek, bko, z, mo, j2, tj, abm2, abh, abp, eg_gv
  const G = geometrie(i), F = i.front, n = [], erkT = G.ein ? 1.0 : 1.5;
  const erk = F >= 9 ? F / 3 * erkT : 0, bl = F > 6 ? Math.min(F * 0.5, F - 6) : 0, balk = bl * 2.5 * 0.5;
  const fl = (name, fak, e, b) => { const net = G.trakt * fak; n.push({ name, brutto: G.trakt, fak, net, erk: e, balk: b, m2: net + e + b, miet: net + e }); };
  fl('2.DG', FIX.dg2, 0, 0); fl('1.DG', FIX.dg1, 0, balk);
  for (let k = G.nv - 1; k >= 1; k--) fl(k + '.Stock', FIX.og, erk, balk);
  const weg = i.weg || 80; let wo = 0; n.forEach(r => { r.we = Math.max(1, Math.round(r.m2 / weg)); wo += r.we; });
  const nflA = n.reduce((a, r) => a + r.m2, 0), egN = G.trakt * FIX.eg, egRest = Math.max(egN - FIX.lift - FIX.muell - FIX.kiwa, 0);
  const we = wo + (egRest > 0 && !i.eg_gv ? 1 : 0), wnf = nflA + egRest, pf = Math.floor(wnf / 100);
  const fr = 2 * we, lr = Math.floor(fr / 10), fa = (fr - lr) * FIX.rad + lr * FIX.lasten;
  const bbAus = Math.min((i.bb && i.bb.liste || []).filter(bbWirkt).reduce((a, b) => a + b.anteil * i.grund, 0), G.hof);   // BB ohne (unterirdische) Gebäude: nicht unterbaubar
  const gBr = G.trakt + G.hof - bbAus, wand = (i.umfang || 0) * FIX.wand;
  const gn = Math.max(gBr - wand - FIX.stuetzen - FIX.liftKG - FIX.stiege - FIX.technik - fa, 0), sp = Math.floor(gn / FIX.stpl), abl = Math.max(pf - sp, 0);
  // 6 Ankauf
  const kp = i.kp || 0, mq = i.mks === '0' ? 0 : FIX.makler, mk = kp * mq, ge = kp * FIX.grest, gb = kp * FIX.gb, no = kp * FIX.notar;
  const sn = kp + mk + ge + gb + no, su = 0.2 * mk + 0.2 * no, sb = sn + su, ek = Math.min(i.ek || 0, sb), k1 = Math.max(sb - ek, 0);
  const mo = i.mo || 45, z = i.z ?? 0.0285, f1z = k1 * z * mo / 12, f1 = f1z + k1 * FIX.pfand + k1 * FIX.bearb;
  // 7 Herstellung
  const m3 = (i.abm2 || 0) * (i.abh || 0), ab = m3 * (i.abp ?? FIX.abbruch), bko = i.bko || 3000;
  const bw = ab + FIX.autolift + wnf * bko + gn * bko / 2, gd = G.hof * FIX.gruen, bk = bw + gd;
  const btk = bk * FIX.bt, bnk = bk * FIX.bnk, vm = bk * FIX.verm, as = abl * FIX.abloese, en = bk + btk + bnk + vm + as;
  const ekb = en * FIX.ekBau, k2 = en - ekb, j2 = i.j2 || 2, zi2 = k2 * z * j2 * 0.5, f2 = zi2 + k2 * FIX.pfand + k2 * FIX.bearb;
  const gik = sn + f1 + en + f2, gw = en * FIX.gewinn;
  // 8 Ertrag
  const er = n.map((r, k) => ({ name: r.name, m2: r.miet, eur: FIX.mDG2 - k * FIX.mStep }));
  if (egRest > 0) er.push({ name: i.eg_gv ? 'EG (Geschäft)' : 'EG (Garten)', m2: egRest, eur: FIX.mEG });
  er.push({ name: 'KG Stellplätze', m2: sp, eur: FIX.mStpl, stk: true });
  const mj = er.reduce((a, r) => a + r.m2 * r.eur * 12, 0), ma = mj * FIX.ausfall, rr = wnf * FIX.rueckl * 12, nm = mj - ma - rr;
  const ren = (gik + gw) ? nm / (gik + gw) : 0;
  // 9 Halten
  const rk = k1 + k2, zj = rk * z, ti = rk / (i.tj || 20), ka = zj + ti, af = en * FIX.afa, mg = nm - zj - af, ks = Math.max(mg, 0) * FIX.kest, mkS = nm - ks, dr = ka ? mkS / ka : 0;
  return { G, bbAus, n, erk, balk, nflA, egN, egRest, we, wnf, pf, fr, lr, fa, gBr, wand, gn, sp, abl, kp, mq, mk, ge, gb, no, sn, su, sb, ek, k1, mo, z, f1z, f1, m3, ab, bw, gd, bk, btk, bnk, vm, as, en, ekb, k2, j2, zi2, f2, gik, gw, er, mj, ma, rr, nm, ren, rk, zj, ti, ka, af, mg, ks, mkS, dr };
}

export function maxKp(i, ziel = 0.04) {   // Residualwert: höchster Kaufpreis, bei dem die Rendite noch das Ziel erreicht
  if (rechne({ ...i, kp: 0 }).ren < ziel) return -1;
  let lo = 0, hi = 1e8; for (let k = 0; k < 50; k++) { const m = Math.round((lo + hi) / 2); if (rechne({ ...i, kp: m }).ren >= ziel) lo = m; else hi = m; } return lo;
}

export function schnitt(r, tiefe) {   // 3 Skizze Gebäudehöhe: Schnitt quer zur Straße, Maße in m (Typ L50: Geschoß 2,60 + 0,40, DG 2,60 + 0,40, KG FOK −3,00)
  const G = r.G, nv = G.nv, gh = G.gh || nv * 3, T = Math.max(tiefe, 6), top = nv * 3 + 6.6, S = 300 / (top + 4), W = 520, x0 = 90, bw = Math.min(T * S * 1.6, 260), y = h => 20 + (top + 1 - h) * S;
  const fm = v => v.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let o = `<svg viewBox="0 0 ${W} ${y(-4) + 24}" style="width:100%;max-width:560px;font:11px sans-serif" role="img" aria-label="Schnitt Gebäudehöhe">`;
  o += `<line x1="0" y1="${y(0)}" x2="${x0}" y2="${y(0)}" stroke="#03203D" stroke-width="1.5"/><text x="2" y="${y(0) - 4}">Gehsteig ±0,00</text>`;
  o += `<rect x="${x0}" y="${y(0)}" width="${bw + 120}" height="${3 * S}" fill="#d8cdb8" stroke="#03203D"/><text x="${x0 + 6}" y="${y(-1.6)}">KG / Garage · FOK −3,00</text>`;
  o += `<rect x="${x0 + bw}" y="${y(0) - 6}" width="120" height="6" fill="#6aa86a"/><text x="${x0 + bw + 6}" y="${y(0) - 10}">Gründach Hof</text>`;
  const fl = ['EG'].concat(Array.from({ length: nv - 1 }, (_, k) => (k + 1) + '.Stock'));
  fl.forEach((n, k) => { o += `<rect x="${x0}" y="${y(k * 3 + 3)}" width="${bw}" height="${3 * S}" fill="#fff" stroke="#03203D"/><text x="${x0 + 6}" y="${y(k * 3 + 1.2)}">${n} · FOK ${fm(k * 3)}</text>`;
    if (k > 0) { o += `<rect x="${x0 + bw}" y="${y(k * 3) - 4}" width="${2.5 * S * 1.6}" height="4" fill="#639CC5"/>`; o += `<rect x="${x0 - 1 * S * 1.6}" y="${y(k * 3 + 3)}" width="${1 * S * 1.6}" height="${3 * S}" fill="#EFE6D6" stroke="#03203D" stroke-dasharray="3 2"/>`; } });
  const d1 = nv * 3, d2 = d1 + 3; const sl = (d2 + 3.6 - gh) * S; o += `<polygon points="${x0},${y(d1)} ${x0 + bw},${y(d1)} ${x0 + bw},${y(d2 + 3.6)} ${x0 + sl},${y(d2 + 3.6)} ${x0},${y(gh)}" fill="#fff" stroke="#03203D"/>`;
  o += `<line x1="${x0 + 20}" y1="${y(d2)}" x2="${x0 + bw}" y2="${y(d2)}" stroke="#03203D" stroke-dasharray="2 2"/><text x="${x0 + sl * 0.6 + 40}" y="${y(d1 + 1.2)}">1.DG · FOK ${fm(d1)}</text><text x="${x0 + 60}" y="${y(d2 + 1.2)}">2.DG · FOK ${fm(d2)}</text>`;
  o += `<rect x="${x0 + bw}" y="${y(d1) - 4}" width="${2.5 * S * 1.6}" height="4" fill="#639CC5"/>`;
  o += `<line x1="${x0 - 60}" y1="${y(gh)}" x2="${x0 + bw + 30}" y2="${y(gh)}" stroke="#EB2F33" stroke-dasharray="6 3"/><text x="2" y="${y(gh) - 4}" fill="#EB2F33">GH ${fm(gh)}</text>`;
  o += `<text x="${x0 + bw + 50}" y="${y(nv * 1.5)}">Balkone Hof (blau)</text><text x="2" y="${y(nv * 1.5)}">Erker Straße</text>`;
  o += `<text x="${x0}" y="${y(-4) + 16}">Straßentrakt ${fm(tiefe)} m</text><text x="${x0 + bw + 10}" y="${y(-4) + 16}">Hof</text></svg>`;
  return o + `<p style="margin:4px 0 0;font-size:12px">Geschoß 2,60 + Decke 0,40 · DG 2,60 + 0,40 unter 45°-Dach · KG 2,10 + Decke 0,90 · FOK = Fußbodenoberkante über Gehsteig · Skizze nicht maßstäblich in der Breite.</p>`;
}

/* ── Anzeige ─────────────────────────────────────────────────────────────── */
const e0 = v => Math.round(v).toLocaleString('de-AT'), d2 = v => v.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), pc = v => (v * 100).toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' %';
const num = s => { const v = parseFloat(String(s).replace(/\s/g, '').replace(/\./g, '').replace(',', '.')); return isNaN(v) ? 0 : v; };
const CSS = `.qm{font-size:14px;line-height:1.35;margin-top:14px}.qm h3{font:700 17px/1.2 inherit;margin:0 0 6px}.qm details{border-top:1px solid rgba(3,32,61,.15);padding:6px 0}
.qm summary{cursor:pointer;display:flex;justify-content:space-between;font-weight:600}.qm summary b{font-weight:700}.qm table{width:100%;border-collapse:collapse;margin:6px 0}.qm td,.qm th{padding:2px 4px;text-align:right;white-space:nowrap}
.qm td:first-child,.qm th:first-child{text-align:left;white-space:normal}.qm tr.s td{border-top:1px solid rgba(3,32,61,.3);font-weight:700}.qm .vl{background:#fff3b0}.qm select{width:auto!important}.qm input,.qm select{font:inherit;width:84px;padding:1px 4px;border:1px solid #c9a400;background:#fff3b0}
.qm .top{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;margin:8px 0}.qm .top div{background:#03203D;color:#EFE6D6;padding:8px;border-radius:6px}.qm .top b{display:block;font-size:18px}
.qm .hw{background:#fff3b0;padding:6px 8px;border-radius:4px;margin:6px 0}.qm .rot{color:#EB2F33}.qm .gr{color:#1b7a3a}`;

export function zeige(box, inp, hinweise) {
  if (!document.getElementById('qmCss')) { const s = document.createElement('style'); s.id = 'qmCss'; s.textContent = CSS; document.head.append(s); }
  const st = { weg: 80, kp: 0, mks: '', ek: 0, bko: 3000, z: 0.0285, mo: 45, j2: 2, tj: 20, abm2: 0, abh: 0, abp: FIX.abbruch, ziel: 0.04, ...inp };
  const ein = (id, v, w) => `<input data-k="${id}" value="${v}"${w ? ` style="width:${w}px"` : ''}>`;
  function render() {
    if (!st.tiefe) { box.innerHTML = `<div class="qm"><h3>Rechnung (Typ L50)</h3><div class="hw">Trakttiefe im Plan nicht gelesen – bitte eintragen: ${ein('tiefe', '', 60)} m · dann rechnet die Maske.</div></div>`; bind(); return; }
    const r = rechne(st), mx = maxKp(st, st.ziel), G = r.G, vl = ' class="vl"';
    const zl = (a, ...v) => `<tr><td>${a}</td>${v.map(x => `<td>${x}</td>`).join('')}</tr>`, sm = (a, ...v) => `<tr class="s"><td>${a}</td>${v.map(x => `<td>${x}</td>`).join('')}</tr>`;
    const sec = (nr, t, v, body) => `<details><summary><span>${nr} ${t}</span><b>${v}</b></summary>${body}</details>`;
    const nbu = (n, u) => [e0(n), e0(u), e0(n + u)];
    box.innerHTML = `<div class="qm"><h3>Rechnung – Typ L50 (vorläufig)</h3>
<div class="top"><div>Nutzfläche<b>${e0(r.wnf)} m²</b>${r.we} Wohnungen</div><div>Max. Kaufpreis (Ziel ${pc(st.ziel)})<b>${mx < 0 ? 'nicht erreichbar' : e0(mx) + ' €'}</b></div><div>Rendite<b class="${r.ren >= st.ziel ? '' : ''}">${pc(r.ren)}</b>auf GIK inkl. Gewinn</div><div>GIK + Gewinn<b>${e0(r.gik + r.gw)} €</b></div></div>
<div class="hw">Kaufpreis ${ein('kp', st.kp ? e0(st.kp) : '0', 110)} € · Ø Wohnung ${ein('weg', st.weg, 50)} m² · Makler <select data-k="mks"><option value=""${st.mks === '' ? ' selected' : ''}>bitte wählen</option><option value="1"${st.mks === '1' ? ' selected' : ''}>mit</option><option value="0"${st.mks === '0' ? ' selected' : ''}>ohne</option></select>${st.mks === '' ? ' <span class="rot">vorläufig mit Makler</span>' : ''} · Baukosten ${ein('bko', st.bko, 60)} €/m² · Zins ${ein('z', d2(st.z * 100), 44)} % · Ziel ${ein('ziel', d2(st.ziel * 100), 44)} %</div>
${hinweise.length ? `<div class="hw"><b>Vorläufig:</b> ${hinweise.join(' · ')}</div>` : ''}
${st.bb && st.bb.status === 'ok' ? sec('1', 'Besondere Bestimmungen', 'PD ' + st.bb.pd.join(' + ') + ' · ' + st.bb.liste.filter(b => b.anteil > 0).length + ' betreffen das Grundstück', '<p class="hw">Texte wortgetreu aus dem Plandokument der Stadt' + (st.bb.quelle === 'plangebiet' ? ', Plandokument über das Plangebiet gefunden' : '') + '. „betrifft“ = Anteil des Grundstücks in der BB-Fläche (Vektor-Plan). Eingerechnet wird nur „keine (unterirdischen) Gebäude“ (Garage); alles andere bitte prüfen.</p><table><tr><th>BB</th><th>betrifft</th><th style="text-align:left">Text · Wirkung</th></tr>' + st.bb.liste.map(b => '<tr' + (b.anteil === 0 ? ' style="opacity:.45"' : '') + '><td style="vertical-align:top"><b>' + b.nr + '</b></td><td style="vertical-align:top">' + (b.anteil == null ? '<span class="vl">Lage offen</span>' : b.anteil > 0 ? '<b>ja, ca. ' + Math.round(b.anteil * 100) + ' %</b>' + (b.st !== 'gruen' ? ' <span class="vl">unsicher</span>' : '') : 'nein') + '</td><td style="text-align:left;white-space:normal">' + b.text + (b.anteil > 0 ? '<br><i>' + (bbWirkt(b) ? '→ in der Garage eingerechnet' : (b.wk || []).some(w => w.feld !== 'nur_hinweis') ? '<span class="rot">→ Wirkung nicht eingerechnet – prüfen</span>' : '→ Hinweis') + '</i>' : '') + '</td></tr>').join('') + '</table>') : ''}
${sec('2', 'Fläche', e0(st.grund) + ' m²', `<table><tr><th></th><th>Breite</th><th>Tiefe</th><th>m²</th></tr>${zl('a) Straßentrakt', d2(st.front), `<span${st.tiefeQ ? '' : vl}>${d2(st.tiefe)}</span>`, d2(G.trakt))}${zl('b) Hof (Rest)', '', '', d2(G.hof))}${sm('Gesamt', '', '', d2(st.grund))}
${zl('d) § 75(4) Straße + Zuschlag', st.sb ? d2(st.sb) : '–', G.gh75 ? d2(G.gh75) : '–', G.bkH ? (G.ein ? 'kleiner als ' : 'nicht kleiner als ') + d2(G.bkH) : '–')}${zl('Gebäudehöhe gerechnet', '', '', `<span${vl}>${G.gh ? d2(G.gh) + ' m' : '–'}</span>`)}</table>`)}
${sec('3', 'Skizze Gebäudehöhe', (G.nv) + ' Geschoße + 2 DG', schnitt(r, st.tiefe))}
${sec('4a', 'Nutzfläche über EG', d2(r.nflA) + ' m²', `<table><tr><th></th><th>brutto</th><th>Faktor</th><th>netto</th><th>Erker</th><th>Balkone</th><th>m²</th><th>WE</th></tr>${r.n.map(x => zl(x.name, d2(x.brutto), Math.round(x.fak * 100) + ' %', d2(x.net), x.erk ? d2(x.erk) : '', x.balk ? d2(x.balk) : '–', d2(x.m2), x.we)).join('')}${sm('', '', '', '', '', '', d2(r.nflA), r.we - (r.egRest > 0 && !st.eg_gv ? 1 : 0))}</table>`)}
${sec('4b', 'Erdgeschoß', d2(r.egRest) + ' m²', `<table>${zl('Erdgeschoß brutto', d2(G.trakt))}${zl('Netto 74 %', d2(r.egN))}${zl('Aufzug KFZ', '−40,00')}${zl('Müllraum', '−6,00')}${zl('Kinderwagen', '−10,00')}${sm(st.eg_gv ? 'Rest Geschäft netto' : 'Rest Wohnen netto', d2(r.egRest))}${zl('Wohnnutzfläche gesamt', d2(r.wnf))}${zl('Stellplätze Pflicht (je volle 100 m², 100 %)', r.pf)}${zl(`Fahrradplätze (2 × ${r.we} WE, ${r.lr} Lastenrad)`, r.fr)}</table>`)}
${sec('4c', 'Garage', r.sp + ' Stellplätze', `<table>${zl('Trakt + Hof', d2(r.G.trakt + r.G.hof))}${r.bbAus ? zl('BB-Fläche ohne unterirdische Gebäude', '−' + d2(r.bbAus)) : ''}${zl(`Außenwände ${d2(st.umfang || 0)} lfm × 0,50`, '−' + d2(r.wand))}${zl('Stützen · Aufzug KFZ · Stiegenhaus · Haustechnik', '−65,00')}${zl(`Fahrräder ${r.fr - r.lr} × 2,40 + ${r.lr} × 4,00`, '−' + d2(r.fa))}${zl('Einlagerungsräume (§ 119(4) aufgehoben)', '0,00')}${sm('Garage netto', d2(r.gn))}${zl('÷ 25 m² je Stellplatz', r.sp)}${zl(r.abl ? `Nur ${r.sp} möglich, ${r.abl} ablösen (Pflicht ${r.pf})` : `Pflicht ${r.pf} erfüllt`, r.abl)}</table>`)}
${sec('6', 'Ankauf', e0(r.sb) + ' €', `<table><tr><th></th><th>netto</th><th>USt</th><th>brutto</th></tr>${zl('Liegenschaft', e0(r.kp), '0', e0(r.kp))}${zl('Makler ' + (r.mq ? '3,00 %' : '0 %'), ...nbu(r.mk, r.mk * .2))}${zl('GrESt 3,50 %', e0(r.ge), '0', e0(r.ge))}${zl('Grundbuch 1,10 %', e0(r.gb), '0', e0(r.gb))}${zl('Notar + Kaufvertrag 1,25 %', ...nbu(r.no, r.no * .2))}${sm('Summe', e0(r.sn), e0(r.su), e0(r.sb))}
${zl('Eigenmittel Kauf ' + ein('ek', st.ek ? e0(st.ek) : '0', 100), '', '', r.sb ? pc(r.ek / r.sb) : '–')}${zl(`Kredit 1: Zinsen ${r.mo} Monate + Pfandrecht + Bearbeitung`, '', '', e0(r.f1))}</table>`)}
${sec('7', 'Herstellung', e0(r.en) + ' €', `<table><tr><th></th><th>Menge</th><th>€</th><th>netto</th></tr>${zl(`Abbruch ${ein('abm2', st.abm2, 50)} m² × ${ein('abh', st.abh, 36)} m`, e0(r.m3) + ' m³', ein('abp', st.abp, 36), e0(r.ab))}${zl('Autolift', '', '', e0(FIX.autolift))}${zl('Baukosten Wohnnutzfläche', d2(r.wnf), e0(st.bko), e0(r.wnf * st.bko))}${zl('Baukosten Garage (½)', d2(r.gn), e0(st.bko / 2), e0(r.gn * st.bko / 2))}${sm('a) Bauwerkskosten', '', '', e0(r.bw))}
${zl('Gründach Hof', d2(G.hof), '200', e0(r.gd))}${sm('b) Baukosten', '', '', e0(r.bk))}${zl('Bauträgerkosten 5 %', '', '', e0(r.btk))}${zl('c) Baunebenkosten 17 %', '', '', e0(r.bnk))}${zl('Vermarktung 3 %', '', '', e0(r.vm))}${zl('d) Ablöse Stellplätze', r.abl, e0(FIX.abloese), e0(r.as))}${sm('e) Errichtungskosten', '', '', e0(r.en))}
${zl('f) Eigenmittel Bau 20 %', '', '', e0(r.ekb))}${zl(`g) Kredit 2: ${e0(r.k2)} × ${d2(r.z * 100)} % × ${r.j2} J × 0,5 + Pfand + Bearb.`, '', '', e0(r.f2))}${sm('i) GIK', '', '', e0(r.gik))}${zl('Gewinn Bauträger 6,5 % auf Errichtung', '', '', e0(r.gw))}${sm('GIK + Gewinn', '', '', e0(r.gik + r.gw))}</table>`)}
${sec('8', 'Ertrag', e0(r.nm) + ' €/Jahr', `<table><tr><th></th><th>m² / Stk</th><th>€</th><th>pro Jahr</th></tr>${r.er.map(x => zl(x.name, x.stk ? x.m2 : d2(x.m2), d2(x.eur), e0(x.m2 * x.eur * 12))).join('')}${sm('Miete pro Jahr', '', '', e0(r.mj))}${zl('Mietausfall 10 %', '', '', '−' + e0(r.ma))}${zl('Rücklage § 31 WEG 1,12 € × 12', d2(r.wnf), '', '−' + e0(r.rr))}${sm('nachhaltige Miete', '', '', e0(r.nm))}${zl('Rendite auf GIK inkl. Gewinn', '', '', pc(r.ren))}</table>`)}
${sec('9', 'Halten', 'Deckung ' + pc(r.dr), `<table>${zl('Restkredit (Kredit 1 + 2)', e0(r.rk))}${zl('Zinsen pro Jahr', e0(r.zj))}${zl(`Tilgung ${st.tj} Jahre`, e0(r.ti))}${sm('Kreditaufwand pro Jahr', e0(r.ka))}${zl('Abschreibung 1,5 %', e0(r.af))}${zl('Mietgewinn (Miete − Zinsen − AfA)', e0(r.mg))}${zl('KöSt 25 %', e0(r.ks))}${zl('Miete nach KöSt', e0(r.mkS))}${sm('Deckungsrate Kredit', pc(r.dr))}</table>`)}
<p style="margin:8px 0 0">${st.kp ? `Bei ${e0(st.kp)} € Kaufpreis: Rendite ${pc(r.ren)} – ${r.ren >= st.ziel ? '<b class="gr">Ziel erreicht</b>' : '<b class="rot">Ziel nicht erreicht</b>'}.` : `Ohne Kaufpreis: Rendite ${pc(r.ren)}. ${mx < 0 ? '<b class="rot">Ziel ' + pc(st.ziel) + ' selbst bei Kaufpreis 0 nicht erreichbar.</b>' : 'Max. Kaufpreis ' + e0(mx) + ' €.'}`} Die Miete nach KöSt deckt ${pc(r.dr)} des Kreditaufwands.</p></div>`;
    bind();
  }
  function bind() {
    box.querySelectorAll('[data-k]').forEach(x => x.addEventListener('change', () => {
      const k = x.dataset.k, v = x.tagName === 'SELECT' ? x.value : num(x.value);
      st[k] = k === 'z' || k === 'ziel' ? v / 100 : v; if (k === 'tiefe') st.tiefeQ = false; const o = box.querySelector('details[open]'); const oi = o ? [...box.querySelectorAll('details')].indexOf(o) : -1;
      setTimeout(() => { render(); if (oi >= 0) box.querySelectorAll('details')[oi].open = true; }); }));
  }
  render();
}
