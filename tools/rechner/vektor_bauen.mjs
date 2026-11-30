/* R191 Vektor vor Raster: aus den Vektor-Paketen eines Plandokuments die kleine Datei daten/vektor/pd<nr>.json bauen –
   je Bauplatz (KG + Grundstücksnummern) nur die Eingaben, die maske.js braucht. Keine Geometrie.
   node tools/rechner/vektor_bauen.mjs <pd> <zuordnung.json> <paket-wurzel>   (Pakete und Zuordnung liegen außerhalb des Repos) */
import fs from 'node:fs'; import path from 'node:path'; import { ausPaket, klassen, teileAnzeige } from './paket_eingang.mjs';
const [pd, zu, wurzel] = process.argv.slice(2), R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
if (!process.argv.includes('--gk-test') && (!/^[0-9]{3,5}$/.test(pd || '') || !zu || !wurzel)) { console.error('Aufruf: vektor_bauen.mjs <pd> <zuordnung.json> <paket-wurzel>'); process.exit(2); }
const RO = { I: 1, II: 2, III: 3, IV: 4, V: 5 }, BKMAX = Object.fromEntries(Object.entries(J(R + '/daten/gesetzbuch.json').eintraege.find(e => e.id === 'GB-06').werte).filter(([k]) => RO[k]).map(([k, v]) => [RO[k], v[1]]));
const rund = o => Array.isArray(o) ? o.map(rund) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => [k, rund(v)])) : typeof o === 'number' ? Math.round(o * 100) / 100 : o;
/* EPSG:31256 (MGI Austria GK Ost: Bessel 1841, Mittelmeridian 16°20', Maßstab 1, Hochwert −5 000 000) → WGS84 (7-Parameter-Umrechnung der EPSG-Definition).
   Nur für den Umriss je Teil („im Plan zeigen“, R202); Genauigkeit gegen pyproj geprüft (< 0,1 m). */
const GK = (() => { const a = 6377397.155, f = 1 / 299.1528128, e2 = 2 * f - f * f, l0 = (16 + 20 / 60) * Math.PI / 180, aw = 6378137, fw = 1 / 298.257223563, e2w = 2 * fw - fw * fw;
  const T = [577.326, 90.129, 463.919], R = [5.137, 1.474, 5.297].map(v => v / 3600 * Math.PI / 180), m = 1 + 2.4232e-6;
  return (x, y) => { const N0 = y + 5000000, e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2)), mu = N0 / (a * (1 - e2 / 4 - 3 * e2 * e2 / 64 - 5 * e2 ** 3 / 256));
    const p1 = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 * e1 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + (151 * e1 ** 3 / 96) * Math.sin(6 * mu) + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu);
    const ep2 = e2 / (1 - e2), C1 = ep2 * Math.cos(p1) ** 2, T1 = Math.tan(p1) ** 2, N1 = a / Math.sqrt(1 - e2 * Math.sin(p1) ** 2), R1 = a * (1 - e2) / (1 - e2 * Math.sin(p1) ** 2) ** 1.5, D = x / N1;
    const phi = p1 - (N1 * Math.tan(p1) / R1) * (D * D / 2 - (5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4 / 24 + (61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6 / 720);
    const lam = l0 + (D - (1 + 2 * T1 + C1) * D ** 3 / 6 + (5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5 / 120) / Math.cos(p1);
    const Nn = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2), X = Nn * Math.cos(phi) * Math.cos(lam), Y = Nn * Math.cos(phi) * Math.sin(lam), Z = Nn * (1 - e2) * Math.sin(phi);
    const X2 = T[0] + m * (X - R[2] * Y + R[1] * Z), Y2 = T[1] + m * (R[2] * X + Y - R[0] * Z), Z2 = T[2] + m * (-R[1] * X + R[0] * Y + Z),   /* Drehung als Ortsvektor (wie +towgs84) */ p = Math.hypot(X2, Y2); let ph = Math.atan2(Z2, p * (1 - e2w));
    for (let i = 0; i < 6; i++) { const n = aw / Math.sqrt(1 - e2w * Math.sin(ph) ** 2); ph = Math.atan2(Z2 + e2w * n * Math.sin(ph), p); }
    return [Math.round(Math.atan2(Y2, X2) * 180 / Math.PI * 1e6) / 1e6, Math.round(ph * 180 / Math.PI * 1e6) / 1e6]; }; })();
const duenn = r => r.filter((p, i) => { if (i === 0 || i === r.length - 1) return true; const a = r[i - 1], b = r[i + 1], d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1); return d > 0.15; });   // Punkte näher als 0,15 m an der Sehne weglassen
const teileLL = L => L.map(t => { const { _ringe31256, ...o } = t; const o2 = rund(o); if (_ringe31256) o2.ring = _ringe31256.map(r => duenn(r).map(([x, y]) => GK(x, y))); return o2; });
if (process.argv.includes('--gk-test')) { console.log(JSON.stringify(process.argv.slice(process.argv.indexOf('--gk-test') + 1).map(s => GK(...s.split(',').map(Number))))); process.exit(0); }
const B = J(zu).map(z => { const p = J(path.join(wurzel, z.ordner, 'paket.json')), E = ausPaket(p, klassen(z), {}, BKMAX); delete E.eckModell; const zo = E.zoneOhne; const RE = rund(E); if (zo) RE.zoneOhne = Math.round(zo * 1000) / 1000;   /* R134: Zonen-Anteil auf 3 Stellen (24,9 %) */ return { kg: String(p.kg).replace(/^0+/, ''), gnr: [...new Set([...p.gnr, ...(p.hofparzellen || [])])].sort(), adressen: p.adressen, m2: E.bauplatz, E: RE, teile: teileLL(teileAnzeige(p)) }; });
const tag = f => { const d = fs.statSync(f).mtime; return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, paketstand = [zu, ...J(zu).map(z => path.join(wurzel, z.ordner, 'paket.json'))].map(tag).sort().pop();   // Paketstand = jüngste Änderung an Zuordnung/Paketen, getrennt vom Baudatum
const out = { pd, regel: 'R191', quelle: 'Vektor-Plandokument PD ' + pd + ' ∩ Kataster (Planzahlen)', paketstand, gebaut: new Date().toISOString().slice(0, 10), hinweis: 'Nur Eingaben des Rechners je Bauplatz, keine Geometrie', bauplaetze: B };
fs.mkdirSync(R + '/daten/vektor', { recursive: true }); fs.writeFileSync(R + '/daten/vektor/pd' + pd + '.json', JSON.stringify(out));
const ix = R + '/daten/vektor/index.json', I = fs.existsSync(ix) ? J(ix) : { regel: 'R191', dateien: [] }; if (!I.dateien.includes('pd' + pd + '.json')) I.dateien.push('pd' + pd + '.json'); fs.writeFileSync(ix, JSON.stringify(I, null, 1) + '\n');
console.log(B.length + ' Bauplätze · ' + fs.statSync(R + '/daten/vektor/pd' + pd + '.json').size + ' Bytes');
