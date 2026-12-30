// The region's ladders (content/ladders/ladders.json).
import DATA from '@region/content/ladders/ladders.json';
import type { Ladder } from './rules';

const point = ([x, y, z]: number[]): { x: number; y: number; z: number } => ({ x: x!, y: y!, z: z! });

export const LADDERS: readonly Ladder[] = DATA.ladders.map((l) => ({ id: l.id, path: l.path.map(point), out: { x: l.out[0]!, z: l.out[1]! }, stand: point(l.stand) }));
