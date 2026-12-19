// A kit button for the old game sections that live inside a kit panel (the 🎮 card). A bare <button> inside a panel
// loses its face to the kit's reset, so every button there is a kit button. kind: 'leaf' (go) | 'ghost' | 'secondary'.
import { button } from '../ui2/button.js';

/** @returns {HTMLButtonElement} the kit button; `cls` 'ghost' = quiet, 'on' = chosen (pressed), '' = the main green one. */
export function kitBtn(text, cls, onClick, extra) {
  const kind = cls === 'ghost' ? 'ghost' : cls === 'on' ? 'secondary' : 'leaf';
  const opt = { kind, label: String(text == null ? '' : text), className: extra || '', onClick: (e) => onClick(e) };
  if (cls === 'on') opt.pressed = true;
  return button(opt).el;
}
