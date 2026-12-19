// Memory: a day journal (JSON lines) + small blocks that live in the prompt:
// people (regulars, harmless facts only), home notes, projects, wishes (the "sổ ước").
// Only what cannot be looked up again is kept. A dated backup copy is made once a day.
import fs from 'node:fs';
import path from 'node:path';
import { appendJsonl, readJsonl, readJson, writeJson, dayStamp, ensureDir, clip } from './util.js';

const MAX_PEOPLE = 40;
const MAX_FACTS = 5;
const MAX_HOME = 12;
const MAX_WISHES = 30;

export class Memory {
  constructor(dataDir, personaDir) {
    this.dir = path.join(dataDir, 'memory');
    this.journalDir = path.join(dataDir, 'journal');
    this.backupDir = path.join(dataDir, 'backup');
    this.wishFile = path.join(dataDir, 'so-uoc.md');
    ensureDir(this.dir);
    this.people = readJson(path.join(this.dir, 'people.json'), {});
    this.home = readJson(path.join(this.dir, 'home.json'), []);
    const seed = readJson(path.join(personaDir, 'seed-projects.json'), []);
    this.projects = readJson(path.join(this.dir, 'projects.json'), seed);
    this.wishes = readJson(path.join(this.dir, 'wishes.json'), []);
    this.meta = readJson(path.join(this.dir, 'meta.json'), { lastReflectAt: null, lastBackupDay: null, summaries: [] });
  }

  save() {
    writeJson(path.join(this.dir, 'people.json'), this.people);
    writeJson(path.join(this.dir, 'home.json'), this.home);
    writeJson(path.join(this.dir, 'projects.json'), this.projects);
    writeJson(path.join(this.dir, 'wishes.json'), this.wishes);
    writeJson(path.join(this.dir, 'meta.json'), this.meta);
  }

  journal(now, entry) { appendJsonl(path.join(this.journalDir, `${dayStamp(now)}.jsonl`), { at: now, ...entry }); }

  journalOf(day) { return readJsonl(path.join(this.journalDir, `${day}.jsonl`)); }

  seePerson(name, now) {
    if (!name) return;
    const p = this.people[name] || { facts: [], firstSeen: dayStamp(now), visits: 0 };
    p.lastSeen = dayStamp(now);
    p.visits += 1;
    this.people[name] = p;
    const names = Object.keys(this.people);
    if (names.length > MAX_PEOPLE) {
      names.sort((a, b) => (this.people[a].lastSeen < this.people[b].lastSeen ? -1 : 1));
      for (const n of names.slice(0, names.length - MAX_PEOPLE)) delete this.people[n];
    }
  }

  // Facts were already checked by safety.factIsSafe.
  note(about, text, now) {
    if (!about || about === 'home') {
      if (!this.home.includes(text)) this.home.push(text);
      this.home = this.home.slice(-MAX_HOME);
    } else {
      this.seePerson(about, now);
      const p = this.people[about];
      p.visits -= 1; // a note is not a visit
      if (!p.facts.includes(text)) p.facts.push(text);
      p.facts = p.facts.slice(-MAX_FACTS);
    }
    this.save();
  }

  wish(text, now) {
    const w = this.wishes.find((x) => x.skill === text);
    if (w) w.count += 1; else this.wishes.push({ skill: text, count: 1, firstAt: dayStamp(now) });
    this.wishes = this.wishes.slice(-MAX_WISHES);
    this.save();
    this.writeWishFile();
  }

  writeWishFile() {
    const lines = ['# Sổ ước của Nana', '', 'Những kỹ năng Nana muốn có mà game chưa có (Nana tự ghi; chủ nhân đọc).', '',
      '| Kỹ năng ước | Số lần | Từ ngày |', '|---|---|---|',
      ...this.wishes.map((w) => `| ${w.skill.replace(/\|/g, '/')} | ${w.count} | ${w.firstAt} |`)];
    fs.writeFileSync(this.wishFile, lines.join('\n') + '\n');
  }

