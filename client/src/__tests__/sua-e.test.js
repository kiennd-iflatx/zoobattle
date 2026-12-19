/** sua-e (13-12): Chuồng Linh Thú owner bugs #34 a-e, #35, #36: quest ways, wording, jar line, scrollbar, panel height, the egg model. */
import fs from 'fs';
import path from 'path';
import gameData from '@shared/game-data';
import viPen from '../../../shared/i18n/vi/pen.json';
import enPen from '../../../shared/i18n/en/pen.json';
import viHq from '../../../shared/i18n/vi/homequest.json';
import enHq from '../../../shared/i18n/en/homequest.json';
import { PenCue } from '../game/linh-pen/pen-cue.js';

const css = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

describe('#34a the Linh Thú quests go to a Linh Thú, not to an empty pen', () => {
  const types = [...gameData.homeQuest.daily.types, ...gameData.homeQuest.weekly.types];
  it('feeding and riding walk to the nearest Linh Thú (yard or pen)', () => {
    for (const id of ['penFeed', 'ride']) for (const q of types.filter(x => x.id === id)) expect(q.go).toBe('beast');
  });
  it('every task that goes to the pen\'s gate still needs the pen (a Linh Thú owned)', () => {
    for (const q of types.filter(x => x.go === 'pen')) expect(q.needs).toBeTruthy();
  });
});

describe('#34b the words match what is seen: yard = outside, pen = in the chuồng', () => {
  it('the pen packs never call putting a Linh Thú into the pen "thả rông"', () => {
    for (const k of ['loose', 'looseNone', 'put', 'jarIdle', 'perksNone']) expect(viPen[k]).not.toMatch(/thả/i);
    expect(viPen.loose).toMatch(/^Trong chuồng/); expect(viPen.put).toBe('Nhốt'); expect(viPen.take).toBe('Thả rông'); expect(viPen.mine).toMatch(/^Thả rông/);
    expect(enPen.loose).toMatch(/^In the pen/);
    expect(viHq.task_penFeed).not.toMatch(/thả/i); expect(enHq.task_penFeed).not.toMatch(/loose/i);
  });
});

describe('#34c/e the words of the feed button and the empty jar exist in both languages', () => {
  it('has them', () => { for (const k of ['feedBtn', 'jarNone', 'jarLeft', 'feedNone']) { expect(viPen[k]).toBeTruthy(); expect(enPen[k]).toBeTruthy(); } expect(viPen.jarNone).toBe('Cho Linh Thú vào chuồng để đẻ xu'); });
});

describe('#34e leftover coins count while the pen is empty', () => {
  it('the cue holds the jar\'s coins even when its cap is 0', () => {
    PenCue.set({ mine: true, cue: { jar: 12, cap: 0, rate: 0, left: 1000, now: 0 }, eggs: [], up: 0 });
    expect(PenCue.get().jar.coins).toBe(12);
    expect(PenCue.get().jar.full).toBe(false);
    PenCue.set(null);
  });
});

describe('#34d/#36 the panel CSS', () => {
  const panels = css('styles/features/panels.css');
  it('styles the scrollbar of every game panel (standard and WebKit), the gutter reserved', () => {
    expect(panels).toMatch(/:where\(\.gamePanel[^{]*\{[^}]*scrollbar-width: thin;[^}]*scrollbar-color/);
    expect(panels).toMatch(/::-webkit-scrollbar-thumb/); expect(panels).toMatch(/scrollbar-gutter: stable/);
  });
  it('hangs every hung panel (bag, friends, trophies, pen) with ONE rule inside the screen, as specific as the hub band so load order cannot undo it (bang-cut)', () => {
    const home = css('styles/hud/home.css');
    expect(home).toMatch(/html:not\(\.scr-phone\):not\(\.scr-low\) \.gamePanel\.homeBag, html:is\(\.scr-phone, \.scr-low\) \.gamePanel\.homeBag \{[^}]*max-height: min\(var\(--hang-max, 9999px\), calc\(100dvh - var\(--topbar-bottom, 56px\) - 32px\)\)/);
    expect(home).toMatch(/box-sizing: border-box/);
  });
  it('guards the frame of every standalone panel in JS too (resize, content growth)', () => {
    const shell = css('ui/panel-shell.js');
    expect(shell).toMatch(/export function keepInWindow/);
    expect(shell).toMatch(/new ResizeObserver\(run\)/); expect(shell).toMatch(/addEventListener\('resize', run/);
  });
});

describe('one money word: xu (never "xèng") in any text a player reads', () => {
  const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])) : [];
  const root = path.join(__dirname, '../../../shared');
  it('no Vietnamese pack or game-data text has it', () => {
    const files = [...walk(path.join(root, 'i18n/vi')), ...walk(path.join(root, 'game-data')).filter(f => f.endsWith('.json'))];
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter(f => /xèng/i.test(fs.readFileSync(f, 'utf8')))).toEqual([]);
  });
  it('the home names (shared/config.ts) do not have it either', () => expect(fs.readFileSync(path.join(root, 'config.ts'), 'utf8')).not.toMatch(/xèng/i));
});
