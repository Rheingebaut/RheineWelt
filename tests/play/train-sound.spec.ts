// Records what a rider hears: for each kind of train a stretch in the cab (from the seat, from outside, again from the seat), then
// from the platform as it leaves; and a stretch as a passenger. A measuring run, not a check of taste. Only when asked for:
//   REC=1 pnpm exec playwright test tests/play/train-sound.spec.ts        (RIDES=tram_pair,sbahn; RIG_OUT=<folder> for the files)
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { board } from './_trains';

/* eslint-disable @typescript-eslint/no-explicit-any */
test.skip(!process.env.REC, 'a measuring run: REC=1');
test.use({ viewport: { width: 960, height: 540 }, launchOptions: { args: [...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] } });

const OUT = process.env.RIG_OUT ?? 'test-results';
const RIDES = (process.env.RIDES ?? 'tram_pair,tram_low,tram_old,sbahn,sbahn:along,tram_pair:along').split(',');

/** A worklet on the effects bus and one on the radio's; keeps what it hears. */
const tap = (page: Page) => page.evaluate(async () => {
  const w = window as any;
  const { desk } = w.__game.radio;
  const ctx: AudioContext = desk.ctx;
  await ctx.resume();
  const code = `registerProcessor('keep', class extends AudioWorkletProcessor {
    constructor(){ super(); this.k=null; this.m=0; this.n=0; this.port.onmessage=(e)=>{ if(e.data==='go'){ this.k=[]; this.m=0; this.n=0; } else { const k=this.k??[]; this.k=null; this.port.postMessage({k,music:Math.sqrt(this.m/Math.max(1,this.n))}); } } }
    process([e,m]){ if(!this.k) return true; const o=new Int16Array(256); for(let j=0;j<128;j++){ const l=e?.[0]?.[j]??0, r=(e?.[1]??e?.[0])?.[j]??0; o[2*j]=Math.max(-1,Math.min(1,l))*32767; o[2*j+1]=Math.max(-1,Math.min(1,r))*32767; const q=m?.[0]?.[j]??0; this.m+=q*q; this.n++; } this.k.push(o); return true; } })`;
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  const node = new AudioWorkletNode(ctx, 'keep', { numberOfInputs: 2, numberOfOutputs: 1 });
  desk.effects.connect(node, 0, 0);
  desk.music.connect(node, 0, 1);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  node.connect(mute).connect(ctx.destination);
  w.__keep = node;
});

