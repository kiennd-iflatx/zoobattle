/**
 * Linh Thú effects, independent of the game loop. Each call returns
 * `{ update(dt), dispose(), done }`. Import this module where a later pass wires them in.
 *
 *   rideTrail(root, element)
 *   eggDrop(pos) → also .egg (a spiritEgg)
 *   eggCrack(egg, stage)          stage 1..3
 *   eggFakeHatch(egg)
 *   eggHatchBurst(pos, element)
 *   sameElementDance(a, b, element)
 *   fakeFaint(model, element)
 *   elementSkill(element, from, to)
 *
 * Temple jokes live in comedy/spirit-gags.js (defineGag). Play with
 * Comedy.gag(SPIRIT_GAGS[element], player) — spiritHoa, spiritThuy, spiritMoc, spiritKim, spiritTho.
 * element is kim | moc | tho | thuy | hoa. pos / from / to are {x, y, z}.
 */
export { rideTrail } from './ride-trail.js';
export { eggDrop, eggCrack, eggHatchBurst } from './egg.js';
export {
  ELEMENTS, ELEMENT_LOOK, elementLook, qualityShare, particleCount,
} from './spirit-fx-rules.js';
