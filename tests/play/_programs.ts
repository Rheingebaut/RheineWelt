// Names every shader program that is built while playing: each one stops the picture. Which object was being drawn, in the
// shadow map or in the picture, and in which part of three.js' key it differs from the most similar program there was.
import type { Page } from '@playwright/test';

/** Call once the game is ready, before what is tested. */
export const watchPrograms = (page: Page): Promise<void> => page.evaluate(() => {
  const w = window as any;
  const g = w.__game;
  let proto = Object.getPrototypeOf(g.scene);
  while (!Object.prototype.hasOwnProperty.call(proto, 'onBeforeShadow')) proto = Object.getPrototypeOf(proto);
  const log = (w.__programs = { renderer: null as any, known: new Map<string, string>(), found: [] as string[], object: '', from: performance.now() });
  const lightsOf = (): string => g.scene.children.filter((o: any) => o.isLight).map((l: any) => `${l.type[0]}${l.visible ? '' : ' hidden'}${l.castShadow ? '+' : '-'}`).join(' ');
  const nameOf = (o: any, m: any): string => {
    const way: string[] = [];
    for (let p = o; p && way.length < 6; p = p.parent) way.push(p.name || p.type);
    return `${way.join(' < ')}; material ${m?.name || '-'} (${m?.type}, side ${m?.side}, fog ${m?.fog}, transparent ${m?.transparent}); points: ${Object.entries(o.geometry?.attributes ?? {}).map(([k, a]: any) => k + a.itemSize).join(' ')}`;
  };
  /** The programs built since the last draw belong to the object drawn last. */
  const look = (r: any): void => {
    log.renderer = r;
    const list = r.info.programs as any[];
    if (list.length === log.known.size) return;
    for (const p of list) {
      if (log.known.has(p.cacheKey)) continue;
      const parts = p.cacheKey.split(',') as string[];
      let best: string[] | null = null;
      for (const [key] of log.known) {
        const other = key.split(',');
        if (other.length !== parts.length) continue;
        const apart = parts.flatMap((v, i) => (v === other[i] ? [] : [`[${i - parts.length}] ${other[i]!.slice(0, 40)} -> ${v.slice(0, 40)}`]));
        if (!best || apart.length < best.length) best = apart;
      }
      log.known.set(p.cacheKey, p.name);
      if (log.object) log.found.push(`${p.name}: ${log.object}; differs: ${best?.slice(0, 6).join(', ') ?? 'nothing like it'}`);
    }
  };
  const seen = new WeakSet();
  const wrap = (o: any, key: 'onBeforeRender' | 'onBeforeShadow', shadow: boolean): void => {
    const old = o[key];
    o[key] = function (this: any, ...a: any[]) {
      if (!a[0]?.info) return old.apply(this, a); // called by hand (weather/shelter.ts), nothing is drawn
      look(a[0]);
      const to = a[0].getRenderTarget();
      log.object = `${shadow ? 'SHADOW of ' : ''}${nameOf(this, shadow ? this.material : a[4])}; into ${to ? `${to.width}x${to.height}` : 'the canvas'} by ${a[2]?.type} layers ${a[2]?.layers.mask} at ${Math.round(performance.now() - log.from)} ms, shadows ${a[0].shadowMap.enabled ? 'on' : 'off'}, lights ${lightsOf()}`;
      return old.apply(this, a);
    };
  };
  wrap(proto, 'onBeforeRender', false);
  wrap(proto, 'onBeforeShadow', true);
  // those with a hook of their own
  const own = (): void => g.scene.traverse((o: any) => {
    if (seen.has(o)) return;
    seen.add(o);
    for (const [k, s] of [['onBeforeRender', false], ['onBeforeShadow', true]] as const) if (Object.prototype.hasOwnProperty.call(o, k)) wrap(o, k, s);
  });
  own();
  w.setInterval(own, 200);
});

/** What was built since the last call. */
export const newPrograms = (page: Page): Promise<string[]> => page.evaluate(() => (window as any).__programs.found.splice(0));