test('what a rider hears', async ({ page }) => {
  test.setTimeout(2_600_000);
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await page.routeWebSocket(/.*/, () => {});
  const begin = async (): Promise<void> => {
    await page.goto(`/?start=schloss&as=player&off=${process.env.OFF ?? 'overview,clock'}`);
    await page.waitForFunction(() => (window as any).__game?.isReady(), null, { timeout: 600_000 });
    await page.mouse.click(480, 270);
    await page.evaluate(() => { const g = (window as any).__game; g.start(true); g.events.on('hint.show', (h: any) => ((window as any).__hint = h.text)); });
    await page.waitForFunction(() => (window as any).__game.sounds()?.decoded > 60, null, { timeout: 180_000 });
    await tap(page);
  };
  await begin();
  for (const ride of RIDES) {
    const [kind, along] = ride.split(':') as [string, string?];
    if (!(await board(page, kind, !along, undefined, begin))) continue;
    const r = await page.evaluate(async ({ along, most }) => {
      const w = window as any;
      const g = w.__game;
      const ctx: AudioContext = g.radio.desk.ctx;
      const from = ctx.currentTime;
      const at = (): number => +(ctx.currentTime - from).toFixed(1);
      const marks: string[] = [];
      const mark = (what: string): void => void marks.push(`${at()} s ${what}`);
      const trace: number[][] = [];
      const counts = { ...g.sounds().counts };
      const wait = (s: number): Promise<void> => new Promise((ok) => setTimeout(ok, s * 1000));
      const train = (): any => g.player.mover?.cab?.train ?? g.player.mover?.seat?.train ?? w.__train;
      g.player.setFirstPerson(true);
      w.__keep.port.postMessage('go');
      mark('from the seat, it stands');
      const watch = setInterval(() => { const t = train(); trace.push([at(), +t.v.toFixed(2), +t.a.toFixed(2), +t.end.toFixed(1), g.player.cam.firstPerson() ? 1 : 0]); }, 250);
      let [pulled, stood] = [0, 0];
      let start = train().end;
      const { cab } = g.player.mover;
      if (cab) await wait(4);
      for (const t0 = performance.now(); (performance.now() - t0) / 1000 < most; ) {
        await wait(0.1);
        const t = train();
        const s = (performance.now() - t0) / 1000;
        if (cab) {
          const q = cab.gauge();
          if (q.doors === 'open' && cab.doors(false)) mark('doors shut');
          const v = cab.speed();
          const d = 0.8;
          const stopAt = t.end - start > 30 || q.stop?.metres > 30 ? (q.stop?.metres ?? 1e9) : 1e9;
          const may = Math.min(q.limit / 3.6, Math.sqrt(2 * d * Math.max(0, stopAt - 1)), q.next ? Math.sqrt((q.next.kmh / 3.6) ** 2 + 2 * d * Math.max(0, q.next.metres - 5)) : 1e9, q.light?.colour === 'red' ? Math.sqrt(2 * d * Math.max(0, q.light.metres - 8)) : 1e9);
          g.setInput({ forward: Math.max(-0.95, Math.min(0.95, (may - v) * 1.2)) });
        }
        if (!pulled && t.v > 1) mark('it pulls away'), (pulled = s);
        const outside = pulled > 0 && s > pulled + 16 && s < pulled + 30;
        if (g.player.cam.firstPerson() === outside) g.player.setFirstPerson(!outside), mark(outside ? 'from outside, behind it' : 'from the seat again');
        if (pulled && t.v < 0.05 && t.end - start > 60 && (!stood || !cab)) { if (!stood) mark('it stands at a stop or signal'); stood ||= s; if (along) start = t.end; }
        if (stood && s > stood + 6) break;
      }
      g.setInput(null);
      if (cab) {
        g.player.mover.stop();
        mark('out, on the platform');
        await wait(26);
      }
      clearInterval(watch);
      const got: any = await new Promise((ok) => { w.__keep.port.onmessage = (e: MessageEvent) => ok(e.data); w.__keep.port.postMessage('stop'); });
      const all = new Int16Array(got.k.length * 256);
      got.k.forEach((k: Int16Array, i: number) => all.set(k, i * 256));
      const u = new Uint8Array(all.buffer);
      let wav = '';
      for (let i = 0; i < u.length; i += 32768) wav += String.fromCharCode(...u.subarray(i, i + 32768));
      const now = g.sounds();
      const more = Object.fromEntries(Object.entries(now.counts as Record<string, number>).filter(([k, n]) => n > (counts[k] ?? 0)).map(([k, n]) => [k, n - (counts[k] ?? 0)]));
      return { rate: ctx.sampleRate, music: +(20 * Math.log10(got.music + 1e-6)).toFixed(1), marks, trace, played: more, beds: now.ambient?.beds, rail: g.traffic().railSound?.() ?? null, frame: +g.state().frameMs.toFixed(0), wav: btoa(wav) };
    }, { along: !!along, most: Number(process.env.SECONDS ?? 95) });
    const name = `${OUT}/${ride.replace(':', '-')}`;
    const data = Buffer.from(r.wav, 'base64');
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(r.rate, 24); h.writeUInt32LE(r.rate * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
    writeFileSync(`${name}.wav`, Buffer.concat([h, data]));
    try {
      execFileSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '160000', `${name}.wav`, `${name}.m4a`]);
      rmSync(`${name}.wav`);
    } catch { /* not a Mac: the plain file stays */ }
    const { wav: _, trace, ...rest } = r;
    writeFileSync(`${name}.json`, JSON.stringify({ ...rest, trace }));
    console.log(`${ride} | ${JSON.stringify(rest)}`);
    await page.screenshot({ path: `${name}.jpg`, type: 'jpeg', quality: 60 });
  }
  console.log(`problems: ${problems.slice(0, 6).join(' | ') || 'none'}`);
  expect(problems).toEqual([]);
});
