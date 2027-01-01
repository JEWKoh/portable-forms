// Every package in package-lock.json, also the indirect ones, must have a licence from this list. Run: node scripts/check-licences.mjs
import { readFileSync } from 'node:fs';

const ALLOWED = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'BlueOak-1.0.0', '0BSD']);
/** Only for tools that are not shipped with the app: axe for the tests and Lightning CSS for the build. */
const ALLOWED_FOR_TOOLS = new Set([...ALLOWED, 'MPL-2.0']);

const file = process.argv[2] ?? 'package-lock.json';
const packages = Object.entries(JSON.parse(readFileSync(file, 'utf8')).packages ?? {}).filter(([path, p]) => path.includes('node_modules/') && !p.link);
const wrong = packages.filter(([, p]) => !(p.dev ? ALLOWED_FOR_TOOLS : ALLOWED).has(p.license));

for (const [path, p] of wrong) console.error(`${path} ${p.version ?? ''}: ${p.license ?? 'no licence named'}${p.dev ? ' (tool)' : ''}`);
if (packages.length === 0 || wrong.length > 0) {
  console.error(packages.length === 0 ? `No packages found in ${file}.` : `${wrong.length} of ${packages.length} packages need a decision in DECISIONS.md.`);
  process.exit(1);
}
console.log(`Licences OK: ${packages.length} packages.`);
