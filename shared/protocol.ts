/**
 * Shared Protocol — Message types for client-server communication.
 */

export const MSG = Object.freeze({
  // Client → Server
  ROOM_JOIN:     'room:join',      // { name, characterId, roomId?, newbie?, lang? } (newbie: first time on this device, a guest's newcomer minutes)
  ROOM_LEAVE:    'room:leave',     // {}
  NET_PING:      'net:ping',       // C→S with an ack: { now } = the server's clock (a returning tab checks its socket is alive and corrects its clock)
  INPUT:         'input',          // { x, z, h, vel, state, act?, posture?, carry? } ~20Hz while it changes, 1/s when not
  GAME:          'game',           // { game, type, payload? } both ways: C→S routed to the booth game's onAction; S→C a game's event (emitGame, any type but 'state') to its client onMessage (client/src/game/games.js); a new game needs no MSG.* of its own
  DUEL:          'duel',           // both ways, Đấu Linh Thú (server/src/duel). C→S { op: 'homes' | 'hunt' (home) | 'act' (id, action) | 'leave' (id) | 'skip' (id) | 'take' (id, beast) | 'home' | 'decks' | 'deck' (at, deck?) | 'start' (auto?) }; S→C { op: 'homes' | 'match' | 'events' | 'over' | 'prize' | 'yard' | 'decks' | 'skipped' | 'refused', … }: the matches in server/src/duel/index.js, the hunt in ./hunt.js, the decks in ./deck.js, the events in shared/duel/engine.ts
  PLAZA:         'plaza',          // both ways, Sở Thú, the public zoo out of the home's gate (server/src/plaza/index.js): C→S { op: 'go' | 'home' | 'who', … }; S→C { op: 'state' | 'pets' | 'home' | 'no', … }
  HOME_FRIENDS:  'home:friends',   // both ways, friends in the home game (server/src/home-friends/index.js): C→S { op: 'open' | 'ask' | 'seen' | 'chat' | 'say' | 'block' | 'flag' | 'flags' | 'pull' | 'dev' (developers: statue?, prank?), … }; S→C { op: 'news' | 'state' | 'chat' | 'said' | 'no' | 'versus' | 'planted' | 'flags', … }
  HOME_QUEST:    'home:quest',     // both ways, the home game's quests (server/src/homequest). C→S { op: 'claim', what: 'gift' | 'task' | 'week', id? } | { op: 'pet', species } (one's own Linh Thú in the yard) | { op: 'rank' } | { op: 'intro', done: scene | skip: true }; S→C { op: 'state' | 'paid' | 'rank', … }
  HOME_PEN:      'home:pen',       // both ways, Chuồng Linh Thú (server/src/linh-pen/index.js): C→S { op: 'open' | 'put' (id) | 'take' (id) | 'collect' | 'hatch' (egg) | 'dev' (skip?, egg?, beast?, fed?) }; S→C { op: 'pen' | 'look' | 'hatched' | 'egg' | 'no', … }
  HOME_TROPHY:   'home:trophy',    // both ways, the yard's trophies and slippers (server/src/trophy/index.js): C→S { op: 'open' | 'place' (id) | 'pick' (id) } · S→C { op: 'look', owner, mine, owned: { id: n }, placed: [{ id, x, z, yaw }], slippers } | { op: 'no', code }
  MOMENT:        'moment',         // S→C, a Sở Thú moment (server/src/moment): { op: 'start' | 'upd' (4 Hz) | 'end' | 'joined' }
  WILD:          'wild',           // both ways, Thú Hoang at the zoo's stage (server/src/wild-beast/index.js has every op): C→S { op: 'skill' (team slot i) | 'dev' }; S→C { op: 'soon' | 'start' | 'upd' (4 Hz) | 'no' | 'end' | 'result' }
  KHIA:          'khia',           // both ways, Cà khịa at Sở Thú (server/src/ca-khia/index.js has every op and field): C→S { op: 'look' (who) | 'start' (who) | 'help' (id, side) | 'me' | 'history' | 'title' (id | null) }; S→C { op: 'look' | 'start' | 'join' | 'lock' | 'end' | 'result' | 'fights' | 'marks' | 'me' | 'history' | 'no', … }
  ACTION:        'action',         // { actionId, targetIdx? }
  SIT:           'sit',            // { seatIdx }
  INTERACT:      'interact',       // { pointIdx }
  ANIMAL_FEED:   'animal:feed',    // { species, slot | free: true, item?, toss?: { x, z } } (free = at home: item is the home-grown food held; toss = thrown from a distance, the landing point: game-data feedPlay.toss)
  CROP_PICK:     'crop:pick',      // { plot, idx? } (idx: the plant indexes the pick took, so the server keeps their regrowth) a crop picked at home (a bed, field or tree id of game-data homestead.pieces): the server checks she is at it and pays rewards.cropPick; result GAME_RESULT op 'crop_pick' { ok, item, coins, xp, capped }
  CROP_STATE:    'crop:state',     // S→C { left: { plot id: { plant index: ms still to grow } } } at the join of one's own home: the picked plants that are still growing back (server/src/home-crops.js)
  CROP_GRIND:    'crop:grind',     // {} at the windmill: the server turns the wheat in the home bag into grain (crops.mill); result GAME_RESULT op 'crop_grind' { ok, turned }
  ANIMAL_PET:    'animal:pet',     // { species }
  PET_START:     'pet:start',      // { species } by its pen: a stroke session opens on the server clock; result GAME_RESULT op 'pet_start' { ok, id, perStroke, seed, uneasyAt, grumbleAt, maxSec } | { ok: false, reason, wait? }
  PET_TAPS:      'pet:taps',       // { id, taps: [ms since start] } ALL the strokes so far (the longest list wins, so a dropped or late batch costs nothing): the server judges live, the slap comes the moment the patience is passed (GAME_RESULT 'pet_strokes' slap)
  PET_END:       'pet:end',        // { id, taps: [ms since start] } all the strokes (rewards.petStroke): result GAME_RESULT op 'pet_strokes' { ok, id, species, strokes, combo, slap, coins, robot }
  ANIMAL_PHOTO:  'animal:photo',   // { species }
  SHOP_BUY:      'shop:buy',       // { itemId } | { upgrade: 'backpack' | 'streak_token' } | { itemId, quick: true, species, companion?, confirm? }: one animal food (items.<id>.food) bought on the spot for that animal at round(price × shop.quickMult), to feed at once; refused with no charge away from its pen (ranges.interact; companion: my own, no range), in its feed cooldown, or with its rewarded feeds used up today unless confirm (then { ok: false, capped: true, itemId, species }); result via GAME_RESULT op 'buy' { itemId, price, quick?, species?, companion? }
  INV_SORT:      'inv:sort',       // {} "Xếp gọn": join split stacks, lay the bag out by kind; result via GAME_RESULT op 'sort' { same? }
  INV_DROP:      'inv:drop',       // { slot }
  INV_EQUIP:     'inv:equip',      // { item }: put on that piece from the wardrobe (Trang phục) | { wear }: take it off back into the wardrobe (never refused for space)
  ITEM_USE:      'item:use',       // { slot, name? , characterId? } use a bag item with game-data `use` (rename / character card, accounts only); result via GAME_RESULT op 'item_use' | an item with `consume` (snack ticket, buff), anyone: GAME_RESULT op 'item_consume' { itemId, snack?, fullness?, meal?, wasHungry?, buff?: { kind, name, icon, affect, mult, sec, added? } }
  COLLECT:       'collect',        // { id }
  SNACK_BUY:     'snack:buy',      // { item, quick? } at a food stall (game-data snacks), or quick: anywhere at snacks.quickMult × the price; pays, the snack goes in the hand; result via GAME_RESULT op 'snack' { item, price, quick? }
  SNACK_EAT:     'snack:eat',      // {} done eating the snack in hand: it fills the stomach now; result via GAME_RESULT op 'snack_eat'

  // Chaos Events


  // Quests
  TELEMETRY:     'tel',            // { k: 'tip', id } a newcomer tip shown · { k: 'replay', id: done|revenge|defense } the Xem lại film's steps: what the server cannot see itself (server/src/telemetry.js)
  QUEST_CLAIM:   'quest:claim',

  // Server → Client
  PROFILE_UPDATE:   'profile:update',   // Partial profile state (see PlayerProfile.toClient)
  REWARD:           'reward',           // { coins, xp, reason, item?, qty?, at?: { x, z } } at = where the coins spring out (a toy, a chest, a pair)
  GAME_RESULT:      'game:result',      // { op, ok, reason?, ...details }
  GAME_STATE:       'game:state',       // { game, state } a booth game's room state (envelope, the S→C side of GAME): sent on every change and on join; a new game needs no MSG.* of its own
  POS_CORRECT:      'pos:correct',      // { x, z, reason?, heading? } heading: turn that way too (race start grid)
  HUNGER:           'player:hunger',    // { fullness, hungry } when the whole number of fullness changes while walking
  COLLECT_SPAWN:    'collect:spawn',    // { spawns: [{ id, item, zone, x, z }], reset? } collectibles showing up for this player (reset = the whole list); a pickup goes away via GAME_RESULT op 'collect'
  ROOM_JOINED:      'room:joined',      // { roomId, mapJSON, meta, profile, agentId, snapshot, playerCount, langs, capacity, serverNow }
  SCHEDULE:         'schedule',         // S→C { utcOffsetMin, schedule: [venue entries] } once on connect: the clock of this server's timed events (ZOO_SCHEDULE, shared/schedule-profile); the client lays it over its bundled game-data venue, so changing times needs a server deploy only
  RESUME:           'resume',           // S→C { kind, level, ...the game's payload, ride? } right after ROOM_JOINED when a reload (F5) or reconnect takes back a held seat (server/src/seats.js): the game restores its screen from it; idempotent; never re-pays or re-emits anything. Client: Network onResume → Games.resume(kind, payload)
  ROOM_FULL:        'room:full',      // { reason }
  ROOM_ERROR:       'room:error',       // { reason }
  ROOM_MOVE:        'room:move',        // S→C { w, join, ticket } several processes (server/src/cluster): the room is in worker w — reconnect there (`w` in the query) and send room:join { ...join, ticket }
  SNAPSHOT:         'snapshot',         // { tick, time, ms (server clock), d: [packed agent] } (packAgent/unpackAgent below); only agents that changed, far ones at a lower rate
  FULL_SNAPSHOT:    'full_snapshot',    // Same as SNAPSHOT but includes all agents
  PLAYER_JOIN:      'player:join',      // { id, name, characterId, look, x, z, h }
  PLAYER_LEAVE:     'player:leave',     // { agentId }
  PLAYER_RECONNECT: 'player:reconnect', // same payload as PLAYER_JOIN: the player's model was dropped on PLAYER_LEAVE
  ACTION_ACK:       'action:ack',       // { agentId, actionId, ok, reason? }
  KICK:             'kick',             // { reason }
  AGENT_PROPS:      'agent:props',      // { agentId, ...changed static props (outfit, pet, title, name, characterId) } | { agentId, rideSkill } (a one-shot: a rider used its Linh Thú's skill) | { agentId, said: say() object } (a one-shot: a Sở Thú walker answers, shown as a bubble over its head)

  // Chaos Events


  // Quests
  QUEST_LIST_RES:   'quest:list',       // { quests: [...], rerollsLeft } (pushed on join, at the daily reset and after a reroll)
  QUEST_PROGRESS:   'quest:progress',   // { questId, progress, target, status }

  // Story Quests

  // Weekly Challenge
  WEEKLY_MINE:      'weekly:mine',      // S→C { week, endsAt, goals: [{ goalId, name, icon, progress, target, status, coins, xp }] } personal weekly goals (join, every change, new week)

  // Photo Album
  PHOTO_SAVE:       'photo:save',       // C→S { species, imageData }
  PHOTO_ALBUM:      'photo:album',      // C→S { offset? } | S→C { photos: [...], total, offset }
  PHOTO_DELETE:     'photo:delete',     // C→S { photoId }

  // Chat (Phase 3a): MSG.CHAT carries { stickers, channel?: 'all'|'nearby'|'whisper', to?: friend userId (whisper), text?: typed text (whisper only, ≤ CHAT_MAX) }; a whisper needs stickers or text
  SOCIAL_SETTINGS:  'social:settings',  // C→S { invites: 'all'|'friends'|'none' }

  // Weekly league
  LEAGUE_STATE:     'league:state',     // C→S { tab: 'league'|'friends'|'fame' } | S→C { tab, ...table }
  LEAGUE_POINTS:    'league:points',    // S→C { gained, source, total, guest? }
  LEAGUE_RESULT:    'league:result',    // S→C last week's result, once, on join { week, tier, newTier, rank, points, outcome, coins, items, golden, spiritShards, trophy? }

  // Companion
  COMPANION_SET:    'companion:set',    // C→S { species: id | null (no pet) | 'auto' }
  COMPANION_NAME:   'companion:name',   // C→S { name } (one of companion.names, or '' to clear)
  COMPANION_FEED:   'companion:feed',   // C→S { slot } feed your own companion a food from the bag (answer: GAME_RESULT op 'companion_feed')
  COMPANION_PET:    'companion:pet',    // C→S {} pet your own companion (answer: GAME_RESULT op 'companion_pet')
  TITLE_SET:        'title:set',        // C→S { species: id | null }

  // Two-player interactions
  INTERACT_INVITE:  'interact:invite',  // C→S { to, kind } | S→C (invitee) { inviteId, from, fromName, kind, expiresIn } | { inviteId, cancelled: true }
  INTERACT_RESPOND: 'interact:respond', // C→S { inviteId, accept }
  INTERACT_CANCEL:  'interact:cancel',  // C→S { inviteId }: the inviter takes the invitation back; the invitee gets INTERACT_INVITE { inviteId, cancelled: true }
  INTERACT_START:   'interact:start',   // S→C (room) { kind, a, b, x, z, heading, seed, sec? }
  INTERACT_END:     'interact:end',     // S→C (room) { a, b, kind, reason, members, spots: { agentId: {x, z, h} } } | C→S {} (let go)

  // Friends (accounts only)
  FRIEND_LIST:      'friend:list',      // C→S {} | S→C { friends: [{userId, name, online, roomId, roomName, activity}], incoming: [...], outgoing: [...] }
  FRIEND_REQUEST:   'friend:request',   // C→S { agentId } | S→C (target) { userId, name }
  FRIEND_RESPOND:   'friend:respond',   // C→S { userId, accept }
  FRIEND_REMOVE:    'friend:remove',    // C→S { userId }
  // Rủ bạn (accounts only; rules game-data referral, amounts rewards.referral)
  REFERRAL_INFO:    'referral:info',    // C→S {} | S→C { code, canInvite, minLevel, level, welcome, claimOpen, claimLeftMs, invitedBy: {userId, name, online, roomId, roomName, steps}|null, friends: [{userId, name, online, roomId, roomName, steps: [{id, name, state: 'todo'|'waiting'|'paid'|'over'|'expired', gift, level?: {need, now}, days?: {need, now, leftDays}}]}], qualified, marks: [{n, boxes, looks}], weekUsed: {step: n}, weekCap, lifetimeUsed, lifetimeCap } (also pushed on every change)
  REFERRAL_CLAIM:   'referral:claim',   // C→S { code } → GAME_RESULT { op: 'referral', ok, reason?, final? (never takeable: forget the code), inviter?: {userId, name, online, roomId, roomName}, friends? }
  REFERRAL_NEWS:    'referral:news',    // S→C { kind: 'claimed', userId, name, roomId, roomName } (the inviter: a friend took the invite) | { kind: 'paid', paid: [{step, side, name, coins, xp, box, flair}], marks: [{mark, boxes, looks}] }

  // Hide and seek (Phase 3b, FEATURES.hideSeek)
  // Hide and seek / race actions C→S go through MSG.GAME { game: 'hide'|'race', type, payload }:
  //   hide: invite {wantHide?}, join {wantHide?}, start, leave, disguise {kind}, taunt, guess {agentId}|{x,z}
  //   race: open {mount?}, join {mount?}, mount {mount}, leave, skill
  RACE_STATE:       'race:state',       // S→C (room) { raceId, phase: 'invite'|'countdown'|'locked'|'racing'|'result'|'idle', courseId, stops, left, startIn, elapsed, organizer, racers: [{id, name, mount, cost, slot, stop, rank, done, timeMs, status}] }
  RACE_START:       'race:start',       // S→C (room) { raceId, courseId, startIn, racers: [{ id, mount, slot }] }: the start grid and the stop rings appear (also sent to late joiners)
  RACE_TICK:        'race:tick',        // S→C (room, 2 Hz while racing) { elapsed, racers: [{ id, rank, stop, leftM, done, status, x?, z? }] } (x, z: a racer still running, 0.5 m steps, for the minimap): stop = rings done, leftM = metres of real path to the next one
  RACE_STOP:        'race:stop',        // S→C (room) { id, stop }: a racer reached the next stop of the course (stop = how many done)
  RACE_FINISH:      'race:finish',      // S→C (room) { id, name, rank, timeMs }: a racer reached the finish ring after every stop
  RACE_RESULT:      'race:result',      // S→C (room) { raceId, courseId, ranking: [{ id, name, mount, rank, timeMs, status: 'done'|'dnf'|'left' }] } (rewards via MSG.REWARD)
  RACE_SKILL:       'race:skill',       // C→S {}: use my mount's skill (Space); S→C (room) { id, kind: 'boost'|'dash'|'roar'|'eat', sfx, boost, sec, hit: [{ id, slow, sec }] } (the user gets GAME_RESULT op 'race_skill' { readyIn, left })

  // Player Zoo (Làng Sở Thú) — gated behind FEATURES.playerZoo
  ZOO_RESULT:        'zoo:result',        // S→C { op, ok, reason?, ...details }
  ZOO_ANIMAL_REMOVED:'zoo:animal_removed',// S→C (room) { slotIndex, userId, animalId }
  ZOO_USE:           'zoo:use',           // C→S { stampId } → use an interactive placed item (water machine…) near me; result via ZOO_RESULT op 'use' { fullness?, uses?, buff? }
  ZOO_STAMP_USED:    'zoo:stamp_used',    // S→C (room) { parcelId, stampId, uses } → an interactive item's use counter changed
  ZOO_ENTER_WORLD:   'zoo:enter_world',   // C→S { ownerId } | { mine: true } | { agentId } (the world of a player in my room: "Ai đang ở đây") → enter a world instance; a guest has no own world and a full world is refused, both with ROOM_ERROR and the player stays where they are
  RAID:              'raid',              // C→S { type, … } any room — Đột Nhập Bất Ổn (server/src/raid): open | collect | name {id,name} | safe {id,on} | merge {species,stars} | cart | buy {i} | upgrade | random {again?} (🎲 one house card) | go {} (the card's house) / go {here, dry?} (Trộm 💎) | copy {logId?, confirm?} (🧱 Chép thế trận) | revenge {logId} | ticket | taunt {logId,i} | home | seen | guide {id}
  LADDER:            'ladder',            // C→S { type: 'mine' } any room — Hồ sơ loài: ask for the animals I own (server/src/ladder)
  LADDER_INFO:       'ladder:info',       // S→C { type: 'mine', owned: { species: { world, pen: [stars] } } }
  RAID_INFO:         'raid:info',         // S→C { type, … } — pen (my Chuồng Quý view) | random {house, tickets, full, level, minLevel} | result {op, ok, reason?} | alarm {thief, revenge} | robbed {logId, thief, species, name} | defended | won {logId, species, taunts}; the live raid in a world goes through the GAME envelope (game 'raid')
  SPIRIT:            'spirit',            // C→S { op: 'summon' | 'hatch' {eggId} | 'team' {team:[id…]} | 'exchange' | 'ride' {id: species|null, why?: 'hop'|'topple'} | 'skill' } any room — Linh Thú (accounts only; ride: get on an owned one / off, the room sees AGENT_PROPS { agentId, riding, rideHome?, rideOff? }; skill: the ridden one's skill by its way (dash / soar / splash), answer { ok, skill, cooldown } or { ok: false, reason, code, left? }, the room sees AGENT_PROPS { agentId, rideSkill }); answer GAME_RESULT op 'spirit_<op>' { ok, reason?, … } (summon: egg {id, rarity, hatchAt}; hatch: species, rarity, dup, shards, joined) + the profile
  SPIRIT_EVENT:      'spirit:event',      // S→C { kind: 'summon', agentId, rarity } (room: an egg falls by that player) | { kind: 'hatch', agentId, eggId, species, rarity, dup, shards } (room: a Linh Thú hatches in its Ổ ấp) | { kind: 'rolls', n, rolls } (me, on joining: rolls given for levels passed) | { kind: 'newbieEgg', agentId, rarity, again? } (room: a newcomer's egg falls by that player; again = back after a room change) | { kind: 'newbieHatch', agentId, species, rarity, fakeSec } (room: it hatches where it lies, after fakeSec of a false start)
  WELCOME:           'welcome',           // C→S { op: 'claim', choice?: { rarity, element } } any room — Thẻ Tân Thủ 7 ngày (accounts only): take today's slot; the pick slot (day 7) names the egg's rarity and element; answer GAME_RESULT op 'welcome_claim' { ok, reason?, n, slot, egg?, view } + WELCOME_INFO
  AWAY:              'away',              // S→C { home, hours, loc?, eggs?, raid?, world? } — "Khi bạn vắng nhà" on the first join after a long absence (or an unseen theft): the Hũ Xèng, Linh Thú eggs, thefts, the world's visitors / hearts / pages / jar
  SPIRIT_NEST:       'spirit:nest',       // S→C { ownerId, eggs: [{ id, rarity, hatchAt }], owned: [species…] } — the Ổ ấp of the world I am in (on join and when its eggs change; never which creature an egg holds) and the owner's Linh Thú, which roam that world
  NEWBIE:            'newbie',            // S→C { step: 'on' } (me, on joining while my first minutes run); C→S { op: 'seen' } (my hatch card closed) — người mới (server/src/newbie.js); the egg and the hatch go to the room as SPIRIT_EVENT newbieEgg / newbieHatch
  GUIDE:             'guide',             // S→C { mode: 'off'|'old'|'chain'|'done'|'skipped', step?, total?, unlocked?: [lock ids], parts?, passed?: [step ids just done], acts?: [acts just finished], graduated?, resume?, skippedNow? } (me, on joining and on every change); C→S { op: 'skip' } (Tôi chơi rồi) | { op: 'seen', step } (a client step done: wave, dex) | { op: 'way' } (Chỉ đường pressed) — chuỗi việc người mới (server/src/guide.js)
  FLAIR_BUY:         'flair:buy',         // C→S { id } → buy a Phong cách look (game-data flair.items) → GAME_RESULT op 'flair_buy' { ok, id, coins? , reason? }
  FLAIR_WEAR:        'flair:wear',        // C→S { slot, id|null } → wear a look you have in its slot (null takes it off) → GAME_RESULT op 'flair_wear'; the room gets AGENT_PROPS { agentId, flair: { slot: id } }
  HAIR_BUY:          'hair:buy',          // C→S { kind:'style'|'colour'|'face', id } → buy a hairstyle / hair colour / face (game-data hair) → GAME_RESULT op 'hair_buy' { ok, kind, id, coins?, reason? }
  HAIR_SET:          'hair:set',          // C→S { style?, colour?, face? } (an id you have; null = the character's own; a key left out stays) → GAME_RESULT op 'hair_set'; the room gets AGENT_PROPS { agentId, hair: { style, colour, face } }
  CHARACTER_SET:     'character:set',     // C→S { characterId } → wear one of the characters (game-data `characters`) from Trang phục, free, guests too (an account keeps it) → GAME_RESULT op 'character_set' { ok, characterId?, reason? }; the room gets AGENT_PROPS { agentId, characterId }
  DAILY_CLAIM:       'daily:claim',       // C→S {} take today's gift (Quà hôm nay: rewards.dailyLogin + today's calendar box), once per UTC day; answers REWARD + BOX_GRANT (when something was due) and DAILY_STATE
  DAILY_STATE:       'daily:state',       // S→C { claimable, day, streak, tokenUse, tokens, tokenMax, reward: { coins, xp }, welcome, calendar: { cells: [tier×7], stamped, today, done, card, tier } | null, just?: { coins, xp, box, tokenUsed } } on join and after DAILY_CLAIM
  FEED_TOSS:         'feed:toss',         // S→C (screens that show the thrower, not the thrower) { a: agentId, s: species, i: item, x, z (landing), f: 1|0 favourite, w: 1|0 the food it asked for } a player threw food into a pen (Ném đồ ăn): the arc and a reaction, nothing paid
} as const);

