/**
 * Text that names a key or the mouse ("Space", "E", "click") has a twin `<key>Touch` without it; `ti` picks the twin on a
 * touch HUD (the thumb cluster) so no keyboard hint shows on a phone. Without a twin the plain text is shown.
 */
import { t, hasText } from '../i18n.js';
import { hudTouch } from './screen.js';

export const ti = (key, params) => (hudTouch() && hasText(key + 'Touch') ? t(key + 'Touch', params) : t(key, params));
