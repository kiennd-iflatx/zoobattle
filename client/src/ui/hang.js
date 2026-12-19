/**
 * A small panel (panel-shell.js makePanel) hanging from its button in the top row: under it, its right edge on the row's; a tap
 * anywhere outside closes it, the world stays under the finger. @returns place(), to call when it opens
 */
export function hang(panel, button) {
  function place() {
    const b = button(), row = b.parentNode, r = (row && row.getBoundingClientRect) ? row.getBoundingClientRect() : b.getBoundingClientRect();
    panel.root.style.top = Math.round(Math.max(b.getBoundingClientRect().bottom, r.bottom) + 8) + 'px';
    const vw = document.documentElement.clientWidth;
    panel.root.style.right = Math.max(8, Math.round(vw - r.right)) + 'px';
    // never off the left edge (a narrow phone, landscape notch): pull it back to 8 px from the left
    const box = panel.root.getBoundingClientRect(), left = box.left;
    if (box.width > 0 && left < 8) panel.root.style.right = Math.max(8, Math.round(parseFloat(panel.root.style.right) + left - 8)) + 'px';
  }
  window.addEventListener('resize', () => { if (panel.isOpen) place(); });
  document.addEventListener('pointerdown', e => {
    if (!panel.isOpen || panel.root.contains(e.target) || button().contains(e.target)) return; // (its button toggles)
    panel.close();
  }, true);
  return place;
}
