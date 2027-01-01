// Is this version as smooth as the last one, and if not, where? (docs/dev/perf.md, "Is it still smooth?")
//   pnpm smooth                      plays the scenes, compares with the stored reference; ends with 1 if something is worse
//   pnpm smooth -- --accept          stores the result as the new reference
//   pnpm smooth -- --against=<ref>   builds and plays that git state first and compares with it instead
//   … --world=<world> --against-world=<world>   a world for each side: its name on the rig, or with --here a folder
//   … --of=<ref>                   plays that git state instead of this one
// It plays on the test rig (RIG_RUN names the script that sends a tree there); --here plays on this machine instead.
// Options: --scenes=walk,race  --off=<switch,…> (without these parts, to find a culprit)  --profile (what the longest pictures were busy with; its times are not for comparing)  --rides=2 (the better of two)  --resume (goes on after a cut: fetches what the rig has played meanwhile)  --label=<name of the version>  --no-build  --judge (nothing is played, the last result is judged again)
// Ends with 0 = as smooth, 1 = worse, 2 = no result.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { GAME_DATA } from '../paths.mjs';
import { regionDir } from '../region.mjs';
import { ROOT, args, outFile } from './lib.mjs';
import { join as joined, judge, unplayed } from './smooth-judge.mjs';

const o = args();
const region = regionDir(ROOT);
const plan = JSON.parse(readFileSync(join(region, 'perf/smooth.json'), 'utf8'));
const limits = Object.fromEntries(plan.scenes.map((s) => [s.id, s.limits ?? {}]));
const REFERENCES = join(ROOT, 'tools/perf/smooth-reference');
const RESULT = 'smooth-measured.json';
const git = (...a) => spawnSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).stdout.trim();
const nothing = (why) => {
  console.error(`\nNo result: ${why}`);
  process.exit(2);
};

/** The rig's world on which the stored reference was played. */
function lastWorld() {
  const all = readdirSync(REFERENCES).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(REFERENCES, f), 'utf8')));
  return all.sort((a, b) => b.at.localeCompare(a.at))[0]?.worldName;
}

const read = (f) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null);
/** What a ride played and as which run of the rig, kept beside its result: `--resume` takes only a ride of the same kind. */
const NOTE = 'ride.json';

/**
 * Plays the scenes with the code of a tree, on the rig or here; result and pictures end up in `into`. Each ride is a run of
 * its own that goes on without this machine; `--resume` keeps the rides that are here and fetches the one that is under way.
 */
