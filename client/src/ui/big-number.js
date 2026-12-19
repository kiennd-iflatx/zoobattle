/**
 * The one way the client writes Zoo Coin amounts: formatBig (compact, HUD / pops / toasts / news),
 * formatFull (every digit with dot groups, price tags and "còn thiếu"), formatGain (signed compact).
 * The rules live in shared/big-number so server texts read the same.
 */
export { formatBig, formatFull, formatGain, formatDec, formatNum } from '@shared/big-number';

/** Kept for the precious-animal labels: the same compact writer as formatBig (one formatter only). */
import { formatBig } from '@shared/big-number';
import '../i18n.js';
