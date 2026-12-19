/**
 * Where the portrait's camera looks (portrait.js). `face`: the height of the eyes in the model (fight.js makePerson `eyes`: the real head, never the bounding box of a tall hat or hair, which put the frame too high and left only a hat's crown), `k` the
 * model's scale. The head and its hair rise to about HEAD above the eyes; the frame keeps that and a little air over it, and
 * ends on the shoulders. (Measured on the drawn plate: the old centre sat 0.18 k too low and cut the hair.)
 */
export const HEAD = 0.45; // × k above the eyes: the top of the hair
export const FRAME = (face, k, wide) => (wide ? { y: (face + 0.08) * k, span: 1.12 * k } : { y: (face + 0.1) * k, span: 0.9 * k }); // (wide: a hat, an aura's sparkles stand round)