/**
 * Delta snapshots carry each agent as a short array instead of an object (about a third of
 * the bytes): [id, type, x*100, z*100, heading*100, state, vel*100, extras?]. type is an index
 * into PACK_TYPES (or the string itself when unknown), state 0 means 'stand', extras is
 * { act, carry, posture, link } with only the fields that are set.
 * A player whose position is the one it reported gets a 9th entry, `age`: how many ms before the
 * snapshot (`ms`, the server clock) that report was true (extras is then 0 when it has none).
 * Clients play other players back by it (client remote-interp.js).
 */
const PACK_TYPES = ['player', 'npc', 'animal', 'vendor'];
const PACK_EXTRAS = ['act', 'carry', 'posture', 'link'] as const;

export type PackedAgent = (number | string | Record<string, unknown>)[];

export interface AgentState {
  id: number; type?: string; x: number; z: number; heading?: number; state?: string; vel?: number;
  act?: unknown; carry?: unknown; posture?: unknown; link?: unknown;
  _repX?: number; _repZ?: number; _repAt?: number;
}

export interface UnpackedAgent {
  id: number; type: string; x: number; z: number; h: number; state: string; vel: number;
  act?: unknown; carry?: unknown; posture?: unknown; link?: unknown; age?: number;
}

/** ms before `ms` that a player's reported position was true (server game-loop.js `_rep*`), or 0 (the server's own). */
export function reportAge(a: AgentState, ms?: number): number {
  if (!ms || a.type !== 'player' || typeof a._repAt !== 'number' || a.x !== a._repX || a.z !== a._repZ) return 0;
  return Math.max(0, Math.min(1000, Math.round(ms - a._repAt)));
}

export function packAgent(a: AgentState, ms?: number): PackedAgent {
  const t = PACK_TYPES.indexOf(a.type as string);
  const p: PackedAgent = [a.id, t >= 0 ? t : (a.type as string), Math.round(a.x * 100), Math.round(a.z * 100), Math.round((a.heading || 0) * 100),
    !a.state || a.state === 'stand' ? 0 : a.state, Math.round((a.vel || 0) * 100)];
  let ex: Record<string, unknown> | null = null;
  for (const k of PACK_EXTRAS) if (a[k]) (ex || (ex = {}))[k] = a[k];
  const age = reportAge(a, ms);
  if (age) p.push(ex || 0, age);
  else if (ex) p.push(ex);
  return p;
}

export function unpackAgent(p: PackedAgent): UnpackedAgent {
  const o: UnpackedAgent = { id: p[0] as number, type: typeof p[1] === 'number' ? PACK_TYPES[p[1]] : (p[1] as string),
    x: (p[2] as number) / 100, z: (p[3] as number) / 100, h: (p[4] as number) / 100, state: (p[5] as string) || 'stand', vel: (p[6] as number) / 100 };
  if (p[7]) Object.assign(o, p[7]);
  if (p[8]) o.age = p[8] as number;
  return o;
}
