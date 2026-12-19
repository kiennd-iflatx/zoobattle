import { Settings } from './settings.js';
import { pickGraphics } from '@shared/graphics-pick';
import gameData from '@shared/game-data';

/**
 * The graphics level chosen by itself on a first run (shared/graphics-pick.ts, game-data rules `graphicsPick`).
 * main.ts calls pickOnFirstRun(engine) once, right after the engine exists: the GPU's name is then free (the classic
 * renderer's context, or the WebGPU adapter) and no throwaway WebGL context is made. The engine is made at the old default
 * and re-reads the level when it changes (Settings 'quality'). A level the player stored is never touched; with
 * localStorage blocked nothing is stored, so the pick simply runs on every load. A WebGPU start that fell back to the
 * classic renderer gives an engine like any other: one pick, after the fallback.
 */
let picked = '';

/** @param {{ gpuName?: string, backend?: string }} engine @param {(gl: any) => string} gpuOf @param {() => any} getGl */
export function pickOnFirstRun(engine, gpuOf, getGl) {
  try {
    if (Settings.hasStoredQuality()) return null;
    const data = gameData.graphicsPick;
    if (!data) return null;
    const nav = navigator;
    const r = pickGraphics({
      memory: nav.deviceMemory, cores: nav.hardwareConcurrency, gpuName: (engine && engine.gpuName) || gpuOf(getGl()),
      touch: typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches,
      ua: nav.userAgent, maxTouchPoints: nav.maxTouchPoints, data,
      screenW: typeof screen !== 'undefined' ? screen.width : 0, screenH: typeof screen !== 'undefined' ? screen.height : 0, dpr: (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1,
    });
    picked = `${r.level}:${r.why}`;
    Settings.set('quality', r.level);
    Settings.save(); // even when the pick equals the default: from now on it is stored, and never picked again
    return r;
  } catch (_) { return null; }
}

/** 'level:why' of this load's pick, '' when the player had a level of their own. */
export function lastPick() { return picked; }
