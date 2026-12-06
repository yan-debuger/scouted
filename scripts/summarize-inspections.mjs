// Turn WebStorm's inspect.sh JSON output into a short Markdown summary (project files only).
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
const rows = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json') && !x.includes('_aggregate'))) {
  let data; try { data = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
  const probs = Array.isArray(data) ? data : data.problems ?? [];
  for (const p of probs) {
    const file = String(p.file ?? '').replace('file://$PROJECT_DIR$/', '');
    if (!file || file.includes('node_modules') || file.startsWith('dist/')) continue;
    rows.push({ insp: f.replace('.json', ''), file, line: p.line ?? '', sev: p.problem_class?.severity ?? p.severity ?? '', desc: String(p.description ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').slice(0, 140) });
  }
}
const by = {};
for (const r of rows) (by[r.insp] ??= []).push(r);
console.log(`# WebStorm inspection summary\n\nGenerated ${new Date().toISOString()} from \`inspect.sh\` (Project Default profile). ${rows.length} findings in project files.\n`);
console.log('| Inspection | Count |\n|---|---|');
for (const [k, v] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) console.log(`| ${k} | ${v.length} |`);
console.log('\n## Findings\n');
for (const r of rows) console.log(`- **${r.insp}** \`${r.file}:${r.line}\` ${r.desc}`);
