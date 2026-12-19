/** Client half of the QA message-flow trace: nothing starts without the sink the smoke run exposes. */
import { createNetTrace } from '../qa-trace.js';

describe('createNetTrace', () => {
  test('no sink on the page: null, no timer, no listener', () => {
    const win = { addEventListener: jest.fn() };
    expect(createNetTrace(win)).toBeNull();
    expect(createNetTrace(undefined)).toBeNull();
    expect(win.addEventListener).not.toHaveBeenCalled();
  });

  test('with a sink: counts what arrived and which handler (and its registrant) got it', () => {
    jest.useFakeTimers();
    const sent = [];
    const win = { __qaTraceSink: t => sent.push(t), addEventListener: jest.fn(), document: { hidden: false } };
    const tr = createNetTrace(win);
    function handler() {}
    tr.reg('onRaceTick', handler);
    tr.recv('race:tick');
    tr.handled('onRaceTick', [handler], false);
    tr.handled('onRaceTick', [handler], true); // a replay of a held message: no channel
    tr.stop();
    const lines = sent.join('\n').split('\n').map(l => JSON.parse(l));
    expect(lines.find(l => l.k === 'recv')).toMatchObject({ ch: 'race:tick', n: 1 });
    expect(lines.find(l => l.k === 'handle' && l.ch === 'race:tick')).toMatchObject({ ev: 'onRaceTick', n: 1 });
    expect(lines.find(l => l.k === 'handle' && l.ch === null)).toMatchObject({ n: 1 });
    jest.useRealTimers();
  });
});
