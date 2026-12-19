// Claude mind: one Messages API call per wake, structured JSON output, prompt caching on
// the fixed system part and the memory block. The key comes only from CLAUDE_API_KEY.
import Anthropic from '@anthropic-ai/sdk';
import { fixedSystem, turnMessage, reflectMessage, planMessage, researchMessage, TURN_SCHEMA, REFLECT_SCHEMA, PLAN_SCHEMA } from './prompt.js';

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
      model: m.reply, effort: input.effort || m.replyEffort, maxTokens: m.replyMaxTokens, schema: TURN_SCHEMA,
      system: [
        { type: 'text', text: this.fixed, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `# Nana's memory\n${input.memoryBlock}`, cache_control: { type: 'ephemeral' } },
      ],
      user: turnMessage(input),
    });
    return { ...r, commands: r.data?.commands ?? null };
  }

  // Scene planner: one job -> beats (structured JSON). Same cached system part + memory block as a turn.
  async plan(input) {
    const m = this.cfg.models;
    return this.call({
      model: m.plan || m.reply, effort: m.planEffort || 'medium', maxTokens: m.planMaxTokens || 8000, schema: PLAN_SCHEMA,
      system: [
        { type: 'text', text: this.fixed, cache_control: { type: 'ephemeral' } },
        { type: 'text', text: `# Nana's memory\n${input.memoryBlock}`, cache_control: { type: 'ephemeral' } },
      ],
      user: planMessage(input),
    });
  }

  // Looks something up with the server web search tool (no structured output here: the tool's citations and a JSON
  // schema do not mix), then reads the one JSON object from the text. pause_turn = the server paused a long search
  // turn: send the content back to let it continue (at most twice).
  async research({ kind, topic, title }) {
    const m = this.cfg.models;
    const model = m.research || m.plan || m.reply;
    const t0 = Date.now();
    const messages = [{ role: 'user', content: researchMessage({ kind, topic, title }) }];
    const usage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 0 } };
    try {
      let res;
      for (let i = 0; i < 3; i += 1) {
        res = await this.client.messages.create({
          model, max_tokens: m.researchMaxTokens || 6000, messages,
          output_config: { effort: m.researchEffort || 'low' },
          tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 3 }],
        });
        for (const k of ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens']) usage[k] += res.usage?.[k] || 0;
        usage.server_tool_use.web_search_requests += res.usage?.server_tool_use?.web_search_requests || 0;
        if (res.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: res.content });
      }
      const ms = Date.now() - t0;
      if (res.stop_reason === 'refusal') return { error: 'refusal', usage, model, ms };
      const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
      const a = text.indexOf('{');
      const z = text.lastIndexOf('}');
      let data = null;
      try { data = a >= 0 ? JSON.parse(text.slice(a, z + 1)) : null; } catch { data = null; }
      return data ? { data, usage, model, ms } : { error: 'bad json', usage, model, ms };
    } catch (err) {
      return { error: err instanceof Anthropic.APIError ? `api error ${err.status}` : 'api error', usage, model, ms: Date.now() - t0 };
    }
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
