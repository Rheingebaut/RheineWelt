// How herds live in their pens: graze, rest, come up to people, run from cars. Taken over from ruhrside.com;
// README.md one folder up says what was changed. The pens come from the game (src/world/animals/places.ts).
// @ts-nocheck: minified code of a finished program; its types are in ./types.ts
import { DynamicDrawUsage as h, RGBAFormat as r, BufferAttribute as i, Vector3 as z } from 'three';
import { between as jt, clamp as B, ease as K } from '../sums';
import { seeded as Et, hash as Pt, insideRing as Ct, toRings as Nc, eased as wge, freed as Ha, GROUND as J } from './sums';
import { KINDS } from './beasts';

var Q5t = {
    petting: [
      [`blacknose`, 3, 200],
      [`heath`, 8, 120],
      [`billy`, 1, 300],
      [`goat`, 5, 150],
      [`pygmy`, 5, 120],
      [`goose`, 5, 150],
      [`duck`, 4, 120],
      [`turkey`, 2, 250],
      [`hen`, 6, 80],
      [`rooster`, 1, 400],
      [`rabbit`, 3, 200],
    ],
    aviary: [
      [`hen`, 8, 0],
      [`rabbit`, 8, 0],
      [`duck`, 6, 0],
      [`turkey`, 4, 0],
    ],
    farm: [
      [`heath`, 6, 250],
      [`goat`, 2, 500],
      [`hen`, 5, 200],
      [`rooster`, 1, 800],
    ],
    deer: [
      [`doe`, 10, 300],
      [`buck`, 2, 1500],
    ],
    horse: [[`horse`, 5, 600]],
    riding: [[`horse`, 2, 350]],
  };
var COW_COATS = [
    { share: 0.62, coat: `#12100f`, red: 0.15 },
    { share: 0.18, coat: `#4f2416` },
    { share: 0.1, coat: `#6a4129`, whole: !0 },
    { share: 0.06, coat: `#c2b394`, whole: !0 },
    { share: 0.04, coat: `#15110f`, whole: !0 },
  ];
