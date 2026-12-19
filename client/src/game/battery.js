/**
 * The device's battery drain, where the browser has navigator.getBattery() (Android Chrome); iOS Safari and desktop
 * Firefox have none: then every function returns null / '' and nothing is shown or sent. The maths is battery-drain.js.
 */
import { t } from '../i18n.js';
import { createDrainMeter } from './battery-drain.js';

const meter = createDrainMeter();
let started = false;

/** Start listening (once; safe anywhere: no battery API = nothing happens). */
export function startBattery() {
  if (started || typeof navigator === 'undefined' || typeof navigator.getBattery !== 'function') return;
  started = true;
  try {
    navigator.getBattery().then(b => {
      const sample = () => meter.update(b.level, b.charging, performance.now());
      sample();
      b.addEventListener('levelchange', sample);
      b.addEventListener('chargingchange', sample);
      setInterval(sample, 30000); // level events are rare on some devices: a sample keeps the window's end fresh
    }).catch(() => { started = false; });
  } catch (_) { started = false; }
}

/** { state: 'charging' | 'measuring' | 'rate', perHour? } or null when there is no battery reading. */
export function batteryReading() {
  const r = meter.reading();
  return r.state === 'none' ? null : r;
}

/** One overlay line ('' when no battery API). */
export function batteryLine() {
  const r = batteryReading();
  if (!r) return '';
  return r.state === 'charging' ? t('settings.batteryCharging') : r.state === 'rate' ? t('settings.batteryRate', { rate: r.perHour.toFixed(1) }) : t('settings.batteryMeasuring');
}
