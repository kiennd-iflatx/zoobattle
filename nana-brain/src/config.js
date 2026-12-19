// Loads brain/config.json and resolves paths relative to the brain folder.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

export const BRAIN_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadConfig(file = path.join(BRAIN_DIR, 'config.json'), overrides = {}) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const cfg = deepMerge(raw, overrides);
  const base = path.dirname(path.resolve(file));
  cfg.paths = {
    brain: BRAIN_DIR,
    music: path.resolve(base, cfg.musicDir),
    data: path.resolve(base, cfg.dataDir),
    persona: path.resolve(base, cfg.personaDir),
    knowledge: path.resolve(base, cfg.knowledgeDir || 'knowledge'),
  };
  return cfg;
}

export function deepMerge(a, b) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b === undefined ? a : b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' ? deepMerge(a[k], v) : v;
  }
  return out;
}

// Loads the secrets file into process.env (CLAUDE_API_KEY, RESIDENT_BRIDGE_KEY). A key is never printed or logged.
export function loadEnvFile() {
  const file = process.env.NANA_ENV_FILE || path.resolve(BRAIN_DIR, '..', '.env');
  if (!fs.existsSync(file)) return false;
  try {
    // Only the variables we need are taken from the file; nothing is printed.
    const vars = parseEnv(fs.readFileSync(file, 'utf8'));
    for (const k of ['CLAUDE_API_KEY', 'RESIDENT_BRIDGE_KEY', 'NANA_GAME_URL']) if (vars[k] && !process.env[k]) process.env[k] = vars[k];
    return !!process.env.CLAUDE_API_KEY;
  } catch { return false; }
}
