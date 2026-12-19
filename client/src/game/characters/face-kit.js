/**
 * Pieces shared by the faces of every character built from data (nana.js, ba-nana.js): a face is a list of thin boxes
 * on the front of the head ([w, h, d, paletteKey, x, y, z, rot?], head-local, y up from the head's bottom).
 */
export const FZ = 0.632; // the face plate: the head's front plus a little
export const eye = (s, y = 0.65) => [0.2, 0.28, 0.03, 'eyeBrown', 0.31 * s, y, FZ];

export const cheeks = (y = 0.45) => [[0.16, 0.08, 0.025, 'cheek', -0.43, y, FZ], [0.16, 0.08, 0.025, 'cheek', 0.43, y, FZ]];
export const smile = [[0.14, 0.035, 0.026, 'hairDark', 0, 0.36, FZ], [0.045, 0.045, 0.026, 'hairDark', -0.085, 0.395, FZ], [0.045, 0.045, 0.026, 'hairDark', 0.085, 0.395, FZ]];
export const glints = s => [[0.075, 0.085, 0.036, 'eyeWhite', 0.265 * s, 0.72, FZ], [0.05, 0.05, 0.035, 'eyeWhite', 0.355 * s, 0.59, FZ]];
export const lash = s => [[0.06, 0.045, 0.035, 'eyeBrown', s < 0 ? -0.20 : 0.41, 0.76, FZ]]; // as on the approved page (the two lashes differ)
export const line = (s, y) => [[0.26, 0.04, 0.034, 'eyeBrown', 0.31 * s, y, FZ + 0.004], [0.05, 0.05, 0.034, 'eyeBrown', 0.31 * s + 0.15 * s, y - 0.04, FZ + 0.004]];


