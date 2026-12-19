import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';

export function tmpCfg(overrides = {}) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'nana-test-'));
  return loadConfig(undefined, { dataDir: data, ...overrides });
}
