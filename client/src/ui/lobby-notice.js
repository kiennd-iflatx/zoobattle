/**
 * Lobby notices — "X mở sảnh …! Bấm 🎮 để tham gia" for every booth game, through one door so the
 * per-player budget (game-data `lobby.noticesPerPlayer` per `noticeWindowSec`) counts all games
 * together and the notice sounds once. The server already marks which lobbies may be announced
 * (`announce`); the 🎮 button's count shows the others. The notice is one toast line (the notification centre was
 * cut; its text says "Bấm 🎮 để tham gia"), with the notice sound.
 */
import gameData from '@shared/game-data';
import { Settings } from '../game/settings.js';
import { takeNoticeSlot } from './notice-rules.js';
import { Sound } from '../audio/sound.js';
import { UI } from './hud.js';
import { Newcomer } from '../game/newcomer.js';

const shown = []; // moments of the notices shown, oldest first
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/**
 * @param {boolean} announce  the server's flag on the lobby state
 * @param {{ icon: string, text: string }} n
 * @returns {boolean} true when the notice went out
 */
export function announceLobby(announce, { icon, text }) {
  if (!announce || Settings.get('gameInvites') !== 'all') return false;
  if (Newcomer.early()) return false; // the first minutes are the egg's, nobody's lobby (the 🎮 button still counts it)
  if (!takeNoticeSlot(shown, now(), gameData.lobby)) return false;
  UI.toast(`${icon} ${text}`, 5000);
  Sound.play('pop');
  return true;
}
