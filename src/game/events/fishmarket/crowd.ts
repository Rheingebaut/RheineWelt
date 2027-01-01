// One crowd for the fish market and the big fair: learning its movements takes seconds and a large table, and they are never on the same day.
import type * as THREE from 'three';
import type { FigureLibrary } from '../../../people/library';
import { Crowds } from '../shared/crowd';
import { CARRIED, COSTUMES, KINDS, MOVES } from './people';

let crowd: Promise<Crowds> | null = null;

export const marketCrowd = (scene: THREE.Scene, library: FigureLibrary): Promise<Crowds> =>
  (crowd ??= Crowds.make(library, { kinds: KINDS, only: ['idle', 'clap', 'walk', 'sit'], moves: MOVES, costumes: COSTUMES, wear: CARRIED, heads: 0.45 }).then((crowds) => {
    scene.add(crowds.warm());
    return crowds;
  }));
