/** The home gate: going (Đi săn / Tới Sở Thú) is the main action there; the bell answers only a player standing right at the bell. */
import gameData from '@shared/game-data';

const H = gameData.homestead, bell = H.actions.ring_bell, at = H.spots[bell.spot], gate = H.spots.gate;

test('the bell is reached only from right beside it, a smaller reach than its distance to the gate', () => {
  const apart = Math.hypot(at.x - gate.x, at.z - gate.z);
  expect(bell.range).toBeLessThanOrEqual(1);
  expect(bell.range).toBeLessThan(apart); // (standing on the gate, the bell is out of reach)
});

test('anywhere within reach of the gate that is not at the bell, only the gate is offered', () => {
  const GATE_RANGE = 2.6; // (plaza_gate interaction: range 2.6)
  let both = 0, onlyBell = 0;
  for (let x = gate.x - GATE_RANGE; x <= gate.x + GATE_RANGE; x += 0.1) for (let z = gate.z - GATE_RANGE; z <= gate.z + GATE_RANGE; z += 0.1) {
    const nearGate = Math.hypot(x - gate.x, z - gate.z) <= GATE_RANGE, nearBell = Math.hypot(x - at.x, z - at.z) <= bell.range;
    if (nearGate && nearBell) both++;
    if (!nearGate && nearBell) onlyBell++;
  }
  expect(both).toBeGreaterThan(0); // (the bell is still rung from beside it, a step from the gate)
  expect(onlyBell).toBe(0);
});
