/**
 * What the HUD's one action slot shows for the owner's main action (game/games.js Games.primary(); ui/game-hud.js draws it), pure:
 *   'thumb'  a plain action ({ label… }) is the big round thumb button on compact screens (touch, tablets); a desktop's own bar keeps it
 *   'el'     the game's own button ({ el }) shows on every screen, in the same corner
 *   null     nothing
 * The owner answers alone (Games.primary), so two games' buttons are never both on the screen.
 */
export function slotKind(primary, compact) {
  if (!primary) return null;
  if (primary.el) return 'el';
  return compact ? 'thumb' : null;
}
