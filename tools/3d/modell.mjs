/* 3D-Massenmodell aus der Rechner-Geometrie – einbettbarer Baustein (R222, Eduard 14.12.2026).
   baue(wrap, { r, geo, gPolys, gb, adresse, grundFl, ui, blau, eingebettet }) zeichnet das Modell EINER Adresse in das Element `wrap`.
   Eine Quelle (M36/R196): nur Werte aus rechne() + geometrie() der Maske, die der Aufrufer übergibt – hier wird nichts gerechnet.
   Darstellungs-ANNAHMEN (R216): Türbreite 1,0 m · Geländer 1,10 m · Balkon-Abschnitt ≈ 3,2 m (Lücke 0,9 m) · Fenster nur angedeutet.
   gb = Gesetzbuch (daten/gesetzbuch.json; Fensterregeln R226 aus GB-47/GB-48) · gPolys = Grundstücks-Polygone [[[lon, lat], …] je Ring] · grundFl = Fläche des Bauplatzes (nur Gegenprüfung der Lage).
   blau = Linien hell auf Blau (Abschnitt „Der Plan wird zum Haus“) · eingebettet = keine Tasten/Scroll-Horcher am Fenster.
   Rückgabe: { setBuild(0…1), geschosse, info, pruef, ende() }. Three.js lokal (CSP self), Orbit-Steuerung selbst. */
import * as THREE from '../../lib/three.module.min.js';

const shoe = ring => { let a = 0; for (let i = 0; i < ring.length - 1; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1]; a += x0 * y1 - x1 * y0; } return a / 2; };

// Farben (wie Skizze Gebäudehöhe): Vollgeschoß weiß, DG/Staffel beige, Dachkörper dunkelbeige, Terrasse GRAU (Nutzfläche), Grün NUR Garten/Hof am Boden
const C = { voll: 0xf6f3ec, dg: 0xEFE6D6, gv: 0xd9e4ef, terrasse: 0x8d96a0, garten: 0x8fc07a, bebaut: 0xc6cdd6, kante: 0x03203D, kg: 0xd8cdb8, erker: 0xe7dcc6, balkon: 0xb7bfc8, fenster: 0x3a4a5a, glas: 0xbfe3f0, tuer: 0x2e6a86 };