function measure(tree, into, world = o.world) {
  const code = spawnSync('git', ['-C', tree, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  if (!o.here) world ||= process.env.RIG_WORLD || lastWorld();
  if (!o.resume) rmSync(into, { recursive: true, force: true });
  const options = ['scenes', 'off', 'profile', 'no-build'].filter((k) => o[k] !== undefined).map((k) => (o[k] === true ? `--${k}` : `--${k}=${o[k]}`));
  const kind = [code, world ?? '', ...options].join(' ');
  const runs = [];
  for (let n = 1; n <= (Number(o.rides) || 1); n++) {
    const folder = join(into, `ride-${n}`);
    const note = read(join(folder, NOTE));
    const same = note?.kind === kind;
    if (same && existsSync(join(folder, RESULT))) console.log(`ride ${n} is there already`);
    else ride(tree, folder, { world, code, kind, options, under: same ? note.run : null });
    runs.push(read(join(folder, RESULT)));
  }
  return { ...joined(runs), worldName: o.here ? null : world };
}

function ride(tree, into, { world, code, kind, options, under }) {
  let from = join(tree, 'test-results/perf');
  const fresh = (run) => {
    rmSync(into, { recursive: true, force: true });
    mkdirSync(into, { recursive: true });
    writeFileSync(join(into, NOTE), JSON.stringify({ kind, run }));
  };
  if (!o.here) {
    const fetched = join(into, 'rig');
    from = join(fetched, 'test-results/perf');
    let run = under;
    let status = run ? fetch(run, fetched) : UNKNOWN;
    if (status === UNKNOWN) {
      run = send(tree, world, options);
      fresh(run);
      status = fetch(run, fetched);
    }
    if (status === 11 || status === 13) nothing(`run ${run} is still under way or the rig does not answer. The same command with --resume fetches it`);
    if (status !== 0 || !existsSync(join(from, RESULT))) {
      rmSync(join(into, NOTE), { force: true }); // it ended badly: --resume plays it again
      nothing(`run ${run} on the rig ended with ${status}; its output is in ${fetched}`);
    }
  } else {
    fresh(null);
    for (const old of [RESULT, 'smooth']) rmSync(join(from, old), { recursive: true, force: true });
    const r = spawnSync(process.execPath, ['tools/perf/smooth-measure.mjs', ...options], { cwd: tree, stdio: 'inherit', env: { ...process.env, CODE: code, ...(world && { SMOOTH_WORLD: resolve(world) }) } });
    if (r.status !== 0 || !existsSync(join(from, RESULT))) nothing(r.status === 75 ? 'no free place in the queue, nothing was played' : `the run ended with ${r.status}`);
  }
  for (const f of ['smooth', RESULT]) renameSync(join(from, f), join(into, f)); // the result last: it says that the ride is complete
}

const UNKNOWN = 12; // the rig does not know the run (any more)
const rig = (name) => {
  const file = name === 'run' ? process.env.RIG_RUN || join(GAME_DATA, 'tools/mini-run.sh') : process.env.RIG_FETCH || join(GAME_DATA, 'tools/mini-fetch.sh');
  if (!existsSync(file)) nothing(`no rig: ${file} is missing (RIG_RUN=<script>, RIG_FETCH=<script>). --here plays on this machine: it needs a quiet one`);
  return file;
};

/** Puts a ride into the rig's queue and gives the name of the run; from then on it needs this machine no more. */
function send(tree, world, options) {
  if (!world) nothing('say which world of the rig to use: --world=<name> or RIG_WORLD=<name>');
  rig('fetch');
  const r = spawnSync(rig('run'), ['--detach', '--tree', tree, '--world', world, '--no-server', '--limit', '2700', '--wait', '14400', '--', 'node', 'tools/perf/smooth-measure.mjs', ...options], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  process.stdout.write(r.stdout ?? '');
  const run = /run id (\S+)/.exec(r.stdout ?? '')?.[1];
  // without an answer the run may have started all the same: then its name is worth keeping, and fetching it tells
  if (!run) nothing(`the ride could not be sent to the rig (${r.status})`);
  return run;
}

/** Waits for a run and brings its results: 0 when it went well, 11 under way, 12 unknown, 13 no answer, else the run's own code. */
const fetch = (run, into) => spawnSync(rig('fetch'), [run, '--out', into, '--wait', '18000'], { stdio: 'inherit' }).status ?? 13;

/** A tree of another git state with this state's measuring tools and the same world. */
function other(ref) {
  const sha = git('rev-parse', '--verify', `${ref}^{commit}`);
  if (!sha) nothing(`git knows no "${ref}"`);
  const tree = join(ROOT, 'dist/against', basename(ROOT)); // the rig knows a tree by this name: only what differs has to travel
  git('worktree', 'remove', '--force', tree);
  const made = spawnSync('git', ['-C', ROOT, 'worktree', 'add', '--detach', tree, sha], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (made.status !== 0) nothing(`no tree of ${ref} could be made`);
  process.on('exit', () => git('worktree', 'remove', '--force', tree));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(2));
  const tools = readdirSync(join(ROOT, 'tools/perf')).filter((f) => /^(lib|legs|smooth.*)\.(mjs|json)$/.test(f)).map((f) => `tools/perf/${f}`);
  for (const f of [...tools, join('regions', basename(region), 'perf')]) cpSync(join(ROOT, f), join(tree, f), { recursive: true });
  for (const f of ['public/world', 'public/world-full', 'public/overview', 'public/audio/world', 'node_modules']) {
    const own = join(ROOT, f);
    if (!lstatSync(own, { throwIfNoEntry: false }) || lstatSync(join(tree, f), { throwIfNoEntry: false })) continue;
    symlinkSync(lstatSync(own).isSymbolicLink() ? readlinkSync(own) : own, join(tree, f));
  }
  return { tree, name: `${ref} (${sha.slice(0, 8)})` };
}

const slug = (m) => m.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** The stored result of this machine, or of another one: then only its counters are compared. */
function stored(machine) {
  const own = join(REFERENCES, `${slug(machine)}.json`);
  const file = existsSync(own) ? own : readdirSync(REFERENCES).filter((f) => f.endsWith('.json')).map((f) => join(REFERENCES, f))[0];
  return file ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

const label = () => o.label || `${git('describe', '--tags', '--always')}${git('status', '--porcelain', '--untracked-files=no') ? ' with changes' : ''}`;
const here = outFile('smooth-now');
let reference = null;
let beside = null;
if (o.against && !o.judge) {
  const { tree, name } = other(String(o.against));
  beside = outFile('smooth-against');
  console.log(`first ${name}, then this state`);
  reference = { ...measure(tree, beside, o['against-world'] || o.world), label: name };
}
const own = () => {
  if (!o.of) return { ...measure(ROOT, here), label: label() };
  const { tree, name } = other(String(o.of));
  return { ...measure(tree, here), label: o.label || name };
};
const now = o.judge ? JSON.parse(readFileSync(join(here, RESULT), 'utf8')) : own();
writeFileSync(join(here, RESULT), JSON.stringify(now, null, 1));
reference ??= stored(now.machine);

const rows = judge(now, reference, { limits });
const strange = unplayed(now, reference);
const failed = rows.filter((r) => r.fails);
const skipped = rows.filter((r) => r.verdict.startsWith('not judged'));
const show = (v) => (v === null || v === undefined ? '-' : String(v));
const sceneCount = Object.keys(now.scenes).length;
const lines = [
  strange.length ? `NO CLEAR ANSWER: ${strange.length} of ${sceneCount} scenes did not play as planned.` : failed.length ? `NOT AS SMOOTH: ${failed.length} numbers in ${new Set(failed.map((r) => r.scene)).size} of ${sceneCount} scenes are worse.` : reference ? 'AS SMOOTH as the reference.' : 'Nothing to compare with yet: store this result with --accept.',
  ...strange,
  ...failed.map((r) => `${r.title}: ${r.name} ${show(r.was)} -> ${show(r.now)}`),
  ...(skipped.length ? [`${skipped.length} times were not judged: ${[...new Set(skipped.map((r) => r.verdict.replace('not judged, ', '')))].join('; ')}.`] : []),
  ...(reference && reference.world !== now.world ? ['The world is not the one of the reference: differences may come from it.'] : []),
  ...Object.values(now.scenes).flatMap((s) => s.faults.map((f) => `${s.title}: ${f}`)),
];
const about = `This: ${now.label}. Compared with: ${reference?.label ?? 'nothing'}. ${now.machine.name}, ${now.rides === 1 ? 'one ride' : `the better of ${now.rides} rides`}, ${now.at.slice(0, 16).replace('T', ' ')} UTC. Other programs kept ${now.busyBefore} of ${now.machine.processors} processors busy before it.`;

const meaning = `Times compare version with version on the same quiet machine (${now.machine.name}). They are no promise of how smooth it is on another one, the owner's laptop for example.`;

let text = '';
for (const [id, s] of Object.entries(now.scenes)) {
  text += `\n${s.title} (${s.seconds} s, ${s.metres} m, ${s.ends.join(', ')})\n`;
  for (const r of rows.filter((r) => r.scene === id)) text += `  ${r.name.padEnd(48)}${show(r.was).padStart(9)}${show(r.now).padStart(9)}${((r.difference > 0 ? '+' : '') + show(r.difference)).padStart(9)}  ${r.verdict}\n`;
}
console.log(`${text}\n${lines.join('\n')}\n${about}\n${meaning}`);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const lastRide = (d) => readdirSync(d).filter((f) => f.startsWith('ride-')).sort().at(-1);
const pictures = (id) => [1, 2].flatMap((n) => [[here, 'this version'], ...(beside ? [[beside, 'before']] : [])].filter(([d]) => existsSync(join(d, lastRide(d), 'smooth', `${id}-${n}.jpg`))).map(([d, who]) => `<figure><a href="${basename(d)}/${lastRide(d)}/smooth/${id}-${n}.jpg"><img loading="lazy" src="${basename(d)}/${lastRide(d)}/smooth/${id}-${n}.jpg" alt=""></a><figcaption>${n === 1 ? 'at the start' : 'at the end'}, ${who}</figcaption></figure>`));
const colour = (r) => (r.fails ? 'bad' : r.verdict === 'PASS' || r.verdict === 'better' ? 'good' : 'open');
writeFileSync(outFile('smooth.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Is it still smooth?</title><style>
body{font:15px/1.45 system-ui,sans-serif;margin:24px auto;max-width:1100px;padding:0 16px;color:#1c1f22;background:#fff}
h1{font-size:24px}h2{font-size:18px;margin:36px 0 8px}p{max-width:75ch}ul{padding-left:20px}
table{border-collapse:collapse;width:100%}td,th{padding:3px 10px;border-bottom:1px solid #e3e5e8;text-align:right}td:first-child,th:first-child{text-align:left}
.good td:last-child{color:#1a6e34}.bad{background:#fde7e4}.bad td:last-child{color:#a3150a;font-weight:600}.open td:last-child{color:#6b7178}
.pictures{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}figure{margin:0}img{width:100%;display:block}figcaption{font-size:13px;color:#6b7178}
</style><h1>${esc(lines[0])}</h1><ul>${lines.slice(1).map((l) => `<li>${esc(l)}</li>`).join('')}</ul><p>${esc(about)}</p><p><strong>${esc(meaning)}</strong></p>
${Object.entries(now.scenes).map(([id, s]) => `<h2>${esc(s.title)}</h2><div class="pictures">${pictures(id).join('')}</div><table><tr><th>${s.seconds} s, ${s.metres} m</th><th>before</th><th>now</th><th>difference</th><th>verdict</th></tr>${rows.filter((r) => r.scene === id).map((r) => `<tr class="${colour(r)}"><td>${esc(r.name)}</td><td>${show(r.was)}</td><td>${show(r.now)}</td><td>${r.difference > 0 ? '+' : ''}${show(r.difference)}</td><td>${esc(r.verdict)}</td></tr>`).join('')}</table>`).join('\n')}</html>`);
console.log(`Page: ${outFile('smooth.html')}`);

if (o.accept) {
  if (o.scenes || o.off || o.profile || strange.length) nothing('a reference needs all scenes, played as planned');
  const { notes, ...kept } = now;
  mkdirSync(REFERENCES, { recursive: true });
  const file = join(REFERENCES, `${slug(now.machine)}.json`);
  writeFileSync(file, `${JSON.stringify(kept, null, 1)}\n`);
  console.log(`Stored as the reference: ${file}`);
  process.exit(0);
}
process.exit(strange.length ? 2 : failed.length ? 1 : 0);
