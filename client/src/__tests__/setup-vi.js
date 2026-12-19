// Client tests read Vietnamese text: load the vi pack the way the game does at boot.
import fs from 'fs';
import path from 'path';
import { registerPack, setLang } from '../i18n.js';

const dir = path.resolve(__dirname, '../../../shared/i18n/vi');
const areas = {};
for (const f of fs.readdirSync(dir)) if (f.endsWith('.json')) areas[f.replace(/\.json$/, '')] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
registerPack('vi', areas);
setLang('vi');