  // name = project id or a new goal; text = progress / step done.
  project(name, text, now) {
    let p = this.projects.find((x) => x.id === name || x.goal === name);
    if (!p) {
      if (this.projects.filter((x) => !x.finished).length >= 3) return false;
      p = { id: slug(name || text), goal: name || text, steps: [], progress: '' };
      this.projects.push(p);
    }
    const step = p.steps.find((s) => !s.done && overlap(s.text, text) >= 0.6);
    if (step) step.done = true;
    p.progress = clip(text, 120);
    p.lastTouched = dayStamp(now);
    if (p.steps.length && p.steps.every((s) => s.done)) p.finished = dayStamp(now);
    this.save();
    return true;
  }

  // Text block for the prompt (kept short).
  block() {
    const people = Object.entries(this.people)
      .sort((a, b) => (a[1].lastSeen < b[1].lastSeen ? 1 : -1)).slice(0, 12)
      .map(([n, p]) => `- ${n} (ghé ${p.visits} lần, lần cuối ${p.lastSeen})${p.facts.length ? ': ' + p.facts.join('; ') : ''}`);
    const projects = this.projects.filter((p) => !p.finished).map((p) => {
      const steps = p.steps.map((s) => `${s.done ? '[x]' : '[ ]'} ${s.text}`).join(' / ');
      return `- [${p.id}] ${p.goal} — ${steps}${p.progress ? ` — tiến độ: ${p.progress}` : ''}`;
    });
    const summaries = (this.meta.summaries || []).slice(-3).map((s) => `- ${s.day}: ${s.text}`);
    return [
      '## People Nana knows (harmless facts only)', people.join('\n') || '- (chưa ai)',
      '## Home notes', this.home.map((h) => `- ${h}`).join('\n') || '- (trống)',
      '## Projects (multi-day)', projects.join('\n') || '- (chưa có)',
      '## Wishes already written in the wish book', this.wishes.map((w) => `- ${w.skill}`).join('\n') || '- (trống)',
      '## Recent days', summaries.join('\n') || '- (chưa có)',
    ].join('\n');
  }

  // Apply a reflection result (already validated). Keeps the shapes small.
  applyReflection(r, now, safety) {
    if (Array.isArray(r.people)) {
      for (const p of r.people) {
        if (!p || !p.name || !this.people[p.name]) continue; // never invent people
        this.people[p.name].facts = (p.facts || []).filter((f) => typeof f === 'string' && safety.factIsSafe(f)).slice(0, MAX_FACTS).map((f) => clip(f, 120));
      }
    }
    if (Array.isArray(r.home) && r.home.length) this.home = r.home.filter((h) => typeof h === 'string' && safety.factIsSafe(h)).slice(0, MAX_HOME).map((h) => clip(h, 120));
    if (Array.isArray(r.projects)) {
      const keep = r.projects.filter((p) => p && p.goal && safety.factIsSafe(p.goal)).slice(0, 4).map((p) => ({
        id: slug(p.id || p.goal), goal: clip(p.goal, 120),
        steps: (p.steps || []).slice(0, 8).filter((s) => s && typeof s.text === 'string').map((s) => ({ text: clip(s.text, 100), done: !!s.done })),
        progress: clip(p.progress || '', 120), lastTouched: dayStamp(now),
      }));
      if (keep.length) this.projects = keep;
    }
    if (typeof r.summary === 'string' && r.summary.trim()) {
      this.meta.summaries = [...(this.meta.summaries || []), { day: dayStamp(now), text: clip(r.summary, 300) }].slice(-14);
    }
    this.meta.lastReflectAt = now;
    this.save();
  }

  // Dated copy of the memory folder, once per day.
  backup(now) {
    const day = dayStamp(now);
    if (this.meta.lastBackupDay === day) return false;
    const dest = path.join(this.backupDir, day);
    fs.cpSync(this.dir, dest, { recursive: true });
    this.meta.lastBackupDay = day;
    this.save();
    return dest;
  }
}

// Share of the step's words found in the progress text (case and accents kept).
function overlap(step, text) {
  const words = (x) => String(x).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  const a = words(step);
  const b = new Set(words(text));
  return a.length ? a.filter((w) => b.has(w)).length / a.length : 0;
}

function slug(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'du-an';
}
