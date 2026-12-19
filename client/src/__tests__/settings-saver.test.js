describe('Settings batterySaver', () => {
  test('default off, set saves and reloads', async () => {
    const store = {};
    global.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem() {} };
    jest.resetModules();
    const { Settings } = await import('../game/settings.js');
    expect(Settings.get('batterySaver')).toBe(false);
    let seen = null; Settings.on((k, v) => { if (k === 'batterySaver') seen = v; });
    Settings.set('batterySaver', true);
    expect(seen).toBe(true);
    jest.resetModules();
    const again = await import('../game/settings.js');
    expect(again.Settings.get('batterySaver')).toBe(true);
  });
});
