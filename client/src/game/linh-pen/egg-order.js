/** The order eggs are shown in, panel cards and nest spots alike (pure): the order they were laid (the egg id), so an egg keeps its place when its time changes (straw, speed-up) and a tap never seems to move another egg. */
export const eggOrder = eggs => (eggs || []).slice().sort((a, b) => a.id - b.id);
