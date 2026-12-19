// Music: reads music/catalog.md (the table of tracks) and picks a track by a small rule.
import fs from 'node:fs';
import path from 'node:path';

export function loadCatalog(musicDir) {
  const file = path.join(musicDir, 'catalog.md');
  const tracks = [];
  if (!fs.existsSync(file)) return tracks;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 6 || !/\.mp3$/i.test(cells[1])) continue;
    const fileName = cells[1];
    if (!fs.existsSync(path.join(musicDir, fileName))) continue;
    tracks.push({ file: fileName, title: cells[2], feel: cells[3], fits: cells[4] });
  }
  return tracks;
}

// Which track suits the situation. Keys match file-name stems of the catalog.
export function chooseTrack(tracks, { hour = 12, weather = '', act = '', mood = null, want = null } = {}) {
  if (!tracks.length) return null;
  const by = (stem) => tracks.find((t) => t.file.startsWith(stem));
  const rain = /rain|storm|mua|mưa|drizzle/i.test(weather || '');
  const a = act || '';
  let pick = null;
  if (want) pick = tracks.find((t) => t.file === want) || null;
  if (!pick) {
    if (hour >= 22 || hour < 5 || (mood && mood.energy < 0.2)) pick = by('drifting-moonlight-sleep');
    else if (hour >= 19 && !rain) pick = by('voice-mountain-mist');
    else if (rain && /feed|hens|yawn/.test(a)) pick = by('rain-paper-window-5');
    else if (/write|read/.test(a)) pick = by('rain-paper-window-3');
    else if (/sweep|cook|stir|water/.test(a)) pick = by('rain-paper-window-4');
    else if (rain) pick = by('rain-paper-window-1');
    else pick = by('rain-paper-window-2');
  }
  return pick || tracks[0];
}

export function trackUrl(cfg, track) {
  return `http://${cfg.host}:${cfg.port}/music/${encodeURIComponent(track.file)}`;
}
