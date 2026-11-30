/* R191 Vektor vor Raster: aus den Vektor-Paketen eines Plandokuments die kleine Datei daten/vektor/pd<nr>.json bauen –
   je Bauplatz (KG + Grundstücksnummern) nur die Eingaben, die maske.js braucht. Keine Geometrie.
   node tools/rechner/vektor_bauen.mjs <pd> <zuordnung.json> <paket-wurzel>   (Pakete und Zuordnung liegen außerhalb des Repos) */
import fs from 'node:fs'; import path from 'node:path'; import { ausPaket, klassen } from './paket_eingang.mjs';
const [pd, zu, wurzel] = process.argv.slice(2), R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
if (!/^[0-9]{3,5}$/.test(pd || '') || !zu || !wurzel) { console.error('Aufruf: vektor_bauen.mjs <pd> <zuordnung.json> <paket-wurzel>'); process.exit(2); }
const RO = { I: 1, II: 2, III: 3, IV: 4, V: 5 }, BKMAX = Object.fromEntries(Object.entries(J(R + '/daten/gesetzbuch.json').eintraege.find(e => e.id === 'GB-06').werte).filter(([k]) => RO[k]).map(([k, v]) => [RO[k], v[1]]));
const rund = o => Array.isArray(o) ? o.map(rund) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => [k, rund(v)])) : typeof o === 'number' ? Math.round(o * 100) / 100 : o;
const B = J(zu).map(z => { const p = J(path.join(wurzel, z.ordner, 'paket.json')), E = ausPaket(p, klassen(z), {}, BKMAX); delete E.eckModell; return { kg: String(p.kg).replace(/^0+/, ''), gnr: [...new Set([...p.gnr, ...(p.hofparzellen || [])])].sort(), adressen: p.adressen, m2: E.bauplatz, E: rund(E) }; });
const tag = f => { const d = fs.statSync(f).mtime; return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, paketstand = [zu, ...J(zu).map(z => path.join(wurzel, z.ordner, 'paket.json'))].map(tag).sort().pop();   // Paketstand = jüngste Änderung an Zuordnung/Paketen, getrennt vom Baudatum
const out = { pd, regel: 'R191', quelle: 'Vektor-Plandokument PD ' + pd + ' ∩ Kataster (Planzahlen)', paketstand, gebaut: new Date().toISOString().slice(0, 10), hinweis: 'Nur Eingaben des Rechners je Bauplatz, keine Geometrie', bauplaetze: B };
fs.mkdirSync(R + '/daten/vektor', { recursive: true }); fs.writeFileSync(R + '/daten/vektor/pd' + pd + '.json', JSON.stringify(out));
const ix = R + '/daten/vektor/index.json', I = fs.existsSync(ix) ? J(ix) : { regel: 'R191', dateien: [] }; if (!I.dateien.includes('pd' + pd + '.json')) I.dateien.push('pd' + pd + '.json'); fs.writeFileSync(ix, JSON.stringify(I, null, 1) + '\n');
console.log(B.length + ' Bauplätze · ' + fs.statSync(R + '/daten/vektor/pd' + pd + '.json').size + ' Bytes');
