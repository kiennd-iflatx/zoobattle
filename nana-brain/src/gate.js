// The gate decides WHEN to wake the mind. Between wakes the mind sleeps (no tokens) and the
// placeholder body walks on its own. Pure logic: time is always passed in.

export class Gate {
  constructor(g) {
    this.g = g;
    this.chat = [];          // pending chat records { seq, at, ev }
    this.events = [];        // pending other records
    this.reasons = new Set();
    this.firstChatAt = null;
    this.lastChatAt = null;
    this.lastWakeAt = null;
    this.lastWakeReasons = [];
    this.greeted = new Map(); // person id -> ms
    this.startedAt = null;
  }

  // rec = { seq, at, ev } from the inbox (ev may also be a hello message).
  push(rec, now) {
    const ev = rec.ev;
    if (ev.t === 'hello') { this.reasons.add('start'); this.startedAt = now; return; }
    switch (ev.kind) {
      case 'chat':
        this.chat.push(rec);
        if (this.firstChatAt == null) this.firstChatAt = now;
        this.lastChatAt = now;
        return;
      case 'visitor':
      case 'near': {
        const last = this.greeted.get(ev.who.id);
        this.events.push(rec);
        if (last == null || now - last > this.g.visitorCooldownMin * 60e3) {
          this.greeted.set(ev.who.id, now);
          this.reasons.add('visitor');
        }
        return;
      }
      case 'weather':
        this.events.push(rec);
        if (ev.from !== ev.to) this.reasons.add('weather');
        return;
      case 'khia':
        this.events.push(rec);
        this.reasons.add('khia');
        return;
      case 'done':
        if (!ev.ok) this.events.push(rec); // failures are worth telling the mind
        return;
      default:
        this.events.push(rec); // 'left' and others ride along with the next wake
    }
  }

  chatReady(now) {
    if (!this.chat.length) return false;
    const g = this.g;
    if (this.chat.length >= g.chatBatchMaxLines) return true;
    if (now - this.firstChatAt >= g.chatBatchMaxSec * 1000) return true;
    return now - this.firstChatAt >= g.chatBatchSec * 1000 && now - this.lastChatAt >= 2000;
  }

  // body = { busy, outboxEmpty, idleSince }. Returns null or a wake { reasons, chat, events }.
  poll(now, body = {}) {
    if (body.busy || this.startedAt == null) return null; // nothing before the tab's hello
    // Wait for the first state (time, weather) before the first wake, at most 5 s.
    if (body.hasState === false && this.startedAt != null && now - this.startedAt < 5000) return null;
    if (this.lastWakeAt != null && now - this.lastWakeAt < this.g.minWakeGapSec * 1000) return null;
    const reasons = new Set(this.reasons);
    if (this.chatReady(now)) reasons.add('chat');
    if (!reasons.size && body.outboxEmpty) {
      const reactive = this.lastWakeReasons.some((r) => r !== 'idle' && r !== 'tick');
      if (reactive && body.idleSince != null && now - body.idleSince >= this.g.idleWakeSec * 1000
        && body.idleSince >= (this.lastWakeAt ?? 0)) reasons.add('idle');
      else if (this.lastWakeAt == null || now - this.lastWakeAt >= this.g.tickMin * 60e3) reasons.add('tick');
    }
    if (!reasons.size) return null;
    const wake = { reasons: [...reasons], chat: reasons.has('chat') ? this.chat : [], events: this.events.slice(-20) };
    if (reasons.has('chat')) { this.chat = []; this.firstChatAt = null; this.lastChatAt = null; }
    this.events = [];
    this.reasons.clear();
    this.lastWakeAt = now;
    this.lastWakeReasons = wake.reasons;
    return wake;
  }

  // Nightly reflection: once the game hour reaches the reflect hour, at most once per gap.
  reflectDue(hour, now, lastReflectAt) {
    if (typeof hour !== 'number') return false;
    const h = this.g.reflectGameHour;
    const inWindow = hour >= h || hour < 4;
    return inWindow && (lastReflectAt == null || now - lastReflectAt >= this.g.reflectMinGapHours * 3600e3);
  }
}
