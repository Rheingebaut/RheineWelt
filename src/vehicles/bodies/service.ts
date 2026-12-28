// Fire engine and ambulance from their finer bodies: plain words on them and blue lamps that flash. Colours come from the file
// (tools/vendor/ruhrside_cars.py); no crest, no town, no organisation.
import * as THREE from 'three';
import type { Models } from '../../core/models';
import type { CarProfile } from '../../player/profiles';
import { word } from '../models/ambulance';
import { LOESCHFAHRZEUG, RETTUNGSWAGEN } from '../profiles';
import { streetView } from '../street';
import type { VehicleView } from '../view';

/** Text, colour, times as long as high, height in metres, middle, turn about the upright. */
type Word = readonly [text: string, colour: string, wide: number, high: number, at: readonly [number, number, number], turn: number];

/** Double flash, left and right by turns; `t` in seconds. */
export function flash(t: number, side: 0 | 1): number {
  const at = (t * 1.9 + side * 0.5) % 1;
  return at < 0.1 || (at > 0.17 && at < 0.27) ? 1 : 0;
}

function service(models: Models, p: CarProfile, words: readonly Word[]): VehicleView {
  return streetView(models, p, '#ffffff', (view) => {
    for (const [text, colour, wide, high, at, turn] of words) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wide * high, high), word(text, colour, wide));
      m.position.set(...at);
      m.rotation.y = turn;
      m.userData['shadow'] = 'none';
      view.body.add(m);
    }
    let time = 0;
    return (car, dt) => {
      time += dt;
      view.setLamp('blue_l', car.beacon ? flash(time, 0) : 0);
      view.setLamp('blue_r', car.beacon ? flash(time, 1) : 0);
    };
  });
}

const [LEFT, RIGHT, FRONT, REAR] = [-Math.PI / 2, Math.PI / 2, Math.PI, 0];
const [RED, WHITE] = ['#c8140f', '#ffffff'];

export const fineAmbulanceView = (models: Models): VehicleView =>
  service(models, RETTUNGSWAGEN, [
    ...([[-1, LEFT], [1, RIGHT]] as const).flatMap(([x, turn]): Word[] => [
      ['Rettungsdienst', WHITE, 7, 0.27, [x * 1.038, 1.17, 1.05], turn], ['112', RED, 2, 0.44, [x * 1.038, 1.95, 1.3], turn],
    ]),
    ['Rettungsdienst', WHITE, 7, 0.2, [0, 1.17, 2.893], REAR],
  ]);

export const finePumpView = (models: Models): VehicleView =>
  service(models, LOESCHFAHRZEUG, [
    ...([[-1, LEFT], [1, RIGHT]] as const).map(([x, turn]): Word => ['FEUERWEHR', WHITE, 7, 0.17, [x * 1.199, 1.2, -1.75], turn]),
    ['FEUERWEHR', WHITE, 7, 0.15, [0, 1.36, -3.845], FRONT],
  ]);
