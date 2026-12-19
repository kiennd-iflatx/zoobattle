import { PATH_KINDS } from '../game/config.js';
import { t } from '../i18n.js';
import { ti } from '../ui/input-text.js';
import gameData from '@shared/game-data';

const animals = new Map(), props = new Map(), items = new Map();
const interactions = new Map(), characters = new Map(), armPoses = new Map(), actBodies = new Map();
const postures = new Map(), actions = new Map(), hooks = new Map(), fences = new Map(), stickerSets = [];
const exhibits = [], tools = new Map();

const need = (def, keys, kind) => keys.forEach(k => { if (def[k] === undefined) throw new Error(`${kind} "${def.id}" is missing the field "${k}"`); });
const addTool = t => { if (tools.has(t.id)) throw new Error('Duplicate tool id: ' + t.id); tools.set(t.id, t); };

// Công cụ vẽ đường (lõi)
Object.entries(PATH_KINDS).forEach(([k, d]) =>
  addTool({ id: 'path_' + k, cat: 'path', name: d.name, color: d.c2, paint: k, hint: ti('play-b-fx.pathHint', { name: d.name.toLowerCase() }) }));
addTool({ id: 'erase', cat: 'path', name: t('play-b-fx.erase'), color: '#e8e8e8', paint: null, hint: t('play-b-fx.eraseHint') });

/** Hành vi mặc định nếu loài không khai báo `behavior`. */
const DEFAULT_BEHAVIOR = (a, w) => [['wander', 3], ['idle', 2], ['graze', 2], ['goDrink', 1.5 * w]];

