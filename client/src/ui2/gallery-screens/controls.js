/* Gallery demo of the real Controls view with fake data (?screen=controls alone and full screen; &v=1 long English + PC key,
   &v=2 nothing near and no throw, &v=3 riding). Section demo: a phone-sized stage. */
import { registerScreen, variant } from './mount.js';
import { createControlsView } from '../../ui/controls-view.js';
import { controlsIcon, kindIcon } from '../../ui/controls-icons.js';

const DEMOS = [
  { joystick: { visible: true }, hunt: { visible: true, goal: '11★ to open a chest', goalOpensMap: true, goalChest: { left: 11, ready: 'Ready!' } }, interact: { state: 'active', label: 'Pet the hen', icon: kindIcon('action:pet_animal'), visible: true }, toss: { count: 7, ready: true, item: '🍎' } },
  { joystick: { visible: true }, hunt: { visible: true, goal: '11★ to open a chest in the Misty Highlands region', goalOpensMap: true, goalChest: { left: 11, ready: 'Ready!' }, key: 'H' }, interact: { state: 'active', label: 'Ride the Ancient Cloud-Walking Qilin', icon: kindIcon('action:ride_linh'), visible: true, key: 'Space' }, toss: { count: 1234, ready: true, item: '🍎', key: 'F' } },
  { joystick: { visible: true }, hunt: { visible: true }, interact: { state: 'idle', label: '', icon: 'hand', visible: true } },
  { joystick: { visible: true }, hunt: { visible: true, goal: 'Chest is ready', goalOpensMap: true, goalChest: { left: 0, ready: 'Ready!' } }, interact: { state: 'active', label: 'Enter', icon: kindIcon('point:building_door'), visible: true }, ride: { skill: 'dash', ready: false, left: 4, frac: 0.6, label: 'Dash' } },
];

function controlsDemo(v = 0) {
  const view = createControlsView({ t: (k) => k, icon: controlsIcon });
  view.update(DEMOS[v] || DEMOS[0]);
  return view.el;
}

/** A phone-sized stage inside the gallery page (a transformed box holds the fixed children). */
export function controlsStage(v = 0, w = 393, h = 560) {
  const stage = document.createElement('div');
  stage.style.cssText = `position:relative;transform:translateZ(0);width:${w}px;height:${h}px;background:#9bc27a;overflow:hidden;border-radius:6px`;
  stage.append(controlsDemo(v));
  return stage;
}

registerScreen('controls', () => controlsDemo(variant()), 'edge');
