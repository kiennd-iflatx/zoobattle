import { replaceInPlace, applyGameData, applyGameDataPatch, applyPacks, applyPacksPatch, syncGameData } from '../game-data-sync.ts';

const mem = () => { const m = new Map<string, string>(); return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); } }; };
const body = { data: { a: { n: 2 } }, overlays: [] as unknown[] };
const reply = (j: unknown) => async () => ({ ok: true, json: async () => j });

describe('replaceInPlace', () => {
  test('keeps object identity, replaces arrays and values, removes gone keys', () => {
    const inner = { x: 1, y: 2 };
    const t: Record<string, unknown> = { o: inner, list: [1, 2, 3], gone: 1, v: 'a' };
    replaceInPlace(t, { o: { x: 5, z: 9 }, list: [7], v: 'b', added: { k: 1 } });
    expect(t.o).toBe(inner);
    expect(inner).toEqual({ x: 5, z: 9 });
    expect(t.list).toEqual([7]);
    expect('gone' in t).toBe(false);
    expect(t).toMatchObject({ v: 'b', added: { k: 1 } });
  });
});

describe('applyGameData', () => {
  test('lays the data, then the overlays', () => {
    const g: Record<string, unknown> = { a: { n: 1, name: 'x' } };
    applyGameData(g, { data: { a: { n: 3, name: 'x' } }, overlays: [{ a: { name: 'ex' } }] });
    expect(g).toEqual({ a: { n: 3, name: 'ex' } });
  });
});

describe('syncGameData', () => {
  test('same hash as the bundle: nothing downloaded, nothing applied', async () => {
    const r = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: reply({ hash: 'H', same: true }) });
    expect(r.kind).toBe('bundled');
    expect(r.body).toBeNull();
  });
  test('asks with the hashes it holds', async () => {
    const urls: string[] = [];
    await syncGameData({ url: '/u', lang: 'en', bundledHash: 'H', fetchFn: async (u) => { urls.push(u); return { ok: true, json: async () => ({ hash: 'H', same: true }) }; } });
    expect(urls[0]).toBe('/u?lang=en&have=H&from=H'); // from = the bundle's version: the server answers a patch from it
  });
  test('a new version is returned and kept; the next visit with the same version uses the stored copy', async () => {
    const st = mem();
    const first = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: reply({ hash: 'N', ...body }) });
    expect(first.kind).toBe('server');
    expect(first.body!.data).toEqual(body.data);
    let asked = '';
    const second = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: async (u) => { asked = u; return { ok: true, json: async () => ({ hash: 'N', same: true }) }; } });
    expect(asked).toBe('/u?lang=vi&have=H%2CN&from=H');
    expect(second.kind).toBe('cache');
    expect(second.body!.data).toEqual(body.data);
  });
  test('a stored copy of another build is ignored', async () => {
    const st = mem();
    await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'OLD', storage: st, fetchFn: reply({ hash: 'N', ...body }) });
    const r = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: async () => { throw new Error('down'); } });
    expect(r.kind).toBe('failed');
  });
  test('failure: the stored copy if any, else the bundle; never throws', async () => {
    const st = mem();
    expect((await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: async () => { throw new Error('x'); } })).kind).toBe('failed');
    expect((await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}) }) })).kind).toBe('failed');
    await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: reply({ hash: 'N', ...body }) });
    expect((await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: async () => { throw new Error('x'); } })).kind).toBe('cache');
  });
  test('garbage answer falls back', async () => {
    expect((await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: reply({ hash: 'N', data: 5 }) })).kind).toBe('failed');
  });
  test('timeout: starts with the bundle', async () => {
    const t0 = Date.now();
    const r = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', timeoutMs: 60, fetchFn: () => new Promise(() => {}) });
    expect(r.kind).toBe('failed');
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});

describe('a patch from the bundle (one request, a few bytes)', () => {
  const patchReply = { hash: 'N', from: 'H', patch: { data: { a: { n: 9 } }, packs: { vi: { hud: { k: 'moi' } } } } };
  test('a patch answer is returned, kept under the new hash and replayed from the stored copy', async () => {
    const st = mem();
    const first = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: reply(patchReply) });
    expect(first.kind).toBe('patch');
    expect(first.body).toBeNull();
    expect(first.patch).toEqual(patchReply.patch);
    const second = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', storage: st, fetchFn: reply({ hash: 'N', same: true }) });
    expect(second.kind).toBe('cache');
    expect(second.patch).toEqual(patchReply.patch);
  });
  test('a patch from some other version is not trusted', async () => {
    const r = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: reply({ ...patchReply, from: 'X' }) });
    expect(r.kind).toBe('failed');
  });
  test('applyGameDataPatch lays data in place and says whether the overlays came; packs go to the registrar', () => {
    const inner = { n: 1, name: 'x' };
    const g: Record<string, unknown> = { a: inner };
    expect(applyGameDataPatch(g, { data: { a: { n: 9 } } })).toBe(false);
    expect(g.a).toBe(inner);
    expect(inner).toEqual({ n: 9, name: 'x' });
    expect(applyGameDataPatch(g, { overlays: [{ a: { name: 'ex' } }] })).toBe(true);
    expect(inner.name).toBe('ex');
    const seen: string[] = [];
    applyPacksPatch(patchReply.patch as never, (l, areas) => seen.push(l + JSON.stringify(areas)));
    expect(seen).toEqual(['vi{"hud":{"k":"moi"}}']);
    const seen2: string[] = [];
    applyPacks({ data: {}, overlays: [], packs: { en: { x: { y: 'z' } } } }, (l) => seen2.push(l));
    expect(seen2).toEqual(['en']);
  });
});

describe('the schedule profile of the server', () => {
  test('every answer kind carries it to the caller (the data is served without it)', async () => {
    const same = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: reply({ hash: 'H', same: true, profile: 'intl' }) });
    expect([same.kind, same.profile]).toEqual(['bundled', 'intl']);
    const patch = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: reply({ hash: 'N', from: 'H', patch: { data: {} }, profile: 'intl' }) });
    expect([patch.kind, patch.profile]).toEqual(['patch', 'intl']);
    const full = await syncGameData({ url: '/u', lang: 'vi', bundledHash: 'H', fetchFn: reply({ hash: 'N', ...body, profile: 'vn' }) });
    expect([full.kind, full.profile]).toEqual(['server', 'vn']);
  });
});
