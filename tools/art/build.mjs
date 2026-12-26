import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2]; const only = process.argv[3]?.split(',');
mkdirSync(out, { recursive: true });
const all = {};
for (const m of ['letters', 'pictures', 'maps']) { try { Object.assign(all, Object.values(await import(`./${m}.mjs`))[0]); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; } }
let n = 0; for (const [id, f] of Object.entries(all)) { if (only && !only.includes(id)) continue; writeFileSync(`${out}/${id}.html`, await f()); n++; }
console.log(n, 'pages');
