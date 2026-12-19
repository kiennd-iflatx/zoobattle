// Claude mind: one Messages API call per wake, structured JSON output, prompt caching on
// the fixed system part and the memory block. The key comes only from CLAUDE_API_KEY.
import Anthropic from '@anthropic-ai/sdk';
import { fixedSystem, turnMessage, reflectMessage, TURN_SCHEMA, REFLECT_SCHEMA } from './prompt.js';

export class ClaudeMind {
  constructor(cfg, tracks) {
    this.kind = 'claude';
    this.cfg = cfg;
    this.client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY, maxRetries: 2, timeout: 45_000 });
    this.fixed = fixedSystem(cfg, tracks);
  }

  async call({ model, effort, maxTokens, system, user, schema }) {
    const t0 = Date.now();
    try {
      const res = await this.client.messages.create({
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: 'user', content: user }],
        output_config: { effort, format: { type: 'json_schema', schema } },
      });
      const ms = Date.now() - t0;
      if (res.stop_reason === 'refusal') return { error: 'refusal', usage: res.usage, model, ms };
      if (res.stop_reason === 'max_tokens') return { error: 'max_tokens', usage: res.usage, model, ms };
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      let data = null;
      try { data = JSON.parse(text); } catch { return { error: 'bad json', usage: res.usage, model, ms }; }
      return { data, usage: res.usage, model, ms };
    } catch (err) {
      const ms = Date.now() - t0;
      let error = 'api error';
      if (err instanceof Anthropic.AuthenticationError) error = 'auth error';
      else if (err instanceof Anthropic.RateLimitError) error = 'rate limited';
      else if (err instanceof Anthropic.BadRequestError) error = `bad request: ${String(err.message).slice(0, 160)}`;
      else if (err instanceof Anthropic.APIConnectionError) error = 'connection error';
      else if (err instanceof Anthropic.APIError) error = `api error ${err.status}`;
      return { error, usage: null, model, ms };
    }
  }

  async think(input) {
    const m = this.cfg.models;
    const r = await this.call({
      model: m.reply, effort: m.replyEffort, maxTokens: m.replyMaxTokens, schema: TURN_SCHEMA,
      system: [
        { type: 'text', text: this.fixed, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `# Nana's memory\n${input.memoryBlock}`, cache_control: { type: 'ephemeral' } },
      ],
      user: turnMessage(input),
    });
    return { ...r, commands: r.data?.commands ?? null };
  }

  async reflect({ day, journal, memoryBlock }) {
    const m = this.cfg.models;
    return this.call({
      model: m.reflect, effort: m.reflectEffort, maxTokens: m.reflectMaxTokens, schema: REFLECT_SCHEMA,
      system: [{ type: 'text', text: this.fixed, cache_control: { type: 'ephemeral' } }],
      user: reflectMessage({ day, journal, memoryBlock }),
    });
  }
}
