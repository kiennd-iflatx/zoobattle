/**
 * The Cà khịa block at the end of the Tương tác card (a section of ui/playtogether.js): a divider, the orange-red "Cà khịa" button
 * (it acts at once: no invitation) with the line under it ("Hôm nay còn n lần có thưởng", or why it cannot). My titles and history
 * are tabs of the Xã hội panel (./panel.js). The card's own click listener runs the button (ui2 arm). Styles: ui-packs/v1/features/khia.css (kh-).
 *   createSection({ start() }) → { el, update(sectionOf(look)) }
 */
import { button } from '../../ui2/button.js';
import { el } from '../../ui2/dom.js';
import { setText } from '../../ui2/live.js';
import { t } from '../../i18n.js';

export function createSection({ start }) {
  const root = el('div', 'kh-sec');
  const rule = el('div', 'kh-rule');
  const goData = (on, busy) => ({ kind: 'primary', label: t('khia.button'), className: 'kh-go', disabled: !on, busy: !!busy, onClick: () => start() });
  const go = button(goData(false, true));
  const line = el('p', 'kh-line');
  root.append(rule, go.el, line);
  return {
    el: root,
    update(s) {
      go.update(goData(s.can, s.busy));
      root.classList.toggle('kh-off', !s.can && !s.busy);
      setText(line, s.lineKey ? t(s.lineKey, s.params) : (s.line || ''));
    },
  };
}
