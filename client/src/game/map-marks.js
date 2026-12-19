/**
 * Extra marks on the open minimap, drawn after the players: each entry is
 * (ctx, toBg, k, rot) => void, where toBg(x, z) gives map image coordinates, k the line scale and
 * rot the map's turn (rotate a label by −rot to keep it upright).
 */
export const mapMarks = new Set();