const Registry = {
  animals, props, items, interactions, characters, armPoses, actBodies, exhibits, postures, actions, fences, stickerSets,
  tool: id => tools.get(id),
  tools: () => [...tools.values()],

  /**
   * Động vật. Bắt buộc: id, name, speed, r, reach, model(scale) → { g, head, legs, legH, s, tail? }.
   * Tùy chọn: behavior(a, hasWater) → [[state, weight]], headPose(a, moving, t) → [hyScale, hz], follows: id loài trưởng thành để con non bám theo,
   *           pose(a, moving, t, dt) cho bộ phận riêng, editor: { scale, size, tag, color, mapColor, hint } | false.
   */
  defineAnimal(def) {
    // the name comes from game-data (Vietnamese) laid over by the language overlay; a def may still carry its own
    const named = (gameData.species && gameData.species[def.id]) || (gameData.spirits && gameData.spirits.species && gameData.spirits.species[def.id]) || (gameData.wildlife && gameData.wildlife.species && gameData.wildlife.species[def.id]);
    if (named && named.name) def.name = named.name;
    need(def, ['id', 'name', 'speed', 'r', 'reach', 'model'], 'Animal');
    def.behavior = def.behavior || DEFAULT_BEHAVIOR;
    animals.set(def.id, def);
    if (def.editor === false) return def;
    const e = def.editor || {};
    addTool({
      id: 'animal_' + def.id, cat: 'animal', name: def.name, animal: def.id,
      color: e.color || '#888', mapColor: e.mapColor, size: e.size || [1, 1], scale: e.scale || 1,
      tag: e.tag || def.name, hint: e.hint || t('play-b-fx.placeHint', { name: def.name.toLowerCase() })
    });
    return def;
  },
  /**
   * Vật đặt trên bản đồ (chuồng, tiện ích, cây…). Bắt buộc: id, cat, name, size [w,h], build(ctx, x, z, yaw, stamp).
   * Tùy chọn: color, hint, draw2D(g, w, h, stamp, tool), buildFirst, random: { zone: 'plaza'|'nature', weight }.
   */
  defineProp(def) {
    // the name is the build item's (game-data, in the player's language); a prop with no build item reads as its id (map editor only)
    const item = gameData.playerZoo && gameData.playerZoo.buildItems && gameData.playerZoo.buildItems[def.id];
    if (!def.name) def.name = (item && item.name) || String(def.id).replace(/_/g, ' ');
    need(def, ['id', 'cat', 'name', 'size', 'build'], 'Prop');
    // Va chạm KHAI BÁO (chuẩn chung): prop chỉ cần đặt `collide` + `build` vẽ hình; sau khi vẽ,
    // collision được áp TỰ ĐỘNG (chạy ở cả sở thú chính lẫn thế giới riêng vì cả hai đều gọi
    // prop.build(ctx)). `collide`: "full" (đặc cả ô footprint) | "round" (tròn, bán kính `collideR`)
    // | "none" (đi xuyên) | "custom"/bỏ trống (prop tự gọi ctx.block trong build như cũ).
    const c = def.collide;
    if (c === 'full' || c === 'rect' || c === 'round') {
      const orig = def.build;
      def.build = function (ctx, x, z, yaw, s) {
        orig.call(this, ctx, x, z, yaw, s);
        if (!ctx || typeof ctx.block !== 'function') return;
        const bw = (s && s.w) || def.size[0], bh = (s && s.h) || def.size[1];
        const quarter = (((Math.round((yaw || 0) / (Math.PI / 2)) % 2) + 2) % 2) === 1; // xoay 1/4 → đổi w,h
        const ew = quarter ? bh : bw, eh = quarter ? bw : bh, cell = ctx.cell || 1;
        if (c === 'round') {
          const r = def.collideR != null ? def.collideR : Math.min(ew, eh) * cell * 0.4;
          ctx.block({ x, z, r });
        } else {
          const hw = ew * cell / 2, hd = eh * cell / 2;
          ctx.block({ rect: [x - hw, z - hd, x + hw, z + hd] });
        }
      };
    }
    props.set(def.id, def);
    addTool({ id: def.id, cat: def.cat, name: def.name, color: def.color || '#999', size: def.size, hint: def.hint || t('play-b-fx.placeHint', { name: def.name.toLowerCase() }), prop: def });
    return def;
  },
  /** Món cầm tay. Bắt buộc: id, name, model(group). Tùy chọn: eatTime, litter, doneToast, roof(group). */
  defineItem(def) {
    need(def, ['id', 'name', 'model'], 'Item');
    items.set(def.id, Object.assign({ eatTime: 4, litter: false }, def));
    return def;
  },
  /**
   * Loại điểm tương tác (vị trí do vật thể đăng ký qua world.addPoint).
   * label(p), canUse(a, p), act, duration (người chơi), npcDuration, onDone(a, p), doneToast,
   * `bias` (m: counts as further than it is), `mounted: true` (used from the saddle; others get the rider off first), `yields` (a door gives way: +3 m),
   * reserve (giữ chỗ), range, npcWeight, npcUrgent, player (false = chỉ NPC), jitter [x,z], faceJitter, armPose(t, a).
   */
  defineInteraction(def) {
    need(def, ['id', 'canUse'], 'Interaction');
    const d = Object.assign({ range: 3, duration: 2, npcDuration: [2, 4], npcWeight: 1, reserve: false, player: true, npc: true }, def);
    interactions.set(def.id, d);
    if (def.armPose) armPoses.set(def.act, def.armPose);
    return d;
  },
  /** Tư thế tay theo `act`: (t, agent) → góc tay phải | [phải, trái] | null (mặc định). */
  defineArmPose(act, fn) { armPoses.set(act, fn); },
  /**
   * The whole body moving with an `act` (the server sets it, so everyone sees it): (t, agent) →
   * { y?: lift in m, rx?, rz?: tilt in radians } on top of the posture (jolted by a zap, wobbling…).
   */
  defineActBody(act, fn) { actBodies.set(act, fn); },
  /**
   * Tư thế toàn thân, hòa trộn mượt với dáng đi. Ngồi cũng là một tư thế.
   * { blend: tốc độ chuyển, lift: nâng người khi vào hẳn tư thế, yOffset(a, k, t): nâng động (nhảy),
   *   arms: [phải, trái], walk: true = chân vẫn bước theo dáng đi (cõng), apply(a, k, t) với k ∈ [0,1] }
   */
  definePosture(id, def) { postures.set(id, Object.assign({ id, blend: 6, lift: 0 }, def)); },
  /**
   * Hành động của người chơi (và NPC nếu khai báo `npc`). Bắt buộc: id, label.
   *  key 'KeyZ' · button 'Nằm' (nhãn trên dock/bảng; bỏ trống = không có nút) · icon '🛌' ·
   *  group 'Nghỉ ngơi' (nhóm trong bảng hành động) · order (thứ tự) · quick (mặc định có trên dock) · prompt true|(a)=>bool (hiện ở phím Space) · promptLabel · priority
   *  available(a) · whileSitting · overlay (vẫn đi được khi làm) · hold (giữ tới khi di chuyển / bấm lại)
   *  duration số|[min,max]|(a)=>… · act · posture · item (món cầm tạm) · face(a) → hướng nhìn
   *  onStart(a) · onDone(a) · doneToast · armPose(t, a) · run(a, api) để tự điều khiển
   *  The action button (Space) picks ONE thing by game/action-pick.js: `prompt` makes it a candidate; `near(a)` → metres (Infinity = out of reach) puts it
   *  among the things she stands by (the nearest wins); `self` (true | (a)=>bool, or no `near`) makes it a state action (Xuống…) that only gets
   *  the button when nothing else is in reach; `bias` m = counts as further; `mounted: true` = done from a Linh Thú's saddle (others get the rider off first); `urgent` beats all.
   *  on(a) → bool (a toggle shown 'on': Cưỡi while riding) · buttonOf(a) → the button's word by state
 *  npc: { weight, roles: ['plaza','path'], duration, when(a), spot(a) → {x,z} }
   */
  defineAction(def) {
    need(def, ['id', 'label'], 'Action');
    const d = Object.assign({ duration: 2, available: () => true, prompt: false, priority: 0, group: t('play-b-fx.groupOther'), order: 100, quick: false }, def);
    actions.set(def.id, d);
    if (def.armPose) armPoses.set(def.act, def.armPose);
    return d;
  },
  /** Móc vào lúc dựng một loại vật ('bench', 'kiosk'…) để gắn thêm điểm tương tác. */
  onBuild(kind, fn) { if (!hooks.has(kind)) hooks.set(kind, []); hooks.get(kind).push(fn); },
  emit(kind, ...args) { (hooks.get(kind) || []).forEach(fn => fn(...args)); },
  /** Nhân vật chọn được ở menu. look: { shirt, pants, hair, skin?, longHair?, backpack?, cap?, scale? } */
  /** Bộ sticker cho khung chat: { id, name, icon, items: ['😀', …] } — tab theo thứ tự khai báo. */
  defineStickerSet(def) { need(def, ['id', 'name', 'items'], 'StickerSet'); stickerSets.push(Object.assign({ icon: def.items[0] }, def)); return def; },
  defineCharacter(def) { need(def, ['id', 'name', 'look'], 'Character'); characters.set(def.id, def); return def; },
  /** Khu trưng bày cho bộ sinh ngẫu nhiên: { id, w, h, animals: [toolId], water: 'pond'|'trough', nature: [propId] } */
  /**
   * Kiểu hàng rào chuồng. Bắt buộc: id, name, post(parent, x, y, z), rail(parent, side).
   * side = { x1, z1, x2, z2, cx, cz, len, ang, n, y, segments(fn) } — một cạnh chuồng;
   *   segments((sx, sz, segLen) => …) duyệt từng đoạn giữa 2 cột liên tiếp.
   * Tùy chọn: color (màu viền trên map 2D), spacing (khoảng cách cột, mặc định 1.6), random (trọng số map ngẫu nhiên).
   */
  defineFence(def) {
    need(def, ['id', 'name', 'post', 'rail'], 'Fence');
    fences.set(def.id, Object.assign({ spacing: 1.6, color: '#6b3f22', random: 1 }, def));
    return def;
  },
  defineExhibit(def) { need(def, ['id', 'w', 'h', 'animals'], 'Exhibit'); exhibits.push(Object.assign({ water: 'trough', nature: [] }, def)); return def; }
};

const isPaintTool = id => { const t = Registry.tool(id); return !!t && 'paint' in t; };
const isPen = id => { const t = Registry.tool(id); return !!t && t.cat === 'pen'; };

export { Registry, isPaintTool, isPen };
