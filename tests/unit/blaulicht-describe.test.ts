// What the police call a vehicle: kind and colour in German, for every kind and every paint of the game.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { bodyColour, colourWord, describeRide, describeVehicle, hasPlate, plateOf } from '../../src/game/blaulicht/describe';
import { PAINTS as LUTZ } from '../../src/game/blaulicht/paintshop';
import { PAINTS as TUNER } from '../../src/game/street/tuning';
import { useRealNames } from '../../src/core/names';
import { KINDS, STREET_KINDS, kindOf } from '../../src/vehicles/kinds';
import { STREET_COLOURS } from '../../src/vehicles/palette';

describe('what the police call a vehicle', () => {
  it('has a word for every colour of the street and of both paint shops', () => {
    expect(Object.fromEntries(STREET_COLOURS.map((c) => [c.name, colourWord(c.hex)]))).toEqual({
      silver: 'silber', 'light grey': 'grau', 'black metallic': 'schwarz', black: 'schwarz', anthracite: 'anthrazit', 'dark blue metallic': 'dunkelblau', 'dark blue': 'dunkelblau',
      white: 'weiß', red: 'rot', 'dark green': 'dunkelgrün', 'light blue': 'hellblau', burgundy: 'dunkelrot', champagne: 'beige', beige: 'beige', petrol: 'petrol', yellow: 'gelb', orange: 'orange',
    });
    expect(LUTZ.map((p) => colourWord(p.hex))).toEqual(['dunkelgrün', 'petrol', 'dunkelblau', 'silber', 'rot', 'gelb', 'anthrazit', 'cremeweiß']);
    expect(TUNER.map((p) => colourWord(p.hex))).toEqual(['orange', 'hellgrün', 'blau', 'rot', 'gelb', 'violett', 'weiß', 'silber', 'schwarz', 'dunkelgrün', 'hellblau', 'pink']);
  });

  it('knows any other colour too', () => {
    expect(['#00ff00', '#ff0000', '#0000ff', '#777777', '#000000'].map(colourWord)).toEqual(['hellgrün', 'rot', 'blau', 'grau', 'schwarz']);
  });

  it('names every kind; a car with a model name says first what sort it is', () => {
    useRealNames(false);
    expect(describeVehicle('estate', '#161f3f')).toBe('Kombi, dunkelblau');
    expect(describeVehicle('hatch_gti', '#9b1216')).toBe('Kompaktwagen Karo Wabe Sechzehn, rot');
    expect(describeVehicle('moped_tuned', '#16181c')).toBe('Moped, schwarz');
    expect(describeVehicle('streifenwagen', '#ffffff')).toBe('Streifenwagen');
    expect(['bicycle', 'bus', 'motorboat', 'helicopter'].map((k) => describeVehicle(k, null))).toEqual(['Fahrrad', 'Gelenkbus', kindOf('motorboat').name, 'Hubschrauber']);
    expect([describeRide('tram_low'), describeRide('bus_12m')]).toEqual(['Straßenbahn, silber und rot', 'Linienbus, silber']);
    const makers = new Set([...KINDS.values(), ...STREET_KINDS.values()].map((k) => k.maker));
    for (const k of [...KINDS.values(), ...STREET_KINDS.values()]) expect(makers.has(describeVehicle(k.id, null).split(' ')[0]!), `${k.id} begins with its maker`).toBe(false);
  });

  it('reads the colour of most of the body, for all that is made in code', () => {
    const view = (id: string) => kindOf(id).view({} as never);
    const read = (id: string): string => colourWord(bodyColour(view(id))!);
    expect(Object.fromEntries(['bmx', 'moped', 'motorbike', 'tipper', 'plane', 'rowboat', 'motorboat', 'bus', 'loeschfahrzeug', 'gullwing', 'small_sixties'].map((id) => [id, read(id)]))).toEqual({
      bmx: 'blau', moped: 'rot', motorbike: 'dunkelgrün', tipper: 'orange', plane: 'weiß', rowboat: 'grün', motorboat: 'weiß', bus: 'silber', loeschfahrzeug: 'rot', gullwing: 'silber', small_sixties: 'cremeweiß',
    });
    expect(bodyColour({ root: new THREE.Group() })).toBe(null);
  });

  it('gives every vehicle a plate that stays, and none to a bicycle', () => {
    expect(plateOf('auto-7:hatch')).toBe(plateOf('auto-7:hatch'));
    expect(plateOf('auto-7:hatch')).toMatch(/^D-[A-Z]{2} \d{4}$/);
    expect(['bicycle', 'rowboat', 'plane', 'motorbike', 'bus'].map(hasPlate)).toEqual([false, false, false, true, true]);
  });
});
