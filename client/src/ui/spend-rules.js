/** The pure rule of the spend gate (ui/spend.js): a price of 0 or less is free; otherwise the purse must hold at least the price. */
export const canAfford = (price, coins) => !(price > 0) || (typeof coins === 'number' && coins >= price);
/** How many coins are missing (0 when the price can be paid). */
export const missingOf = (price, coins) => (price > 0 ? Math.max(0, price - (coins || 0)) : 0);