export function baue(wrap, { r, geo, gPolys, gb, strasse = null, adresse = '', grundFl, ui = {}, blau = false, eingebettet = false }) {
  const GBW = id => { const e = gb && Array.isArray(gb.eintraege) ? gb.eintraege.find(x => x.id === id) : null; if (!e || !e.werte) throw new Error('Gesetzbuch: ' + id + ' fehlt'); return e.werte; };   // Werte nur aus dem Gesetzbuch (daten/gesetzbuch.json), keine Zahl im Code
  const horcher = [], horch = (ziel, art, fn, opt) => { ziel.addEventListener(art, fn, opt); horcher.push([ziel, art, fn, opt]); };
  // --- Projektion WGS84 -> metrisch (equirektangular am Schwerpunkt aller Punkte) ---
  const allpts = gPolys.flat().flat();
  const lon0 = allpts.reduce((s, p) => s + p[0], 0) / allpts.length, lat0 = allpts.reduce((s, p) => s + p[1], 0) / allpts.length;
  const kx = Math.cos(lat0 * Math.PI / 180) * 111320, ky = 110574;
  const toM = ([lon, lat]) => [(lon - lon0) * kx, (lat - lat0) * ky];   // [Ost, Nord] in Metern

  // --- Flächen-Gegenprüfung (Teil-2-Messgröße) ---
  const parcelA = gPolys.reduce((s, pg) => s + pg.reduce((t, ring, i) => t + (i ? -1 : 1) * Math.abs(shoe(ring.map(toM))), 0), 0);
  const abw = 100 * (parcelA - grundFl) / grundFl;

  // --- Platzierungs-Transformation (Teil 2) ---
  const nh0 = geo.wings.filter(w => !w.hof), nh = nh0.length ? nh0 : geo.wings, isEck = geo.wings.some(w => /mit Ecke/.test(w.name));
  const bX = Math.max(...nh.map(w => w.x1)), bY = Math.max(...nh.map(w => w.y1));   // lokale Baukörper-Grenzen (Eck: beide = Front)
  const front = nh[0].front;
  let ringP = gPolys[0][0].map(toM), nR = ringP.length - 1;
  const mitte = f => [f.slice(0, -1).reduce((s, p) => s + p[0], 0) / (f.length - 1), f.slice(0, -1).reduce((s, p) => s + p[1], 0) / (f.length - 1)];
  let parcelC = (() => { const f = ringP; return [f.slice(0, -1).reduce((s, p) => s + p[0], 0) / nR, f.slice(0, -1).reduce((s, p) => s + p[1], 0) / nR]; })();
  let P0, ux, uy, strasseLen, lage = 'kataster';
  /* R227 (Eduard 15.12.2026): Lage nicht sicher → vereinfachte Lage, sichtbar markiert („vereinfacht dargestellt“), nie Abbruch.
     Baukörper mittig an der Straßenkante (strasse = Kante der Seite aus Adresspunkt/Straßenseite; sonst längste gerade Außenkante aller Grundstücke), Tiefe ins Grundstück. Größe und Geschoße bleiben genau die des Rechners. */
  const alleM = gPolys.map(pg => pg[0].map(toM)), allePkt = [].concat(...alleM.map(R => R.slice(0, -1))), gesamtC = [allePkt.reduce((s, p) => s + p[0], 0) / allePkt.length, allePkt.reduce((s, p) => s + p[1], 0) / allePkt.length];
  const strM = strasse && strasse.length === 2 ? strasse.map(toM) : null, abstStr = m => { if (!strM) return 0; const [a, b] = strM, dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((m[0] - a[0]) * dx + (m[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(m[0] - a[0] - t * dx, m[1] - a[1] - t * dy); };
  /* R227: mehrere Straßenflügel an verschiedenen Straßen (kein Eck-Modell des Rechners): der Rechner reiht die Flügel aneinander (x fortlaufend). Für die Darstellung bekommt jeder Flügel die gerade
     Grundstückskante, deren Länge seiner Front am nächsten kommt (Kante ≥ ¾ der Front). Welche Straße welche Kante ist, ist damit nicht belegt → immer „vereinfacht dargestellt“. */
  let falt = null;
  const falten = () => { const ch = [];
    alleM.forEach(R => { const n = R.length - 1, ri = i => { const a = R[i % n], b = R[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }, knick = i => Math.abs(((ri(i) - ri((i + n - 1) % n) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 3 * Math.PI / 180;
      let st = 0; while (st < n && !knick(st)) st++; if (st === n) return;
      for (let k = 0; k < n;) { let j = k + 1; while (j < n && !knick((st + j) % n)) j++; const a = R[(st + k) % n], b = R[(st + j) % n]; ch.push({ a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }); k = j; } });
    const used = new Set(), fr = [];
    for (const w of nh) { let best = null; ch.forEach((c, i) => { if (used.has(i)) return; const ab = Math.abs(c.len - w.front); if (c.len >= w.front * 0.75 && (!best || ab < best.ab)) best = { i, ab, c }; }); if (!best) return null; used.add(best.i);   // Kante mindestens ¾ der Front lang; kürzerer Flügel sitzt mittig an längerer Kante
      const c = best.c, u = [(c.b[0] - c.a[0]) / c.len, (c.b[1] - c.a[1]) / c.len], mid = [(c.a[0] + c.b[0]) / 2, (c.a[1] + c.b[1]) / 2]; let v = [-u[1], u[0]];
      if ((mid[0] + v[0] - gesamtC[0]) ** 2 + (mid[1] + v[1] - gesamtC[1]) ** 2 > (mid[0] - v[0] - gesamtC[0]) ** 2 + (mid[1] - v[1] - gesamtC[1]) ** 2) v = [u[1], -u[0]];
      fr.push({ x0: w.x0, x1: w.x1, P: [mid[0] - u[0] * w.front / 2, mid[1] - u[1] * w.front / 2], u, v, th: Math.atan2(u[1], u[0]) }); }
    return fr; };
  const vereinfacht = () => { let a, b;
    if (strM && Math.hypot(strM[1][0] - strM[0][0], strM[1][1] - strM[0][1]) > 1) [a, b] = strM;
    else { let bl = 0; alleM.forEach(R => { for (let i = 0; i < R.length - 1; i++) { const l = Math.hypot(R[i + 1][0] - R[i][0], R[i + 1][1] - R[i][1]), mid = [(R[i][0] + R[i + 1][0]) / 2, (R[i][1] + R[i + 1][1]) / 2], innen = alleM.some(Q => Q !== R && Q.some((c, j) => j < Q.length - 1 && Math.hypot(mid[0] - (c[0] + Q[j + 1][0]) / 2, mid[1] - (c[1] + Q[j + 1][1]) / 2) < 0.5)); if (!innen && l > bl) { bl = l; a = R[i]; b = R[i + 1]; } } }); }
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; ux = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]; uy = [-ux[1], ux[0]];
    if ((mid[0] + uy[0] - gesamtC[0]) ** 2 + (mid[1] + uy[1] - gesamtC[1]) ** 2 > (mid[0] - uy[0] - gesamtC[0]) ** 2 + (mid[1] - uy[1] - gesamtC[1]) ** 2) uy = [ux[1], -ux[0]];
    P0 = [mid[0] - ux[0] * bX / 2, mid[1] - ux[1] * bX / 2]; strasseLen = bX; lage = 'vereinfacht'; ringP = allePkt.concat([allePkt[0]]); nR = ringP.length - 1; parcelC = gesamtC; };
  if (isEck) {
    // Außeneck des Grundstücks: Ecke, deren zwei Kanten die beiden Fronten (bX, bY) treffen, mit Innenraum im +,+-Quadranten
    let best = null;
    for (let i = 0; i < nR; i++) { const v = ringP[i], a = ringP[(i + 1) % nR], b = ringP[(i - 1 + nR) % nR];
      const lenA = Math.hypot(a[0] - v[0], a[1] - v[1]), lenB = Math.hypot(b[0] - v[0], b[1] - v[1]); if (lenA < Math.min(bX, bY) * 0.6 || lenB < Math.min(bX, bY) * 0.6) continue;
      const uA = [(a[0] - v[0]) / lenA, (a[1] - v[1]) / lenA], uB = [(b[0] - v[0]) / lenB, (b[1] - v[1]) / lenB], di = [parcelC[0] - v[0], parcelC[1] - v[1]];
      if (di[0] * uA[0] + di[1] * uA[1] <= 0 || di[0] * uB[0] + di[1] * uB[1] <= 0) continue;   // Innenraum muss in +uA UND +uB liegen
      const s1 = Math.abs(lenA - bX) + Math.abs(lenB - bY), s2 = Math.abs(lenA - bY) + Math.abs(lenB - bX), s = Math.min(s1, s2);
      if (!best || s < best.s) best = { s, P0: v, uX: s1 <= s2 ? uA : uB, uY: s1 <= s2 ? uB : uA, len: Math.max(lenA, lenB) }; }
    if (!best) vereinfacht(); else { P0 = best.P0; ux = best.uX; uy = best.uY; strasseLen = best.len; }   // lokal +x -> uX (Front N), +y -> uY (Front H)
  } else {
    // gerader Trakt: Straßenkante = lange Kante (≈ Front) am weitesten vom Grundstücks-Schwerpunkt; Tiefe senkrecht ins Grundstück
    let edge = null;
    for (let i = 0; i < nR; i++) { const a = ringP[i], bb = ringP[i + 1], len = Math.hypot(bb[0] - a[0], bb[1] - a[1]); if (Math.abs(len - front) > front * 0.25) continue; const mid = [(a[0] + bb[0]) / 2, (a[1] + bb[1]) / 2], d = strM ? -abstStr(mid) : Math.hypot(mid[0] - parcelC[0], mid[1] - parcelC[1]); if (!edge || d > edge.d) edge = { a, b: bb, len, d }; }   // R227: mit Straßenkante der Seite gewinnt die Kante an der Straße, sonst die vom Schwerpunkt fernste
    if (!edge) {   // Bauplatz aus mehreren Grundstücken oder Front über mehrere Knickpunkte: gerade durchlaufende Kanten (Richtungswechsel < 3°) zusammensetzen und in ALLEN Grundstücken suchen; gewählt wird die Kante, deren Länge der Front am nächsten kommt
      alleM.forEach(R => { const n = R.length - 1, ri = i => { const a = R[i % n], b = R[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }, knick = i => Math.abs(((ri(i) - ri((i + n - 1) % n) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) > 3 * Math.PI / 180;
        let st = 0; while (st < n && !knick(st)) st++; if (st === n) return;
        for (let k = 0; k < n;) { let j = k + 1; while (j < n && !knick((st + j) % n)) j++; const a = R[(st + k) % n], b = R[(st + j) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ab = Math.abs(len - front);
          if (ab <= front * 0.25) { const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = strM ? -abstStr(mid) : Math.hypot(mid[0] - gesamtC[0], mid[1] - gesamtC[1]); if (!edge || ab < edge.ab - 0.5 || (Math.abs(ab - edge.ab) <= 0.5 && d > edge.d)) edge = { a, b, len, d, ab, R }; } k = j; } });
      if (edge) { ringP = allePkt.concat([allePkt[0]]); nR = ringP.length - 1; parcelC = gesamtC; } }
    if (!edge && nh.length > 1) falt = falten();
    if (falt) { P0 = falt[0].P; ux = falt[0].u; uy = falt[0].v; strasseLen = nh[0].front; lage = 'vereinfacht'; ringP = allePkt.concat([allePkt[0]]); nR = ringP.length - 1; parcelC = gesamtC; }
    else if (!edge) vereinfacht(); else { P0 = edge.a; ux = [(edge.b[0] - P0[0]) / edge.len, (edge.b[1] - P0[1]) / edge.len]; strasseLen = edge.len;
    uy = [-ux[1], ux[0]]; if ((P0[0] + uy[0] - parcelC[0]) ** 2 + (P0[1] + uy[1] - parcelC[1]) ** 2 > (P0[0] - parcelC[0]) ** 2 + (P0[1] - parcelC[1]) ** 2) uy = [ux[1], -ux[0]]; }
  }
  const theta = Math.atan2(ux[1], ux[0]);
  const loc2world0 = (lx, ly) => [P0[0] + ux[0] * lx + uy[0] * ly, P0[1] + ux[1] * lx + uy[1] * ly, theta];   // lokal (x, y) -> metrisch (+ Drehung)
  const HOFX = 5e4, mehr = nh.length > 1 && !isEck && lage === 'vereinfacht';   // mehr = mehrere Straßenflügel nebeneinander: Erker/Balkon/Fenster je Flügel an dessen x-Lage
  const hofW = geo.wings.find(w => w.hof), hofR = falt && hofW ? { P: [gesamtC[0] - ux[0] * hofW.front / 2 - uy[0] * hofW.tiefe / 2, gesamtC[1] - ux[1] * hofW.front / 2 - uy[1] * hofW.tiefe / 2] } : null;   // Hoftrakt in der Faltung: mittig im Grundstück
  const loc2world = (lx, ly) => { if (!falt) return loc2world0(lx, ly);
    if (lx >= HOFX - 1000 && hofR) return [hofR.P[0] + ux[0] * (lx - HOFX) + uy[0] * ly, hofR.P[1] + ux[1] * (lx - HOFX) + uy[1] * ly, theta];
    const f = falt.find(q => lx >= q.x0 - 1e-6 && lx <= q.x1 + 1e-6) || falt.reduce((b, q) => Math.min(Math.abs(lx - q.x0), Math.abs(lx - q.x1)) < Math.min(Math.abs(lx - b.x0), Math.abs(lx - b.x1)) ? q : b);
    return [f.P[0] + f.u[0] * (lx - f.x0) + f.v[0] * ly, f.P[1] + f.u[1] * (lx - f.x0) + f.v[1] * ly, f.th]; };
  // Parzelle im lokalen Rahmen (x entlang Straße, y Tiefe ins Grundstück) – für die Hoftrakt-Platzierung an der hinteren Grenze
  const toLocal = m => [(m[0] - P0[0]) * ux[0] + (m[1] - P0[1]) * ux[1], (m[0] - P0[0]) * uy[0] + (m[1] - P0[1]) * uy[1]];
  const locPts = ringP.map(toLocal), minLX = Math.min(...locPts.map(p => p[0])), maxLX = Math.max(...locPts.map(p => p[0])), maxLY = Math.max(...locPts.map(p => p[1]));

  // ====================== THREE-Szene ======================
  const W = () => wrap.clientWidth, H = () => wrap.clientHeight;
  const scene = new THREE.Scene(); if (!blau) scene.background = new THREE.Color(0xeef2f6);
  const cam = new THREE.PerspectiveCamera(42, W() / H(), 0.1, 2000);
  const rnd = new THREE.WebGLRenderer({ antialias: true, alpha: blau, preserveDrawingBuffer: true }); rnd.setPixelRatio(Math.min(2, devicePixelRatio || 1)); rnd.setSize(W(), H()); rnd.shadowMap.enabled = true; wrap.append(rnd.domElement);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x6b7785, 1.05));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(28, 55, 20); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.left = -40; sun.shadow.camera.right = 40; sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40; sun.shadow.camera.far = 160; scene.add(sun);

  const world = new THREE.Group(); scene.add(world);   // 3D: X=Ost, Y=Höhe, Z=-Nord
  const to3 = (m, h) => new THREE.Vector3(m[0], h, -m[1]);

  // Grundstück (g.polys) als flache Platte – echte Form inkl. Eck/L. Grün = offene, nicht bebaubare Fläche (Garten/Hof).
  gPolys.forEach((pg, pi) => { const sh = new THREE.Shape(); const ext = pg[0].map(toM); ext.forEach(([e, n], i) => i ? sh.lineTo(e, -n) : sh.moveTo(e, -n)); pg.slice(1).forEach(ring => { const hp = new THREE.Path(); ring.map(toM).forEach(([e, n], i) => i ? hp.lineTo(e, -n) : hp.moveTo(e, -n)); sh.holes.push(hp); });
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.4, bevelEnabled: false }); g.rotateX(Math.PI / 2);
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: C.garten, roughness: 0.95 })); mesh.position.y = 0; mesh.receiveShadow = true; world.add(mesh);
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: C.kante })); line.position.copy(mesh.position); world.add(line); });

  // Kellerumriss / Garage unter dem Trakt (P.kgTiefe) – dezent
  { const kg = geo.P.kgTiefe || 3.5, wkg = geo.wings.find(w => !w.hof); const c = loc2world((wkg.x0 + wkg.x1) / 2, (wkg.y0 + wkg.y1) / 2); const box = new THREE.Mesh(new THREE.BoxGeometry(wkg.front, kg, wkg.tiefe), new THREE.MeshStandardMaterial({ color: C.kg, transparent: true, opacity: 0.5, roughness: 1 })); box.position.set(c[0], -kg / 2, -c[1]); box.rotation.y = c[2]; world.add(box); }

  // Baukörper: je Flügel, je Ebene, je Rechteck ein Quader zwischen den FOK-Höhen
  const levelObjs = [], allBoxes = [];   // allBoxes = lokale AABB aller Körper für den Überschneidungs-Check
  const addBox = (rc, z0, z1, color, L, meta) => { const w = rc.x1 - rc.x0, d = rc.y1 - rc.y0, c = loc2world((rc.x0 + rc.x1) / 2, (rc.y0 + rc.y1) / 2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, z1 - z0, d), new THREE.MeshStandardMaterial({ color, roughness: 0.85 })); m.position.set(c[0], (z0 + z1) / 2, -c[1]); m.rotation.y = c[2]; m.castShadow = true; m.receiveShadow = true; world.add(m);
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: C.kante, transparent: true, opacity: 0.55 })); e.position.copy(m.position); e.rotation.y = c[2]; world.add(e);
    (levelObjs[L] || (levelObjs[L] = { L, mesh: [] })).mesh.push(m, e); if (meta) allBoxes.push({ ...meta, L, x0: rc.x0, x1: rc.x1, y0: rc.y0, y1: rc.y1, z0, z1 }); };
  // Überschneidungsvolumen zweier lokaler AABB (x/y/z), >0 = Durchdringung
  const overlapVol = (a, b) => { const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0), oz = Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0); return ox > 1e-3 && oy > 1e-3 && oz > 1e-3 ? ox * oy * oz : 0; };

  const addTerrasse = (rc, z, L, wing) => { const w = rc.x1 - rc.x0, d = rc.y1 - rc.y0, c = loc2world((rc.x0 + rc.x1) / 2, (rc.y0 + rc.y1) / 2); const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), new THREE.MeshStandardMaterial({ color: C.terrasse, roughness: 1 })); m.position.set(c[0], z + 0.09, -c[1]); m.rotation.y = c[2]; m.receiveShadow = true; world.add(m); (levelObjs[L] || (levelObjs[L] = { L, mesh: [] })).mesh.push(m); allBoxes.push({ cat: 'terrasse', L, wing, x0: rc.x0, x1: rc.x1, y0: rc.y0, y1: rc.y1, z0: z, z1: z + 0.18 }); };
  // Balkon-/Terrassentür (FOK, ~1,0 m breit, 2,1 m hoch, bündig in der Wand). doorExcl = Tür-Stellen, an denen KEIN Fenster steht.
  const doorExcl = [];
  const addTuer = (rc, z0, L, isT) => { const ww = rc.x1 - rc.x0, dd = rc.y1 - rc.y0, c = loc2world((rc.x0 + rc.x1) / 2, (rc.y0 + rc.y1) / 2); const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(ww, 0.06), 2.1, Math.max(dd, 0.06)), new THREE.MeshStandardMaterial({ color: C.tuer, roughness: 0.25 })); m.position.set(c[0], z0 + 1.05, -c[1]); m.rotation.y = c[2]; world.add(m); (levelObjs[L] || (levelObjs[L] = { L, mesh: [] })).mesh.push(m); allBoxes.push({ cat: isT ? 'tuerT' : 'tuerB', L, x0: rc.x0, x1: rc.x1, y0: rc.y0, y1: rc.y1, z0, z1: z0 + 2.1 }); };
  // Terrassentür in die angrenzende DG-Wand (geteilte Kante zwischen Terrassenfläche und Staffel-Baukörper), mittig
  const terraceDoor = (tr, ups) => { const eps = 0.06, dw = 1.0, ov = (a, b, c, d) => Math.min(b, d) - Math.max(a, c); let best = null; const nimm = (wand, d) => { if (wand >= dw && (!best || wand > best.wand)) best = { ...d, wand }; };
    for (const u of ups) { const cx = (Math.max(u.x0, tr.x0) + Math.min(u.x1, tr.x1)) / 2, cy = (Math.max(u.y0, tr.y0) + Math.min(u.y1, tr.y1)) / 2, ox = ov(u.x0, u.x1, tr.x0, tr.x1), oy = ov(u.y0, u.y1, tr.y0, tr.y1);
      if (Math.abs(u.y0 - tr.y1) < eps) nimm(ox, { x0: cx - dw / 2, x1: cx + dw / 2, y0: tr.y1 - 0.04, y1: tr.y1 + 0.04 });
      if (Math.abs(u.y1 - tr.y0) < eps) nimm(ox, { x0: cx - dw / 2, x1: cx + dw / 2, y0: tr.y0 - 0.04, y1: tr.y0 + 0.04 });
      if (Math.abs(u.x0 - tr.x1) < eps) nimm(oy, { y0: cy - dw / 2, y1: cy + dw / 2, x0: tr.x1 - 0.04, x1: tr.x1 + 0.04 });
      if (Math.abs(u.x1 - tr.x0) < eps) nimm(oy, { y0: cy - dw / 2, y1: cy + dw / 2, x0: tr.x0 - 0.04, x1: tr.x0 + 0.04 }); }
    return best; };
  // zusammenhängende Terrassen-Rechtecke (gemeinsame Kante) = EINE Terrasse
  const terrGruppen = rects => { const n = rects.length, g = rects.map((_, i) => i), f = i => g[i] === i ? i : (g[i] = f(g[i])), e = 1e-6, ov = (a, b, c, d) => Math.min(b, d) - Math.max(a, c);
    for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) { const a = rects[i], b = rects[k]; if (((Math.abs(a.x1 - b.x0) < e || Math.abs(a.x0 - b.x1) < e) && ov(a.y0, a.y1, b.y0, b.y1) > e) || ((Math.abs(a.y1 - b.y0) < e || Math.abs(a.y0 - b.y1) < e) && ov(a.x0, a.x1, b.x0, b.x1) > e)) g[f(i)] = f(k); }
    const out = {}; rects.forEach((q, i) => (out[f(i)] || (out[f(i)] = [])).push(q)); return Object.values(out); };
  const terrListe = [];   // je Terrasse: Flügel, Ebene, FOK, m², Tür ja/nein, Wandlänge dahinter

  const VB = r.w.vorbau || { erker: [], balkon: [], fensterVerbot: [] };
  const Hw = geo.wings.find(w => /mit Ecke/.test(w.name)), Nw = geo.wings.find(w => !w.hof && w !== Hw);
  const TH = Hw ? Hw.front : 0, TNg = Nw ? Nw.tiefe : (nh[0] ? nh[0].tiefe : 0);
  const findW = fr => geo.wings.find(w => !w.hof && w.name.includes(fr)) || nh[0];
  const istEck = e => Hw && Hw.name.includes(e.front);
  const streetDepth = Math.max(...nh.map(w => w.tiefe)), balkTiefe = Math.max(0, ...VB.balkon.map(e => e.tiefe));

  let maxL = 0;
  // Straßentrakt an seiner Front; Hoftrakt an die hintere Grenze, Tiefe so begrenzt, dass ein echter Hof (≥ Balkontiefe) zwischen den Trakten bleibt → keine Durchdringung.
  const hofFoot = [], hofWs = geo.wings.filter(w => w.hof); let terrKlein = 0;
  const tf = w => { if (!w.hof) return { ax: 1, bx: 0, ay: 1, by: 0 }; if (falt) return { ax: 1, bx: HOFX - w.x0, ay: 1, by: -w.y0 };
    /* R227: mehrere Hoftrakte (Raster-/Stadt-Daten-Weg) teilen sich den Platz hinter dem Straßentrakt in Bänder hintereinander; reicht der Platz nicht für 2 m je Hoftrakt, steht er hinter dem Straßentrakt
       und ragt über die Grundgrenze → beides „vereinfacht dargestellt“. Ein Hoftrakt mit genug Platz: wie bisher an der hinteren Grenze. */
    const k = hofWs.indexOf(w), n = hofWs.length, yA = streetDepth + balkTiefe + 0.3, yB = maxLY - 0.3, band = (yB - yA) / n, luecke = n > 1 ? 0.6 : 0, eng = band - luecke < 2;
    if (n > 1 || eng) lage = 'vereinfacht';
    const depth = eng ? 2 : Math.min(w.tiefe, band - luecke), y0 = eng ? yA + k * 2.6 : yB - k * band - depth, ay = depth / w.tiefe, by = y0 - ay * w.y0, bx = ((minLX + maxLX) / 2 - w.front / 2) - w.x0;
    return { ax: 1, bx, ay, by }; };
  geo.wings.forEach(w => { if (!w.hof && w.x0 > 1e4) return;
    const t = tf(w), S = rc => ({ x0: rc.x0 + t.bx, x1: rc.x1 + t.bx, y0: t.ay * rc.y0 + t.by, y1: t.ay * rc.y1 + t.by });
    if (w.hof) hofFoot.push(S({ x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1 }));
    w.ebenen.forEach(e => { const col = e.art === 'dg' ? C.dg : (w.gv && e.L === 0 ? C.gv : C.voll); e.rects.forEach(rc => addBox(S(rc), e.z0, e.z1, col, e.L, { cat: 'bau', wing: w.name, hof: w.hof })); maxL = Math.max(maxL, e.L); });
    // Terrassen: Lage + Fläche 1:1 aus geometrie(r).terrassen (Rechner-Grundrisse je Ebene, nicht frei platziert). Je Terrasse eine Tür in der Wand dahinter (Baukörper derselben Ebene) auf FOK. Ohne Wand ≥ Türbreite dahinter = keine Terrasse (nicht zugänglich, bleibt Dachfläche)
    (w.terrassen || []).forEach(t => { const ups = (w.ebenen.find(e => e.L === t.L) || { rects: [] }).rects;
      terrGruppen(t.rects).forEach(gr => { const m2 = gr.reduce((a, q) => a + (q.x1 - q.x0) * (q.y1 - q.y0), 0); if (m2 <= 1) { terrKlein += m2; return; }
        const d = gr.map(q => terraceDoor(q, ups)).filter(Boolean).sort((a, b) => b.wand - a.wand)[0];
        terrListe.push({ wing: w.name, L: t.L, fok: +t.z.toFixed(2), m2: +m2.toFixed(2), tuer: !!d, wand: d ? +d.wand.toFixed(2) : 0 });
        if (d) { gr.forEach(q => addTerrasse(S(q), t.z, t.L, w.name)); addTuer(S(d), t.z, t.L, true); } }); });
    (w.ebenen[0] ? w.ebenen[0].rects : []).forEach(rc0 => { const rc = S(rc0), wd = rc.x1 - rc.x0, d = rc.y1 - rc.y0, c = loc2world((rc.x0 + rc.x1) / 2, (rc.y0 + rc.y1) / 2); const m = new THREE.Mesh(new THREE.BoxGeometry(wd, 0.12, d), new THREE.MeshStandardMaterial({ color: C.bebaut, roughness: 1 })); m.position.set(c[0], 0.08, -c[1]); m.rotation.y = c[2]; m.receiveShadow = true; world.add(m); });
  });

  // ---------- §83 Erker (Straßenfassade) / §84 Balkon (Hoffassade) – Lage/Maße 1:1 aus r.w.vorbau ----------
  const erkerExcl = [];   // R226: hinter einem Erker steht kein Fenster (der Erker erweitert den Raum) – der Erker bekommt eigene Fenster vorne
  VB.erker.forEach(e => { const w = findW(e.front), c = istEck(e); const mxw = mehr ? (w.x0 + w.x1) / 2 : bX / 2; erkerExcl.push(c ? { axis: 'y', lo: bY / 2 - e.len / 2, hi: bY / 2 + e.len / 2, aus: e.aus, w } : { axis: 'x', lo: mxw - e.len / 2, hi: mxw + e.len / 2, aus: e.aus, w });
    for (let L = 1; L < w.nV; L++) { const z0 = w.eg + (L - 1) * geo.P.geschoss, z1 = z0 + geo.P.geschoss;
      const rc = c ? { x0: -e.aus, x1: 0, y0: bY / 2 - e.len / 2, y1: bY / 2 + e.len / 2 } : { x0: mxw - e.len / 2, x1: mxw + e.len / 2, y0: -e.aus, y1: 0 };
      addBox(rc, z0, z1, C.erker, L, { cat: 'erker', wing: e.front, hof: false }); } });
  // Balkon als EINZEL-Abschnitte (kein durchgehendes Band), Summe = balkJe, auskragend 2,5 m von der freien Hoffassade, FOK je Hauptgeschoß (Wand dahinter); 1,10 m Glasgeländer außen + an den freien Seiten
  const glasMat = new THREE.MeshStandardMaterial({ color: C.glas, transparent: true, opacity: 0.3, roughness: 0.1 });
  const addGlas = (rc, zb, L) => { const w = rc.x1 - rc.x0, d = rc.y1 - rc.y0, c = loc2world((rc.x0 + rc.x1) / 2, (rc.y0 + rc.y1) / 2); const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(w, 0.04), 1.10, Math.max(d, 0.04)), glasMat); m.position.set(c[0], zb + 0.55, -c[1]); m.rotation.y = c[2]; world.add(m); (levelObjs[L] || (levelObjs[L] = { L, mesh: [] })).mesh.push(m); };
  VB.balkon.forEach(e => { const w = findW(e.front), c = istEck(e), T = e.tiefe, n = Math.max(2, Math.round(e.len / 3.2)), segW = e.len / n, gap = 0.9, span = n * segW + (n - 1) * gap;
    const F = c ? { axis: 'y', fixed: TH, mid: (TNg + bY) / 2 } : (Hw && w === Nw ? { axis: 'x', fixed: TNg, mid: (TH + bX) / 2 } : { axis: 'x', fixed: w.tiefe, mid: (mehr ? w.x0 : 0) + w.front / 2 });
    const start = F.mid - span / 2;
    for (let k = 0; k < n; k++) { const a = start + k * (segW + gap), b = a + segW, dc = (a + b) / 2;
      for (let L = 1; L < w.nV; L++) { const z0 = w.eg + (L - 1) * geo.P.geschoss, zb = z0 + 0.14;
        const slab = F.axis === 'x' ? { x0: a, x1: b, y0: F.fixed, y1: F.fixed + T } : { x0: F.fixed, x1: F.fixed + T, y0: a, y1: b };
        addBox(slab, z0, zb, C.balkon, L, { cat: 'balkon', wing: e.front, hof: false });
        if (F.axis === 'x') { addGlas({ x0: a, x1: b, y0: F.fixed + T - 0.04, y1: F.fixed + T }, zb, L); addGlas({ x0: a, x1: a + 0.04, y0: F.fixed, y1: F.fixed + T }, zb, L); addGlas({ x0: b - 0.04, x1: b, y0: F.fixed, y1: F.fixed + T }, zb, L); }
        else { addGlas({ x0: F.fixed + T - 0.04, x1: F.fixed + T, y0: a, y1: b }, zb, L); addGlas({ x0: F.fixed, x1: F.fixed + T, y0: a, y1: a + 0.04 }, zb, L); addGlas({ x0: F.fixed, x1: F.fixed + T, y0: b - 0.04, y1: b }, zb, L); }
        // Balkontür in der Wand dahinter, auf FOK dieses Geschosses (statt Fenster)
        const door = F.axis === 'x' ? { x0: dc - 0.5, x1: dc + 0.5, y0: F.fixed - 0.04, y1: F.fixed + 0.04 } : { x0: F.fixed - 0.04, x1: F.fixed + 0.04, y0: dc - 0.5, y1: dc + 0.5 };
        addTuer(door, z0, L, false);
      }
      doorExcl.push({ axis: F.axis, fixed: F.fixed, lo: dc - 0.7, hi: dc + 0.7 }); } });

  // ---------- Fenster: nur optisch (nicht geprüft), an freien Wohn-Fassaden (Straße, Hof, Hoftrakt); NICHT an Grenz-/Feuermauern, nicht wo BB Straßenfenster verbietet ----------
  const fensterVerbot = new Set(VB.fensterVerbot || []);
  /* R226 (Eduard 14.12.2026): Fenster nach Gesetz – keine hinter Erkern (§ 84 Abs. 2 lit. a BO), Erker mit eigenen Fenstern vorne; Abstand zur Feuermauer laut GB-47 und Wandstreifen zwischen Fenstern übereinander laut GB-48 (OIB-RL 2); Belichtung GB-49 nur Hinweis, nicht gerechnet.
     Fenstergröße 1,0 × 1,35 m und Raster ≈ 3,2 m bleiben Darstellungs-ANNAHME (R216). rand = Abstand der Fassaden-Enden (Feuermauer) zum Fensterfeld; null = kein Feuermauer-Ende (Erker, Innenecke). */
  const FEUER_M = GBW('GB-47').abstand_oeffnung_brandwand_m, WAND_M = GBW('GB-48').wandstreifen_m, mg = 0.6;   // GB-47 Abstand Öffnung ↔ brandabschnittsbildende Wand · GB-48 deckenübergreifender Wandstreifen (vorsichtig auf alle Geschoße angewendet) · mg = Darstellungs-ANNAHME (R216)
  if (!(FEUER_M > 0 && WAND_M > 0)) throw new Error('Gesetzbuch: GB-47/GB-48 ohne Wert');
  const win = (axis, fixed, outSign, lo, hi, w, rand = mg, Lab = 0) => { const span = hi - lo; if (span < 1.2) return; const n = Math.max(1, Math.round(span / 3.2)), ww = 1.0, wh = Math.min(1.35, (Math.min(w.eg, geo.P.geschoss) + geo.P.geschoss) / 2 - WAND_M), d = 0.05; if (wh < 0.5) return;
    for (let L = Lab; L < w.nV; L++) { const base = L ? w.eg + (L - 1) * geo.P.geschoss : 0, zc = base + (L ? geo.P.geschoss : w.eg) / 2;
      for (let i = 0; i < n; i++) { const tt = lo + (i + 0.5) / n * span, a = outSign > 0 ? fixed : fixed - d, b = outSign > 0 ? fixed + d : fixed;
        if (doorExcl.some(dd => dd.axis === axis && Math.abs(dd.fixed - fixed) < 0.15 && tt > dd.lo && tt < dd.hi)) continue;   // an einer Balkontür kein Fenster
        if (L >= 1 && Math.abs(fixed) < 0.15 && erkerExcl.some(x => x.axis === axis && tt + ww / 2 > x.lo && tt - ww / 2 < x.hi)) continue;   // R226: hinter dem Erker kein Fenster
        const feuer = rand == null ? null : rand + Math.min(tt - ww / 2 - lo, hi - tt - ww / 2); if (feuer != null && feuer < FEUER_M) continue;   // R226: ≥ 0,5 m von der Feuermauer
        const rc = axis === 'x' ? { x0: tt - ww / 2, x1: tt + ww / 2, y0: a, y1: b } : { y0: tt - ww / 2, y1: tt + ww / 2, x0: a, x1: b };
        addBox(rc, zc - wh / 2, zc + wh / 2, C.fenster, L, { cat: 'fenster', wing: w.name, hof: w.hof, feuer, spalte: axis + fixed.toFixed(2) + '/' + tt.toFixed(2) }); } } };
  nh.forEach(w => { const sperre = [...fensterVerbot].some(v => w.name.includes(v));
    if (istEck(w) || Hw === w) {   // Eck-Flügel: zwei Straßenfassaden (x=0, y=0), zwei Hoffassaden (x=TH, y=TNg); Enden = Grenzmauer
      if (!sperre) win('y', 0, -1, mg, bY - mg, w);        // Straße (x=0-Kante läuft in y)
      if (!sperre) win('x', 0, -1, mg, bX - mg, w);        // Straße (y=0-Kante läuft in x)
      win('y', TH, +1, TNg + mg, bY - mg, w);              // Hoffassade x=TH (freier Teil)
      win('x', TNg, +1, TH + mg, bX - mg, w);              // Hoffassade y=TNg (freier Teil)
    } else {   // gerader Straßentrakt: Straße y=0, Hof y=T; Seitenwände x=0/x=front = Grenzmauer (keine Fenster)
      const ox = mehr ? w.x0 : 0; if (!sperre) win('x', 0, -1, ox + mg, ox + w.front - mg, w);
      win('x', w.tiefe, +1, ox + mg, ox + w.front - mg, w);
    } });
  erkerExcl.forEach(x => win(x.axis, -x.aus, -1, x.lo + 0.3, x.hi - 0.3, x.w, null, 1));   // R226: Erker-Fenster vorne (seitlich erst ab 1,6 m Ausladung möglich – kommt nicht vor)
  // Hoftrakt: Fenster zur Hofseite (Front) + Seiten (offener Garten); Rückseite = Grundgrenze (keine)
  geo.wings.filter(w => w.hof).forEach((w, i) => { const f = hofFoot[i]; if (!f) return;
    win('x', f.y0, -1, f.x0 + mg, f.x1 - mg, w);           // Hofseite
    win('y', f.x0, -1, f.y0 + mg, f.y1 - mg, w);           // linke Seite (offener Garten)
    win('y', f.x1, +1, f.y0 + mg, f.y1 - mg, w); });        // rechte Seite

  // ---------- eigene Orbit-Steuerung (keine Bibliothek) ----------
  const target = new THREE.Vector3(...(() => { const c = falt ? gesamtC : lage === 'vereinfacht' ? loc2world0(bX / 2, streetDepth / 2) : loc2world0((minLX + maxLX) / 2, maxLY / 2); return [c[0], 9, -c[1]]; })());
  const R0 = Math.min(360, Math.max(55, Math.max(maxLX - minLX, maxLY) * 2.4, lage === 'vereinfacht' && !falt ? bX * 1.5 : 0));   // vereinfachte Lage: ganzer Baukörper im Bild
  const orbit = { r: R0, phi: 1.05, theta: Math.PI * 0.8 };
  /* R228: im Hochformat (Handy) rückt die Kamera weiter weg, damit der Baukörper ganz im Bild bleibt – nur Darstellung */
  const hoch = () => { const a = W() && H() ? W() / H() : 1; return a < 0.9 ? 0.9 / a : 1; };
  const applyCam = () => { const rr = orbit.r * hoch(); cam.position.set(target.x + rr * Math.sin(orbit.phi) * Math.cos(orbit.theta), target.y + rr * Math.cos(orbit.phi), target.z + rr * Math.sin(orbit.phi) * Math.sin(orbit.theta)); cam.lookAt(target); };
  let drag = null; const el = rnd.domElement;
  el.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, pan: e.button === 2 || e.shiftKey }; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
    if (drag.pan) { const s = orbit.r * 0.0016; const right = new THREE.Vector3().subVectors(cam.position, target).cross(cam.up).normalize(); target.addScaledVector(right, -dx * s); target.y += dy * s * 0.8; }
    else { if (ui.gedreht) { ui.gedreht(); ui.gedreht = null; } orbit.theta += dx * 0.008; orbit.phi = Math.max(0.12, Math.min(1.52, orbit.phi - dy * 0.008)); } applyCam(); });
  horch(window, 'pointerup', () => drag = null); horch(window, 'pointercancel', () => drag = null);
  const clampR = v => Math.max(18, Math.min(Math.max(180, R0), v));
  // Rad OHNE Zusatztaste = normales Seiten-Scrollen (baut Geschoße auf, kein preventDefault).
  // Rad MIT Strg/⌘ (auch Trackpad-Pinch) = zoomen. So beißen sich Scrollen und Zoomen nicht mehr.
  el.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); orbit.r = clampR(orbit.r * (1 + Math.sign(e.deltaY) * 0.09)); applyCam(); }, { passive: false });
  if (!eingebettet) horch(window, 'keydown', e => { if (e.key === '+' || e.key === '=') { orbit.r = clampR(orbit.r / 1.1); applyCam(); } else if (e.key === '-' || e.key === '_') { orbit.r = clampR(orbit.r * 1.1); applyCam(); } });
  el.addEventListener('contextmenu', e => e.preventDefault());

  // ---------- Scroll-Aufbau Geschoß für Geschoß ----------
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setBuild = frac => { const shown = reduce ? maxL + 1 : Math.round(frac * (maxL + 1) + 1e-6); levelObjs.forEach(l => l && l.mesh.forEach(m => m.visible = l.L < shown)); if (ui.stand) ui.stand(Math.min(shown, maxL + 1), maxL + 1, reduce); };
  const onScroll = () => { const h = document.body.scrollHeight - innerHeight; setBuild(h > 0 ? scrollY / h : 1); };
  if (!eingebettet) horch(window, 'scroll', onScroll, { passive: true }); setBuild(reduce ? 1 : 0);

  const passen = () => { if (!W() || !H()) return; cam.aspect = W() / H(); cam.updateProjectionMatrix(); rnd.setSize(W(), H()); applyCam(); }; horch(window, 'resize', passen);
  applyCam();
  let lebt = true, sichtbar = true; (function loop() { if (!lebt) return; requestAnimationFrame(loop); if (sichtbar) rnd.render(scene, cam); })();

  // ---------- Hooks für Screenshots / Prüfung ----------
  window.__view = name => { if (name === 'oben') { orbit.r = R0; orbit.phi = 0.72; orbit.theta = Math.PI * 0.82; } else if (name === 'seite') { orbit.r = R0 * 1.05; orbit.phi = 1.4; orbit.theta = Math.PI * 1.02; } setBuild(1); applyCam(); };
  const placed = geo.wings.filter(w => w.hof || w.x0 < 1e4);
  window.__info = { adresse, eck: isEck, zonen: placed.map(w => ({ name: w.name, hof: w.hof, ghS: w.ghS, nV: w.nV, dg: w.dg, grundflaeche: +((w.x1 - w.x0) * (w.y1 - w.y0)).toFixed(1) })), hofOffen: +r.w.hof.toFixed(1), vorbau: r.w.vorbau, geschosse: r.w.geschosse, dg: r.w.dg, parcelA: +parcelA.toFixed(1), grundbuch: grundFl, abwParzelle: +abw.toFixed(2), straßenkante: +strasseLen.toFixed(2), bbox: [+bX.toFixed(1), +bY.toFixed(1)], maxL };
  const zonenTxt = placed.map(w => `${w.hof ? 'Hoftrakt' : w.name.replace('Flügel ', 'Str. ').replace('Trakt Trakt', 'Str.').replace(' (mit Ecke)', '')} ${w.ghS} m`).join(' · ');
  const vbTxt = (VB.erker.length ? 'Erker ' + VB.erker.map(e => e.len.toFixed(1) + '×' + e.aus.toFixed(1) + ' m').join(', ') : 'keine Erker') + ' · ' + (VB.balkon.length ? 'Balkon ' + VB.balkon.map(e => e.len.toFixed(1) + '×' + e.tiefe.toFixed(1) + ' m').join(', ') + ' (≥' + (VB.balkon[0] ? VB.balkon[0].abstand : 3) + ' m Nachbarabstand)' : 'keine Balkone');
  // Überschneidungs-Check: Balkon (inkl. Geländer) gegen jeden anderen Baukörper (v. a. Hoftrakt)
  { const bau = allBoxes.filter(x => x.cat === 'bau'), balk = allBoxes.filter(x => x.cat === 'balkon'); let inKoerper = 0, inHoftrakt = 0, maxov = 0; const det = [];
    balk.forEach(v => bau.forEach(x => { if (x.wing === v.wing) return; const ov = overlapVol(v, x); if (ov > 0.02) { inKoerper++; maxov = Math.max(maxov, ov); if (x.hof) { inHoftrakt++; det.push(`${v.wing} → Hoftrakt ${ov.toFixed(2)} m³`); } } }));
    const nBalk = allBoxes.filter(x => x.cat === 'balkon').length, nBT = allBoxes.filter(x => x.cat === 'tuerB').length, nTT = allBoxes.filter(x => x.cat === 'tuerT').length;
    const terrMit = terrListe.filter(t => t.tuer), terrOhne = terrListe.filter(t => !t.tuer); let terrInKoerper = 0;
    allBoxes.filter(x => x.cat === 'terrasse').forEach(v => bau.forEach(x => { if (overlapVol(v, x) > 0.02) terrInKoerper++; }));
    const fen = allBoxes.filter(x => x.cat === 'fenster'), erk = allBoxes.filter(x => x.cat === 'erker'); let fInErker = 0, fInBalkon = 0, wandMin = null; const sp = {};
    fen.forEach(f => { if (erk.some(x => overlapVol(f, x) > 1e-4)) fInErker++; if (balk.some(x => overlapVol(f, x) > 1e-4)) fInBalkon++; (sp[f.spalte] || (sp[f.spalte] = [])).push(f); });
    Object.values(sp).forEach(a => { a.sort((p, q) => p.z0 - q.z0); for (let i = 1; i < a.length; i++) { const g = a[i].z0 - a[i - 1].z1; if (wandMin == null || g < wandMin) wandMin = g; } });
    // a) kein Teil in der Luft: jedes Anbauteil (Balkon, Tür, Terrasse, Erker, Fenster) erscheint frühestens mit dem Baukörper-Geschoß auf seiner Höhe
    const ebeneBei = z => { const L = bau.filter(x => z >= x.z0 - 0.01 && z < x.z1 - 0.01).map(x => x.L); return L.length ? Math.min(...L) : null; };
    const schwebend = allBoxes.filter(x => x.cat !== 'bau').filter(x => { const Lb = ebeneBei(x.cat === 'terrasse' ? x.z0 + 0.3 : x.z0 + 0.05); return Lb != null && x.L < Lb; }).length;
    window.__pruef = { fenster: fen.length, fensterInErker: fInErker, fensterInBalkon: fInBalkon, feuermauerSoll: FEUER_M, wandSoll: WAND_M, fensterFeuermauerUnter05: fen.filter(f => f.feuer != null && f.feuer < FEUER_M - 1e-6).length, fensterFeuermauerMin: fen.filter(f => f.feuer != null).reduce((m, f) => m == null || f.feuer < m ? f.feuer : m, null), fensterWandUebereinanderMin: wandMin == null ? null : +wandMin.toFixed(2), erkerFenster: fen.filter(f => f.feuer == null).length, schwebend,
      balkonInKoerper: inKoerper, balkonInHoftrakt: inHoftrakt, maxOverlap_m3: +maxov.toFixed(3), details: det.slice(0, 8),
      balkonSegmente: nBalk, balkonTueren: nBT, balkoneOhneTuer: nBalk - nBT, terrassen: terrMit.length, terrassenTueren: nTT, terrassenOhneTuer: terrMit.length - nTT, terrassenM2: +terrMit.reduce((a, t) => a + t.m2, 0).toFixed(2), terrassenRechnerM2: +geo.wings.filter(w => w.hof || w.x0 < 1e4).reduce((a, w) => a + (w.terrassen || []).reduce((b, t) => b + t.m2, 0), 0).toFixed(2), terrassenKleinM2: +terrKlein.toFixed(2), dachOhneZugang: terrOhne.length, dachOhneZugangM2: +terrOhne.reduce((a, t) => a + t.m2, 0).toFixed(2), terrasseInKoerper: terrInKoerper, terrassenFarbe: '#' + C.terrasse.toString(16), gartenFarbe: '#' + C.garten.toString(16), terrListe,
      balkonAnteil: VB.balkon.map(e => ({ front: e.front, len: +e.len.toFixed(2), fassade: +e.fassade.toFixed(2), prozent: +(100 * e.len / e.fassade).toFixed(1) })) }; }
  if (ui.kopf) ui.kopf(`<b>${adresse}</b> · bebaut: ${zonenTxt} · ${r.w.geschosse} G + ${r.w.dg} DG · <span style="color:#3f7d33">Garten/Hof grün ${r.w.hof.toFixed(0)} m²</span> · <span style="color:#5f6973">Terrassen grau, je eine Tür</span> · <span style="color:#5a6e82">${vbTxt} · Glasgeländer 1,10 m</span> · Fenster nur angedeutet · Grundstück ${parcelA.toFixed(0)} m² (Abw ${abw.toFixed(2)} %)`);
  window.__ready = true;

  // ---------- Optik „Linien hell auf Blau“ (wie der Abschnitt „Der Plan wird zum Haus“): Flächen in Blautönen, Kanten beige, Baulinie rot gestrichelt ----------
  if (blau) { const F = { [C.voll]: 0x123C72, [C.dg]: 0x1B4A86, [C.gv]: 0x123C72, [C.terrasse]: 0x2A5C9C, [C.garten]: 0x0E3162, [C.bebaut]: 0x123C72, [C.kg]: 0x0E3162, [C.erker]: 0x1B4A86, [C.balkon]: 0x2A5C9C, [C.fenster]: 0x0A2850, [C.tuer]: 0xEFE6D6, [C.glas]: 0xA9C3DD };
    world.traverse(o => { if (o.isLineSegments) { o.material = new THREE.LineBasicMaterial({ color: 0xEFE6D6, transparent: true, opacity: 0.85 }); return; } if (!o.isMesh) return; const alt = o.material, hex = alt.color.getHex();
      o.material = new THREE.MeshBasicMaterial({ color: F[hex] != null ? F[hex] : 0x123C72, transparent: alt.transparent, opacity: alt.transparent ? Math.min(alt.opacity, 0.35) : 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); o.castShadow = o.receiveShadow = false; });
    const rot = (a, b) => { const g = new THREE.BufferGeometry().setFromPoints([to3(a, 0.5), to3(b, 0.5)]), l = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xEB2F33, dashSize: 1.2, gapSize: 0.7 })); l.computeLineDistances(); world.add(l); };
    if (falt) falt.forEach(f => rot(loc2world(f.x0 + 0.01, 0), loc2world(f.x1 - 0.01, 0))); else rot(loc2world(-3, 0), loc2world(strasseLen + 3, 0)); if (isEck) rot(loc2world(0, -3), loc2world(0, bY + 3)); }
  if (eingebettet) el.style.touchAction = 'pan-y';   // Berührung: senkrecht wischen blättert die Seite, waagrecht ziehen dreht
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(passen) : null; if (ro) ro.observe(wrap);
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(E => { sichtbar = E.some(e => e.isIntersecting); }) : null; if (io) io.observe(wrap);
  return { setBuild, get lage() { return lage; }, geschosse: maxL + 1, info: window.__info, pruef: window.__pruef,
    ansicht: n => window.__view(n), winkel: () => orbit.theta,
    ende() { lebt = false; horcher.forEach(([z, a, f, o]) => z.removeEventListener(a, f, o)); if (ro) ro.disconnect(); if (io) io.disconnect(); rnd.dispose(); rnd.domElement.remove(); } };
}
