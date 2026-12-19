/**
 * Đột Nhập Bất Ổn — pure rules of how the precious animals and the Chuồng Quý look (no three.js, unit
 * tested). Every number comes from game-data: raid.looks (tiers, variants, signature moves), raid.stars,
 * raid.variants, and rewards.raid (the income a label shows).
 * A new species, tier, variant or pen level is data: these functions read it, the 3D code draws it.
 */
import gameData from '@shared/game-data';

const RAID = gameData.raid;
const LOOKS = RAID.looks;
const own = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k) && k[0] !== '_';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const FAMILIES = ['hopper', 'bird', 'small', 'bear', 'cat', 'hoof'];
export const VARIANT_KINDS = ['plain', 'giant', 'gold', 'rainbow', 'glow'];

/** The rarity tier of a species ('quy' when unknown, the lowest). */
export const tierOf = species => (own(RAID.species, species) && RAID.species[species].rarity) || 'quy';
/** The tier's look (raid.looks.tiers), the lowest tier's for an unknown one. */
export const tierLook = tier => LOOKS.tiers[tier] || LOOKS.tiers.quy;
/** 0 for the lowest tier, 1, 2…: the order of raid.looks.tiers. */
export const tierRank = tier => Math.max(0, Object.keys(LOOKS.tiers).filter(k => k[0] !== '_').indexOf(tier));
const starIndex = stars => clamp((stars | 0) - 1, 0, RAID.stars.max - 1);

/** How a variant is drawn: 'plain' | 'giant' | 'gold' | 'rainbow' | 'glow' (raid.looks.variants.<id>.kind). */
export function variantKind(variant) {
  const v = own(LOOKS.variants, variant) ? LOOKS.variants[variant] : null;
  return (v && VARIANT_KINDS.includes(v.kind)) ? v.kind : 'plain';
}
const hex = s => (typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : null);

/**
 * The size of a precious animal (× its zoo model): its stars (raid.stars.scale) × its tier
 * (raid.looks.tiers.size) × its variant (raid.variants.<id>.scale, Khổng Lồ).
 */
export function scaleOf(a) {
  const s = RAID.stars.scale[starIndex(a.stars)] || 1;
  const v = own(RAID.variants, a.variant) ? RAID.variants[a.variant] : null;
  return s * (tierLook(tierOf(a.species)).size || 1) * ((v && v.scale) || 1);
}

/** Everything the 3D code needs to dress one animal ({ species, stars, variant }). */
export function lookOf(a) {
  const tier = tierOf(a.species), T = tierLook(tier);
  const sp = own(RAID.species, a.species) ? RAID.species[a.species] : {};
  const kind = variantKind(a.variant), V = own(LOOKS.variants, a.variant) ? LOOKS.variants[a.variant] : {};
  const glowK = LOOKS.starGlow[starIndex(a.stars)] || 1;
  return {
    tier, rank: tierRank(tier), kind,
    family: FAMILIES.includes(sp.family) ? sp.family : 'small',
    trick: sp.trick || 'hop',
    sig: tier === 'huyen' && sp.sig && own(LOOKS.sigs, sp.sig) ? sp.sig : null,
    scale: scaleOf(a),
    glow: kind === 'gold' ? (hex(V.color) || 0xffd23f) : kind === 'glow' ? (hex(V.color) || 0x7dffcf) : (hex(T.glow) || 0xffffff),
    tint: hex(V.color),
    halo: (T.halo || 0) * glowK + (kind === 'plain' || kind === 'giant' ? 0 : 0.08),
    sparkles: Math.round((T.sparkles || 0) * (0.7 + 0.3 * glowK)) + (kind === 'rainbow' || kind === 'gold' ? 2 : 0),
    ring: T.ring || 0, rays: T.rays || 0,
    shimmer: !!T.shimmer || kind === 'gold' || kind === 'rainbow',
    crown: !!T.crown, drama: clamp(T.drama || 1, 1, 3),
  };
}

/** A signature move's Vietnamese name (raid.looks.sigs), or ''. */
export const sigName = sig => (own(LOOKS.sigs, sig) ? LOOKS.sigs[sig] : '');