var MOST: any = {};
for (let e of Object.values(Q5t)) for (let [t, n] of e) MOST[t] = Math.max(MOST[t] ?? 0, n * 2);
var n7t = 30;
var r7t = 0.45;
var a7t = new Set([J.GRASS, J.DIRT]);
function* u7t(e, t) {
  let { box: n, rings: r } = t,
    i = t.caged ? 0.3 : Math.max(0.5, Math.sqrt(((n.x1 - n.x0) * (n.z1 - n.z0)) / 6e3)),
    a = Math.ceil((n.x1 - n.x0) / i),
    o = Math.ceil((n.z1 - n.z0) / i),
    s = new Int16Array(a * o),
    c = [],
    l = t.mapped,
    u = t.pasture,
    d = t.caged ? 0.25 : (u?.edge ?? r7t + (t.kind === `riding` || t.kind === `horse` ? 0.45 : 0)),
    f = l ? (e.areas ?? [e]).flatMap((e) => (e.aviaries ?? []).map((e) => e.ring)) : [];
  for (let c = 0; c < o; c++) {
    for (let o = 0; o < a; o++) {
      let p = n.x0 + (o + 0.5) * i,
        m = n.z0 + (c + 0.5) * i;
      if (
        ((!Ct(r[0], p, m) || r.some((e, t) => t && Ct(e, p, m))) && !l) ||
        (l && f.some((e) => Ct(e, p, m))) ||
        (u && !(Math.hypot(p - t.x, m - t.z) < u.range && t.free(p, m)))
      )
        continue;
      let h = e.contains(p, m) ? e.surfaceAt(p, m) : J.NONE;
      h !== J.NONE &&
        h !== J.BUILDING &&
        h !== J.WATER &&
        (h !== J.ROAD || l) &&
        (t.kind === `riding` || l || t.caged || a7t.has(h)) &&
        ((!l && Nc(r, p, m) < d + i / 2) || e.touches(p, m, d + i / 2) || e.soffitAt(p, m) < 1 / 0 || (s[c * a + o] = -1));
    }
    yield;
  }
  
  let p = 0;
  for (let e = 0; e < s.length; e++)
    if (s[e] === -1) {
      let r = [e];
      s[e] = ++p;
      for (let e = 0; e < r.length; e++) {
        let t = r[e],
          n = t % a;
        for (let e of [n > 0 ? t - 1 : -1, n < a - 1 ? t + 1 : -1, t - a, t + a])
          e >= 0 && e < s.length && s[e] === -1 && ((s[e] = p), r.push(e));
      }
      let o = r.length * i * i >= (t.caged ? 4 : n7t);
      for (let e of r) o ? c.push([n.x0 + ((e % a) + 0.5) * i, n.z0 + (Math.floor(e / a) + 0.5) * i]) : (s[e] = 0);
      yield;
    }
  if (u && p > 1) {
    let e = new Map();
    for (let t of s) t && e.set(t, (e.get(t) ?? 0) + 1);
    let t = [...e].sort((e, t) => t[1] - e[1])[0]?.[0];
    for (let e = 0; e < s.length; e++) s[e] !== t && (s[e] = 0);
    let r = c.filter(([e, t]) => partAt({ grid: { size: i, w: a, h: o, part: s }, box: n }, e, t));
    ((c.length = 0), c.push(...r));
  }
  ((t.grid = { size: i, w: a, h: o, part: s }), (t.spots = c), (t.ground = c.length * i * i));
}
function partAt({ grid: e, box: t }, n, r) {
  let i = Math.floor((n - t.x0) / e.size),
    a = Math.floor((r - t.z0) / e.size);
  return i < 0 || a < 0 || i >= e.w || a >= e.h ? 0 : e.part[a * e.w + i];
}
function freeWay(e, t, n, r, i, a) {
  let o = e.grid.size * 0.5;
  for (let s = o; s < a; s += o) if (!partAt(e, t + r * s, n + i * s)) return s - o;
  return partAt(e, t + r * a, n + i * a) ? a : Math.max(0, a - o);
}
function herdOf(e) {
  if (e.herd) return e.herd;
  if (e.caged) return e.spots.length ? e.caged : [];
  if (e.pasture) return Array(Math.min(e.pasture.many, Math.floor(e.ground / 25))).fill(e.pasture.species);
  let t = [];
  for (let [n, r, i] of Q5t[e.kind]) if (!e.housed?.has(n)) for (let a = Math.min(r, Math.floor(e.ground / i)); a > 0; a--) t.push(n);
  return (!t.length && e.ground >= 120 && t.push(Q5t[e.kind][0][0]), t);
}
function cowCoats(e) {
  let t = e(),
    n = COW_COATS.find((e) => (t -= e.share) < 0) ?? COW_COATS[0];
  return (t = e) => [t() < (n.red ?? 0) ? COW_COATS[1].coat : n.coat, t() * 0.99 + (n.whole ? 10 : 0)];
}
var penSeed = (e) => Pt(`animals ${e.key}`);
var l4r = 9;
var XM = 0.5;
var u4r = 0.28;
var d4r = 0.6;
var f4r = 1.7;
var p4r = 0.22;
var m4r = new Set([J.GRASS, J.DIRT]);
var h4r = new Set([J.ROAD, J.LAYBY, J.KERB]);
function g4r(e, t, n, r) {
  let i = e.standAt?.(t, n, r + 0.6) ?? -1 / 0;
  return i > r - 0.8 ? i : null;
}
function _4r(e, t, n, r, i = void 0) {
  if (!e.contains(t, n)) return !1;
  let a = e.surfaceAt(t, n, i);
  return (
    a !== J.NONE &&
    a !== J.WATER &&
    a !== J.BUILDING &&
    !(e.depthAt?.(t, n, i) > 0.02) &&
    !e.touches(t, n, r) &&
    !(e.soffitAt(t, n) < 1 / 0)
  );
}
var v4r = (e, t, n) => h4r.has(e.surfaceAt(t, n));
function strayPen(e, t, n, r, i = !1) {
  let a = Math.ceil(18 / XM),
    o = t - (a * XM) / 2,
    s = n - (a * XM) / 2,
    c = { x0: o, x1: o + a * XM, z0: s, z1: s + a * XM },
    l = new Float64Array(1296).fill(NaN),
    u = new Int16Array(1296),
    d = (e) => [o + ((e % a) + 0.5) * XM, s + (Math.floor(e / a) + 0.5) * XM],
    f = (e) => {
      let [r, i] = d(e);
      return Math.hypot(r - t, i - n) < l4r;
    };
  if (i) {
    let t = new Float64Array(1296).fill(NaN),
      n = Math.ceil(f4r / XM);
    for (let n = 0; n < 1296; n++) {
      let i = g4r(e, ...d(n), r);
      i !== null && Math.abs(i - r) < 0.8 && (t[n] = i);
    }
    for (let e = n; e < 32; e++)
      for (let r = n; r < 32; r++) {
        let i = e * a + r,
          o = t[i],
          s = o === o && f(i);
        for (let e = -4; e <= n && s; e++)
          for (let r = -4; r <= n && s; r++) r * r + e * e <= 16 && !(Math.abs(t[i + e * a + r] - o) < p4r) && (s = !1);
        s && (l[i] = o);
      }
  } else
    for (let t = 0; t < 1296; t++)
      if (f(t)) {
        let [n, i] = d(t);
        _4r(e, n, i, d4r, r) && (l[t] = e.groundAt(n, i, r));
      }
  let p = Math.floor((n - s) / XM) * a + Math.floor((t - o) / XM),
    m = -1,
    h = 4;
  for (let e = 0; e < 1296; e++)
    if (l[e] === l[e] && Math.abs(l[e] - r) < 0.9) {
      let [r, i] = d(e),
        a = e === p ? 0 : Math.hypot(r - t, i - n);
      a < h && ((h = a), (m = e));
    }
  let g = m < 0 ? [] : [m],
    _ = [];
  m >= 0 && (u[m] = 1);
  for (let e = 0; e < g.length; e++) {
    let t = g[e],
      n = t % a;
    _.push(d(t));
    for (let e of [n > 0 ? t - 1 : -1, n < 35 ? t + 1 : -1, t - a, t + a])
      e >= 0 && e < u.length && !u[e] && Math.abs(l[e] - l[t]) < u4r && ((u[e] = 1), g.push(e));
  }
  if ((m < 0 && (u[p] = 1), m >= 0 && m !== p)) {
    let [e, r] = d(m),
      i = Math.hypot(e - t, r - n);
    for (let c = 0; c <= i; c += XM / 3)
      u[Math.floor((n + ((r - n) * c) / i - s) / XM) * a + Math.floor((t + ((e - t) * c) / i - o) / XM)] = 1;
  }
  let v = i ? () => !1 : (t, n) => v4r(e, t, n),
    y = _.filter(([e, t]) => !v(e, t));
  return {
    key: `stray ${Math.round(t)},${Math.round(n)}`,
    kind: `stray`,
    rings: [[]],
    box: c,
    x: t,
    z: n,
    grass: !1,
    caged: null,
    mapped: null,
    roof: i,
    street: v,
    lawn: i ? () => !1 : (t, n) => m4r.has(e.surfaceAt(t, n)),
    grid: { size: XM, w: a, h: a, part: u },
    spots: y.length > 12 ? y : _.length ? _ : [[t, n]],
    ground: g.length * XM * XM,
    footing: i ? { groundAt: (t, n, i) => g4r(e, t, n, i ?? r) ?? r } : null,
  };
}
var UEi = 120;
var WEi = 160;
var GEi = 0.3;
var KEi = 25;
var qEi = 0.5;
var JEi = 15;
var YEi = 6;
var XEi = 3; // rows of a place looked at in one step
var ROUND = Math.PI * 2;
var ZEi = 90;
var QEi = 6;
var $Ei = 18;
var eDi = [0];
var tDi = [0.06, 0.5];
var nDi = 1.6;
var rDi = 8;
var iDi = 5;
var aDi = 9;
var $F = { near: 9, high: 10, calm: 45, quick: 4, old: 0.5 };
var oDi = 15;
var sDi = { graze: 0.1, look: 0, wag: 6 };
var cDi = new Set([`cow`, `sheep`, `blacknose`, `heath`, `goat`, `billy`, `pygmy`, `doe`, `buck`]);
var wrapped = (e) => e - ROUND * Math.round(e / ROUND);
var lDi = (e) => [jt(0, 0.65, e), jt(0.35, 1, e)];
var Herds: any = class {
    constructor(e, { seed: t = 1, ready: n = () => !0 } = {}) {
      Object.assign(this, {
        world: e,
        ready: n,
        rnd: Et(t),
        pens: [],
        known: new WeakMap(),
        beasts: new Set(),
        out: new Map(),
        loose: [],
        hook: null,
        slots: Array.from({ length: 10 }, () => new WeakMap()),
        seen: () => !1,
        friends: () => [],
        mates: [],
        filled: null,
        fed: null,
        made: 0,
        scares: [],
        sounds: [],
        meals: [],
        t: 0,
        lookAt: 0,
        callAt: 5,
        day: 1,
      });
    }
    get busy() {
      return !!this.survey || !!this.waits;
    }
    /** Are animals of this kind in their burrow or stable now? The rabbits come out at dusk. */
    gone(kind) {
      return kind.dusk ? !this.dusk : this.resting;
    }
    get count() {
      return this.pens.reduce((e, t) => e + t.animals.length, 0);
    }
    get resting() {
      return this.day < GEi;
    }
    scare(e, t, n, r) {
      this.scares.push({ x: e, z: t, r: n, y: r });
    }
    rand(e, t) {
      return e + this.rnd() * (t - e);
    }
    tend(e, t) {
      (Ha(e), Object.assign(e, { mode: `pet`, pet: t, goal: null, fast: !1, until: this.t + 0.3, bored: 0 }));
    }
    yardAt(e, t) {
      return this.pens.find((n) => partAt(n, e, t) > 0) ?? null;
    }
    hungry(e, t, n = this.yardAt(e, t)) {
      return this.resting || !n
        ? []
        : n.animals.filter((r) => !r.away && Math.hypot(r.x - e, r.z - t) < $Ei && partAt(n, r.x, r.z) === partAt(n, e, t));
    }
    feed(e, t, n = 8, r = !1) {
      let i = this.yardAt(e, t);
      if (!i) return null;
      r || this.fed?.(e, t, n);
      let a = { x: e, z: t, pen: i, part: partAt(i, e, t), left: n, until: this.t + 45 };
      this.meals.push(a);
      for (let n of this.hungry(e, t, i))
        !n.fast &&
          !n.led &&
          n.mode !== `pet` &&
          ((n.calm = 0), n.mode === `lie` && (n.mode = `stand`), (n.until = Math.min(n.until, this.t + this.rand(0.3, 2))));
      return a;
    }
    #e(e, t) {
      let n = null,
        r = $Ei;
      for (let i of this.meals) {
        let a = Math.hypot(i.x - t.x, i.z - t.z);
        i.pen === e && a < r && partAt(e, t.x, t.z) === i.part && ((n = i), (r = a));
      }
      return n;
    }
    update(e, t, n = 1, r = t, i = []) {
      ((this.t += e),
        (this.day = n),
        (this.frame = (this.frame ?? 0) + 1),
        (this.around = r),
        (this.solid = i),
        (this.who = t),
        (this.sounds.length = 0),
        this.t >= this.lookAt && ((this.lookAt = this.t + qEi), this.#t(r)),
        this.survey && this.#r(),
        this.meals.length && (this.meals = this.meals.filter((e) => e.left > 0 && e.until > this.t && this.pens.includes(e.pen))));
      let a = this.scares.splice(0),
        o = this.hook && this.t - this.hook.t < $F.old ? this.hook : (this.hook = null);
      ((this.lifter = !!o && t.car && Math.hypot(o.x - t.x, o.z - t.z) < $F.calm),
        t.car && t.v > 4 && t.there !== !1 && !this.lifter && a.push({ x: t.x, z: t.z, r: 7, y: t.y + (t.hovers ? 9 : 0) }));
      for (let n of this.pens) {
        n.animals.length && n.pasture && this.t > n.moodUntil && !n.led && this.#c(n);
        for (let i = 0; i < n.animals.length; i++) {
          let o = n.animals[i];
          for (let e of a) Math.hypot(e.x - o.x, e.z - o.z) < e.r && !(e.y - o.y > JEi) && !(o.led && o.fast) && this.#p(n, o, e);
          if (
            ((o.owed += e),
            !o.fast && (this.frame + i) % QEi && Math.hypot(o.x - r.x, o.z - r.z) > ZEi && Math.hypot(o.x - t.x, o.z - t.z) > ZEi)
          )
            continue;
          let s = Math.min(o.owed, 0.25);
          ((o.owed = 0), this.#h(n, o, s, t));
        }
      }
      this.t > this.callAt && this.#b(t);
    }
    get homes() {
      return this.world.areas.flatMap((e) => this.known.get(e) ?? []);
    }
    #t(e) {
      let t = ({ box: t }) => Math.hypot(Math.max(t.x0 - e.x, 0, e.x - t.x1), Math.max(t.z0 - e.z, 0, e.z - t.z1)),
        n = (e) => e.pasture?.near ?? UEi;
      this.mates = this.friends();
      for (let e = this.pens.length - 1; e >= 0; e--) {
        let r = this.pens[e];
        if (r.stray) this.world.areas.includes(r.area) || this.lift(r);
        else if (!(t(r) < n(r) + WEi - UEi && this.world.areas.includes(r.area))) {
          for (let e of r.animals) {
            this.#l(e, 0);
            for (let t of e.id) this.beasts.delete(t);
            e.on = null;
          }
          this.pens.splice(e, 1);
        }
      }
      this.survey &&
        (!this.world.areas.includes(this.survey.pen.area) || t(this.survey.pen) > n(this.survey.pen) + WEi - UEi) &&
        (this.survey = null);
      for (let e of this.pens) for (let t of [...(e.gone ?? [])]) t.back && this.#o(e, t);
      this.waits = !1;
      for (let e of this.world.areas) {
        if (!e.groundsData) continue;
        let r = this.known.get(e);
        (r || this.known.set(e, (r = e.pens.map((t) => Object.assign(t, { area: e, ids: [], animals: [] })))),
          !0);
        for (let e of r)
          this.pens.includes(e) ||
            t(e) > n(e) ||
            !this.#n(e) ||
            (e.grid ? (this.pens.push(e), this.#i(e)) : ((this.waits = !0), (this.survey ||= { pen: e, steps: u7t(this.world, e) })));
      }
    }
    #n({ box: e, x: t, z: n }) {
      return [
        [t, n],
        [e.x0, e.z0],
        [e.x1, e.z0],
        [e.x0, e.z1],
        [e.x1, e.z1],
      ].every(([e, t]) => this.ready(e, t));
    }
    #r() {
      for (let e = 0; e < XEi; e++)
        if (this.survey.steps.next().done) {
          ((this.survey = null), (this.lookAt = 0));
          return;
        }
    }
    #i(e) {
      let t = Et(penSeed(e)),
        n = {},
        r = e.pasture,
        i = cowCoats(t),
        a = [];
      if (((e.animals = []), (e.gone = []), e.spots.length)) {
        r && ((e.mood = null), this.#c(e, t));
        for (let e of this.pens) if (!e.stray) for (let t of e.animals) n[t.species] = (n[t.species] ?? 0) + 1;
        for (let e of this.pens) for (let t of e.gone ?? []) t.back && (n[t.species] = (n[t.species] ?? 0) + 1);
        for (let [t, r] of this.out) t.startsWith(`${e.key}#`) || (n[r] = (n[r] ?? 0) + 1);
        for (let [t, o] of herdOf(e).entries()) {
          let s = KINDS[o],
            c = `${e.key}#${t}`,
            l = Et(Pt(c));
          if ((n[o] = (n[o] ?? 0) + 1) > MOST[o]) continue;
          let u = {
            no: ++this.made,
            home: c,
            species: o,
            kind: s,
            x: 0,
            z: 0,
            y: 0,
            pitch: 0,
            h: l() * ROUND,
            v: 0,
            phase: l() * ROUND,
            swing: 0,
            graze: 0,
            look: 0,
            size: 0.92 + l() * 0.16,
            tint: s.tints[Math.floor(l() * s.tints.length)],
            mode: `stand`,
            until: this.t + l() * 6,
            goal: null,
            calm: 0,
            bored: 0,
            away: !!s.home && this.gone(s),
            lie: 0,
            owed: 0,
            coat: s === KINDS.cow ? i(l) : s.second ? [s.second[0], s.second[1] + 0.02 + l() * 0.96] : null,
            id: [],
            on: null,
            ids: (e.ids[t] ??= new WeakMap()),
          };
          r &&
            ((u.h = wrapped(e.way + (l() - 0.5) * 2.4)),
            (u.mode = s.lie && l() < (this.resting ? 1 : e.mood === `rest` ? 0.7 : 0.12) ? `lie` : `graze`),
            (u.until = this.t + 3 + l() * (u.mode === `lie` ? 80 : 15)),
            u.mode === `lie` ? (u.lie = 1) : (u.graze = 1));
          let d,
            f,
            p = !1;
          for (let t = 0; t < (r ? 80 : 24) && !p; t++)
            (([d, f] = e.spots[Math.floor(l() * e.spots.length)]),
              (r && Math.hypot(d - e.spot[0], f - e.spot[1]) > r.spread * (0.6 + t / 60)) ||
                (p =
                  !e.animals.some(
                    (t) => Math.hypot(t.x - d, t.z - f) < Math.max(t.kind.r + s.r + (e.caged ? 0.15 : 0.5), (s.apart ?? 0) + 0.6),
                  ) &&
                  !this.solid.some((e) => Math.hypot(e.x - d, e.z - f) < e.r + s.r + (s.solid ?? 0) + 0.5) &&
                  !this.world.touches(d, f, s.r + (s.solid ?? 0))));
          p
            ? ((u.x = d),
              (u.z = f),
              (u.y = this.world.groundAt(d, f)),
              e.animals.push(u),
              this.out.has(u.home) || (this.#u(u, u.away ? 0 : s.r), this.#d(u)))
            : (n[o]--, a.push(u));
        }
        ((e.gone = [...a, ...e.animals.filter((e) => this.out.has(e.home))]),
          (e.animals = e.animals.filter((e) => !this.out.has(e.home))),
          this.filled?.());
      }
    }
    take(e) {
      this.#l(e, 0);
      for (let t of e.id) this.beasts.delete(t);
      ((e.id = []), (e.on = null), (e.led = !1));
      for (let t of this.pens) {
        let n = t.animals.indexOf(e);
        n >= 0 && (t.animals.splice(n, 1), (t.gone ??= []).push(e));
      }
      return (this.out.set(e.home, e.species), e.home);
    }
    takeAway(e, t = `horse`) {
      for (let t of this.pens) {
        for (let n of t.gone ?? []) n.home === e && (n.back = null);
        for (let n of t.animals)
          if (n.home === e) {
            this.take(n);
            return;
          }
      }
      this.out.set(e, t);
    }
    lives(e, t, n) {
      let r = this.#a(e);
      return !!r && partAt(r, t, n) > 0;
    }
    #a(e) {
      let t = e.slice(0, e.lastIndexOf(`#`));
      return this.pens.find((e) => e.key === t);
    }
    give(e, t) {
      this.out.delete(e);
      let n = this.#a(e),
        r = n?.gone?.find((t) => t.home === e);
      r && (partAt(n, t.x, t.z) ? this.#s(n, r, t) : (r.back = { size: t.size, tint: t.tint, coat: t.coat }));
    }
    #o(e, t) {
      let { who: n, around: r } = this,
        i = t.kind.r + (t.kind.solid ?? 0);
      for (let a = 0; a < 12 && e.spots.length; a++) {
        let [a, o] = e.spots[Math.floor(this.rnd() * e.spots.length)],
          s = Math.hypot(r.x - a, r.z - o),
          c = !this.facing || (a - r.x) * this.facing[0] + (o - r.z) * this.facing[1] > 0;
        if (
          !(
            Math.hypot(n.x - a, n.z - o) < KEi ||
            s < (c ? UEi : KEi) ||
            this.seen(a, o, UEi) ||
            this.solid.some((e) => Math.hypot(e.x - a, e.z - o) < e.r + i + 0.5) ||
            this.world.touches(a, o, i) ||
            e.animals.some((e) => Math.hypot(e.x - a, e.z - o) < e.kind.r + i + 0.5)
          )
        ) {
          this.#s(e, t, { ...t.back, x: a, z: o, y: this.world.groundAt(a, o), h: this.rand(0, ROUND) });
          return;
        }
      }
    }
    #s(e, t, n) {
      ((t.back = null),
        e.gone.splice(e.gone.indexOf(t), 1),
        Object.assign(t, {
          size: n.size,
          tint: n.tint,
          coat: n.coat ?? t.coat,
          x: n.x,
          y: n.y,
          z: n.z,
          h: n.h,
          v: 0,
          no: ++this.made,
          mode: `stand`,
          until: this.t + 4,
          goal: null,
          fast: !1,
          graze: n.neck?.[0] ?? 0,
          look: n.neck?.[2] ?? 0,
          calm: 0,
          owed: 0,
        }),
        this.#u(t, t.kind.r),
        this.#d(t),
        e.animals.push(t));
    }
    minds(e, { spot: t, way: n, mood: r }) {
      Object.assign(e, { spot: t, way: n, mood: r, moodUntil: this.t + this.rand(20, 120) });
    }
    find(e) {
      return this.#a(e)?.animals.find((t) => t.home === e) ?? null;
    }
    appears(e, t) {
      let n = this.#a(e),
        r = this.out.has(e) ? null : n?.gone?.find((t) => t.home === e);
      return r ? (this.#s(n, r, { size: r.size, tint: r.tint, ...r.back, ...t, y: this.world.groundAt(t.x, t.z) }), r) : null;
    }
    told(e, { x: t, z: n, h: r, v: i, mode: a, goal: o, fast: s, keen: c, away: l }, { ahead: u, late: d }) {
      let f = d,
        p = f || l !== e.away;
      (a !== e.mode && ((e.turn = this.rand(-0.9, 0.9)), (e.pet = sDi), (e.meal = null)),
        s && !e.fast && ((e.start = this.t), (e.calm = this.t + this.rand(4, 9))),
        Object.assign(e, {
          mode: a,
          goal: o,
          fast: s,
          keen: c,
          away: l,
          face: r,
          until: this.t + (a === `lie` ? this.rand(5, 90) : this.rand(1, 8)),
        }),
        f && Object.assign(e, { h: r, v: i, w: 0, lie: +(a === `lie`), graze: +(a === `graze`) }),
        p && (this.#u(e, l ? 0 : e.kind.r), this.#d(e)));
    }
    stay(e, { x: t, y: n, z: r, h: i, roof: a = !1 }) {
      let o = strayPen(this.world, t, r, n, a),
        s = this.slots.findIndex((e) => !this.pens.some((t) => t.stray && t.slot === e));
      return (
        Object.assign(o, { stray: !0, area: this.world.at(t, r), slot: this.slots[s], animals: [e], gone: [], since: this.t }),
        Object.assign(e, {
          x: t,
          y: n,
          z: r,
          h: i,
          v: 0,
          w: 0,
          mode: `stand`,
          until: this.t + this.rand(3, 6),
          goal: null,
          fast: !1,
          calm: this.t + 3,
          bored: 0,
          owed: 0,
          lie: 0,
          away: !1,
          turn: this.rand(-0.8, 0.8),
          led: !1,
          id: [],
          on: null,
          ids: o.slot ?? new WeakMap(),
          footing: o.footing,
        }),
        this.pens.push(o),
        this.#u(e, e.kind.r),
        this.#d(e),
        o
      );
    }
    lift(e) {
      this.pens.splice(this.pens.indexOf(e), 1);
      for (let t of e.animals) {
        this.#l(t, 0);
        for (let e of t.id) (this.beasts.delete(e), this.world.raise?.(e, null));
        ((t.id = []), (t.on = null), (t.footing = null));
      }
      e.lost = !0;
    }
    get strays() {
      return this.pens.filter((e) => e.stray);
    }
    bodies() {
      return this.strays
        .filter((e) => !e.roof)
        .flatMap((e) =>
          e.animals.map((e) => ({
            x: e.x,
            y: e.y,
            z: e.z,
            heading: e.h,
            vx: Math.sin(e.h) * e.v,
            vz: Math.cos(e.h) * e.v,
            length: (e.kind.long + e.kind.r * 2 + 0.4) * e.size,
            width: e.kind.r * 2 * e.size,
          })),
        );
    }
    hooks(e, t, n, r) {
      this.hook = { x: e, y: t, z: n, v: r, t: this.t };
    }
    #c(e, t = this.rnd) {
      ((e.mood = this.resting || (e.mood !== `rest` && t() < 0.4) ? `rest` : `graze`), (e.moodUntil = this.t + 90 + t() * 130));
      let n = e.spot ?? [e.x, e.z];
      if (e.mood === `rest` && e.spot) return;
      let r = null;
      for (let i = 0; i < 10; i++) {
        let i = e.spots[Math.floor(t() * e.spots.length)],
          a = Math.hypot(i[0] - n[0], i[1] - n[1]),
          o =
            [0, 1, 2, 3].reduce((t, n) => t + freeWay(e, i[0], i[1], Math.cos(n * 1.571), Math.sin(n * 1.571), 8), 0) -
            Math.abs(a - (e.spot ? 18 : 0));
        (!r || o > r.score) && (r = { s: i, score: o });
      }
      ((e.spot = r.s), (e.way = e.spot[0] === n[0] && e.spot[1] === n[1] ? t() * ROUND : Math.atan2(e.spot[0] - n[0], e.spot[1] - n[1])));
    }
    #l(e, t) {
      let n = 0;
      for (let r of e.id) n = this.world.setRadius(r, t);
      return n;
    }
    #u(e, t) {
      if (e.kind.r < 0.2) return;
      let n = this.world.at(e.x, e.z);
      if (n !== e.on) {
        this.#l(e, 0);
        for (let t of e.id) (this.beasts.delete(t), e.footing && this.world.raise?.(t, null));
        if (((e.on = n), !n)) {
          e.id = [];
          return;
        }
        (e.ids.has(n) ||
          e.ids.set(
            n,
            (e.kind.solid ? [1, -1] : [0]).map(() => n.addCircle(e.x, e.z, 0)),
          ),
          (e.id = e.ids.get(n)));
        for (let t of e.id) this.beasts.add(t);
      }
      let r = (e.kind.solid ?? 0) * e.size;
      for (let t = 0; t < e.id.length; t++)
        this.world.moveCircle(e.id[t], e.x + Math.sin(e.h) * r * (1 - 2 * t), e.z + Math.cos(e.h) * r * (1 - 2 * t));
      if (e.footing) for (let t of e.id) this.world.raise?.(t, e.y);
      this.#l(e, t);
    }
    #d(e) {
      let t = (e.kind.long / 2) * e.size,
        n = e.footing ?? this.world;
      if (!t) {
        ((e.y = this.world.groundAt(e.x, e.z, e.y)), (e.pitch = 0));
        return;
      }
      let r = Math.sin(e.h) * t,
        i = Math.cos(e.h) * t,
        a = n.groundAt(e.x + r, e.z + i, e.y),
        o = n.groundAt(e.x - r, e.z - i, e.y);
      if (((e.y = (a + o) / 2), (e.pitch = B(Math.atan2(a - o, t * 2), -0.65, 0.65)), e.lie)) {
        let [n, r] = lDi(e.lie),
          i = e.kind.lie * e.size;
        ((e.y -= (i * (n + r)) / 2), (e.pitch = B(e.pitch - Math.atan2(i * (n - r), t * 2), -0.65, 0.65)));
      }
    }
    #f(e, t, n, r = !1) {
      (r && !e.fast && (e.start = this.t + this.rand(...tDi)),
        (e.mode = `walk`),
        (e.goal = { x: t, z: n }),
        (e.fast = r),
        (e.until = this.t + 12));
    }
    #p(e, t, n) {
      if (t.away) return;
      Ha(t);
      let r = Math.atan2(t.x - n.x, t.z - n.z),
        i = null;
      for (let n = -7; n <= 7; n++) {
        let a = r + n * 0.35,
          o = Math.sin(a),
          s = Math.cos(a),
          c = freeWay(e, t.x, t.z, o, s, 14),
          l = c * (1 - Math.abs(n) * 0.1);
        c > 0.5 && (!i || l > i.score) && (i = { score: l, x: t.x + o * c, z: t.z + s * c });
      }
      ((t.calm = this.t + this.rand(4, 9)), i && this.#f(t, i.x, i.z, !0));
    }
    #m(e, t, n, r) {
      let { kind: i } = t,
        a = this.rnd();
      ((t.goal = null), (t.fast = t.keen = !1));
      let o = e.pasture,
        s = (e, n) => {
          ((t.mode = `lie`), (t.until = this.t + this.rand(e, n)));
        };
      if (this.resting) {
        i.lie && a < 0.85 ? s(40, 160) : ((t.mode = `stand`), (t.until = this.t + this.rand(10, 40)));
        return;
      }
      if (e.stray && e.street && e.street(t.x, t.z) && e.spots.length) {
        if (this.t < e.since + oDi) {
          ((t.mode = `stand`), (t.turn = this.rand(-0.9, 0.9)), (t.until = this.t + this.rand(2, 4)));
          return;
        }
        let n = e.spots
          .filter(([t, n]) => !e.street(t, n))
          .map(([e, n]) => ({ x: e, z: n, l: Math.hypot(e - t.x, n - t.z) }))
          .sort((e, t) => e.l - t.l)
          .filter((e, t) => t % 5 == 0)
          .slice(0, 24);
        for (let { x: r, z: i, l: a } of n)
          if (freeWay(e, t.x, t.z, (r - t.x) / a, (i - t.z) / a, a) >= a - 0.6) {
            this.#f(t, r, i);
            return;
          }
      }
      let c = e.stray ? e.lawn(t.x, t.z) : e.grass,
        l = this.#e(e, t);
      if (l && this.t > t.calm) {
        let n = l.x - t.x,
          r = l.z - t.z,
          a = Math.hypot(n, r) || 1,
          o = (i.long ? i.long * 0.5 + i.leg * 0.8 : 0.16) * t.size + l.pen.animals.length * 0.02,
          s = a - o > 0.15 ? Math.min(a - o, freeWay(e, t.x, t.z, n / a, r / a, a)) : 0;
        if (s > 0.15 && this.rnd() < 0.9) {
          (this.#f(t, t.x + (n / a) * s, t.z + (r / a) * s), (t.keen = !0));
          return;
        }
        if (a < o + 0.9) {
          ((t.mode = `feed`), (t.meal = l), (t.until = this.t + this.rand(1.2, 2.6)), l.left--);
          return;
        }
      }
      if (r < i.likes && !n.car && n.v < 2.5 && this.t > t.calm && this.t > t.bored && a < 0.8) {
        let a = (n.x - t.x) / r,
          o = (n.z - t.z) / r,
          s = Math.min(r - (i.solid ? (i.solid + 1) * t.size : 0) - i.r - 0.75, freeWay(e, t.x, t.z, a, o, r));
        if (s > 0.6) {
          this.#f(t, t.x + a * s, t.z + o * s);
          return;
        }
        ((t.mode = `beg`), (t.until = this.t + this.rand(5, 14)), (t.bored = t.until + this.rand(8, 25)));
        return;
      }
      if (o) {
        let n = e.spot[0] - t.x,
          r = e.spot[1] - t.z,
          i = Math.hypot(n, r);
        if (i > o.spread && this.rnd() < 0.6) {
          let a = Math.atan2(n, r) + this.rand(-0.5, 0.5),
            s = freeWay(e, t.x, t.z, Math.sin(a), Math.cos(a), Math.min(i - o.spread * 0.5, this.rand(4, 12)));
          if (s > 1) {
            this.#f(t, t.x + Math.sin(a) * s, t.z + Math.cos(a) * s);
            return;
          }
        }
        if (i.lie && this.rnd() < (e.mood === `rest` ? 0.6 : 0.03) && this.t > t.calm) {
          s(40, 140);
          return;
        }
      } else if (i.lie && this.rnd() < 0.05 && this.t > t.calm && r > 8) {
        s(20, 70);
        return;
      }
      if (a < (o ? 0.78 : c ? 0.55 : e.stray ? 0 : 0.12)) {
        ((t.mode = `graze`), (t.until = this.t + this.rand(5, 16) * (i.long ? 1 : 0.2)));
        return;
      }
      if (a < (o ? 0.92 : 0.75)) {
        ((t.mode = `stand`), (t.turn = this.rand(-0.9, 0.9)), (t.until = this.t + this.rand(2, 7) * (i.long ? 1 : 0.3)));
        return;
      }
      let u = t.h + this.rand(-1.6, 1.6),
        d = Math.sin(u),
        f = Math.cos(u),
        p = freeWay(e, t.x, t.z, d, f, this.rand(1.5, 9));
      if (p > 0.4) this.#f(t, t.x + d * p, t.z + f * p);
      else {
        let [n, r] = e.spots[Math.floor(this.rnd() * e.spots.length)],
          i = Math.hypot(n - t.x, r - t.z) || 1,
          a = freeWay(e, t.x, t.z, (n - t.x) / i, (r - t.z) / i, Math.min(i, 8));
        this.#f(t, t.x + ((n - t.x) / i) * a, t.z + ((r - t.z) / i) * a);
      }
    }
    #h(e, t, n, r) {
      let { kind: i } = t,
        a = r.x - t.x,
        o = r.z - t.z,
        s = r.there === !1 || r.y - t.y > (this.lifter ? 2 : r.hovers ? YEi : JEi) ? 1 / 0 : Math.hypot(a, o) || 1e-6;
      let gone = this.gone(i);
      if (i.home && t.away !== gone && !t.led) {
        let n = (e, t) =>
          Math.min(Math.hypot(r.x - e, r.z - t), Math.hypot(this.around.x - e, this.around.z - t)) > KEi && !this.seen(e, t, KEi);
        (t.away && !this.#v(e, t, t.x, t.z) && ([t.x, t.z] = e.spots[Math.floor(this.rnd() * e.spots.length)]),
          n(t.x, t.z) && (gone || this.#v(e, t, t.x, t.z)) && ((t.away = gone), this.#u(t, t.away ? 0 : i.r), this.#d(t)));
      }
      if (t.away) return;
      if (
        i.fear &&
        s < i.fear * (this.meals.length && r.v < 2.5 && this.#e(e, t) ? 0.25 : 1) * (r.v > 2.5 ? 1.6 : r.v < 0.3 ? 0.7 : 1) &&
        !t.fast &&
        (this.#p(e, t, r), i.fear > 4)
      )
        for (let n of e.animals) n !== t && !n.fast && n.kind.fear > 4 && Math.hypot(n.x - t.x, n.z - t.z) < aDi && this.#p(e, n, r);
      t.mode === `lie` &&
        s < 2.2 &&
        !this.resting &&
        (Ha(t), (t.mode = `stand`), (t.calm = this.t + 20), (t.until = this.t + this.rand(5, 10)));
      let c = this.hook && !t.away ? this.#_(e, t) : 0;
      (t.led !== !1 || t.off || e.stray || partAt(e, t.x, t.z) || (t.off = this.#g(e, t)),
        (t.led || t.off) && wge(t, n) && (this.#u(t, i.r), this.#d(t)),
        !t.led && this.t > t.until && this.#m(e, t, r, s));
      let l = t.lie;
      (t.mode === `lie` && t.v === 0
        ? (t.lie = Math.min(1, t.lie + n / 3.2))
        : t.mode !== `lie` && t.lie && (t.lie = Math.max(0, t.lie - n / (t.fast ? 0.9 : 2.6))),
        t.lie !== l && this.#d(t));
      let u = 0,
        d = t.h;
      if (t.goal) {
        let e = t.goal.x - t.x,
          n = t.goal.z - t.z;
        Math.hypot(e, n) < 0.25
          ? ((t.until = 0), (t.goal = null))
          : ((d = Math.atan2(e, n)),
            (u = t.fast && this.t < t.start ? 0 : (t.fast ? i.run : t.keen ? Math.max(i.walk * 1.6, i.run * 0.45) : i.walk) * t.size));
      } else if (t.led) d = t.face ?? t.h;
      else if (t.mode === `graze` && i.long && !t.lie) {
        if (this.t > (t.creepAt ?? 0)) {
          ((t.creepAt = this.t + this.rand(2, 5)), (t.creep = this.t + this.rand(0.5, 1.1)));
          let n = this.rand(-0.15, 0.15) + (e.pasture ? B(wrapped(e.way - t.h), -0.1, 0.1) : 0);
          t.wish = wrapped(t.h + n);
        }
        this.t < t.creep && ((u = i.walk * 0.3), (d = t.wish));
      } else
        t.mode === `beg` && s < 1 / 0
          ? (d = Math.atan2(a, o))
          : t.mode === `feed` && t.meal && (d = Math.atan2(t.meal.x - t.x, t.meal.z - t.z));
      t.lie && ((u = 0), (d = t.h));
      let f = wrapped(d - t.h),
        p = iDi * (t.fast ? 1.6 : 0.4);
      t.goal && (u = Math.min(u, Math.max(i.walk * 0.5, Math.sqrt(2 * p * Math.hypot(t.goal.x - t.x, t.goal.z - t.z)))));
      let m = t.fast ? B(11 / Math.max(t.v, 1), 1.4, 5) : i.long > 1 ? 1.1 : i.long ? 1.8 : 3.4;
      ((t.w = (t.w ?? 0) + B(B(f * (t.fast ? 7 : 3), -m, m) - (t.w ?? 0), -n * (t.fast ? 40 : 7), n * (t.fast ? 40 : 7))),
        Math.abs(f) < 0.02 && Math.abs(t.w) < 0.05 && (t.w = 0));
      let h = t.w * n;
      if (i.solid && Math.abs(h) > 1e-5) {
        let n = wrapped(t.h + h);
        t.led || this.#v(e, t, t.x, t.z, n) ? ((t.h = n), this.#u(t, i.r)) : (h = t.w = 0);
      } else t.h = wrapped(t.h + h);
      (u && t.goal && (u *= Math.max(t.fast ? 0.15 : 0.02, Math.cos(B(f, -1.5, 1.5)))),
        (t.v += B((u - t.v) * 6, -p, t.fast ? rDi : nDi) * n),
        t.v < 0.01 && (t.v = 0),
        t.v && this.#y(e, t, n, Math.abs(f) > 0.25));
      let g = t.v / t.size,
        _ = Math.abs(h) / Math.max(n, 1e-4) > 0.25 ? 0.12 : 0,
        v = Math.max(_, g > 0.02 ? B(0.16 + (0.2 * g) / i.walk, 0, 0.62) * Math.min(1, g / (i.walk * 0.25)) : 0);
      ((t.swing += (v - t.swing) * K(8, n)),
        t.swing > 0.01 &&
          (t.phase = (t.phase + (Math.max(g, _ * i.leg * 4) / (4 * i.leg * Math.sin(Math.max(0.12, t.swing)))) * ROUND * n) % ROUND));
      let y = t.mode === `graze` || t.mode === `feed`,
        b = t.mode === `pet` ? t.pet : null,
        x = i.long || !y || Math.sin(this.t * 5 + t.size * 60) > -0.2 ? 1 : 0.55,
        S = c
          ? (t.lie ? -0.02 : -0.1) * c
          : b
            ? b.graze
            : t.fast
              ? i.long
                ? -0.08
                : 0
              : t.lie
                ? t.mode === `lie`
                  ? 0.1
                  : 0
                : y
                  ? x
                  : this.resting
                    ? 0.25
                    : 0;
      t.graze += (S - t.graze) * K(t.fast ? 9 : i.long ? 2.2 : 9, n);
      let C =
        c && !t.fast
          ? B(wrapped(Math.atan2(this.hook.x - t.x, this.hook.z - t.z) - t.h), -0.9, 0.9) * c
          : b
            ? b.look
            : t.mode === `feed`
              ? 0
              : t.mode === `graze`
                ? i.long && !t.lie
                  ? 0.16 * Math.sin(this.t * 0.7 + t.size * 90)
                  : 0
                : t.fast
                  ? 0
                  : s < Math.max(i.likes, i.fear) * 1.4
                    ? B(wrapped(Math.atan2(a, o) - t.h), -1, 1)
                    : t.mode === `stand` || t.mode === `lie`
                      ? (t.turn ?? 0)
                      : 0;
      ((t.look += (C - t.look) * K(b ? 5 : 3, n)),
        (t.chews = cDi.has(t.species) && !c && (t.lie > 0.9 || (t.mode === `stand` && !t.fast && t.kind.r > 0.25)) ? 1 : 0),
        (t.wag = b ? b.wag / 21 : 0),
        (t.held = !!b),
        (t.alert = t.fast || (i.fear && s < i.fear * 2) ? 1 : 0));
    }
    #g(e, t) {
      let n = null,
        r = 1 / 0;
      for (let [i, a] of e.spots) {
        let e = Math.hypot(i - t.x, a - t.z);
        e < r && ((r = e), (n = [i - t.x, a - t.z]));
      }
      return n;
    }
    #_(e, t) {
      let n = this.hook,
        r = Math.hypot(n.x - t.x, n.z - t.z),
        i = 1 - jt($F.near * 0.75, $F.near, r);
      return !i || n.y - t.y > $F.high || t.fast
        ? 0
        : (Ha(t),
          t.kind.fear && n.v > $F.quick && r < t.kind.fear * 0.8 && n.y - t.y < 5
            ? (this.#p(e, t, n), 0)
            : (t.mode !== `lie` && ((t.mode = `stand`), (t.goal = null), (t.creep = 0)),
              (t.until = Math.max(t.until, this.t + 1.2)),
              i * jt($F.near, $F.near * 0.5, r)));
    }
    #v(e, t, n, r, i = t.h) {
      let a = n === t.x && r === t.z && i === t.h,
        o = t.kind.solid ? [t.kind.solid * t.size, -t.kind.solid * t.size] : eDi,
        s = (e, i) => {
          let o = Math.hypot(e.x - n, e.z - r);
          return o < i && (a || o < Math.hypot(e.x - t.x, e.z - t.z));
        };
      for (let e of this.solid)
        for (let s of o) {
          let o = Math.hypot(e.x - n - Math.sin(i) * s, e.z - r - Math.cos(i) * s);
          if (o < e.r + t.kind.r + 0.15 && (a || o < Math.hypot(e.x - t.x - Math.sin(t.h) * s, e.z - t.z - Math.cos(t.h) * s))) return !1;
        }
      for (let n of e.animals)
        if (n !== t && !n.away && s(n, Math.max(t.kind.r + n.kind.r + 0.15, t.fast ? 0 : (t.kind.apart ?? 0)))) return !1;
      if (e.roof) return !0;
      let c = this.#l(t, 0),
        l = [];
      for (let i of e.animals) i !== t && i.id.length && Math.abs(i.x - n) < 2.5 && Math.abs(i.z - r) < 2.5 && l.push(i, this.#l(i, 0));
      let u = o.some(
        (e) =>
          this.world.touches(n + Math.sin(i) * e, r + Math.cos(i) * e, t.kind.r) &&
          (a || !this.world.touches(t.x + Math.sin(t.h) * e, t.z + Math.cos(t.h) * e, t.kind.r)),
      );
      for (let e = 0; e < l.length; e += 2) this.#l(l[e], l[e + 1]);
      return (this.#l(t, c), !u);
    }
    #y(e, t, n, r) {
      let i = t.x + Math.sin(t.h) * t.v * n,
        a = t.z + Math.cos(t.h) * t.v * n;
      !t.led && (!partAt(e, i, a) || !this.#v(e, t, i, a))
        ? ((t.v = 0),
          (t.creep = 0),
          t.goal && !r && ((t.goal = null), (t.fast = !1), (t.mode = `stand`), (t.turn = 0), (t.until = this.t + this.rand(0.2, 1.2))))
        : ((t.x = i), (t.z = a), this.#u(t, t.kind.r), this.#d(t));
    }
    #b(e) {
      if (((this.callAt = this.t + this.rand(4, 14)), this.resting)) return;
      let t = this.pens.flatMap((e) => e.animals).filter((t) => t.kind.call && !t.away && Math.hypot(t.x - e.x, t.z - e.z) < 45),
        n = t[Math.floor(this.rnd() * t.length)];
      n && this.sounds.push({ kind: n.kind.call, x: n.x, y: n.y + n.kind.leg, z: n.z, pitch: 1.15 / Math.sqrt(n.kind.leg / 0.4) });
    }
  };

export { Herds, MOST };
