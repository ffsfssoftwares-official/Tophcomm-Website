/** Bindings and secrets used by the analytics and AI employee features. All optional: each feature switches itself off cleanly without its binding. */
export interface InsightsEnv {
  /** Cloudflare D1 database "tophcomm-analytics". */
  DB?: D1Database;
  /** Cloudflare Workers AI binding (free tier, no key). */
  AI?: { run(model: string, input: unknown): Promise<unknown> };
  /** Optional upgrade: if set, Toph answers with Claude instead of Workers AI. Set with `wrangler secret put ANTHROPIC_API_KEY`. */
  ANTHROPIC_API_KEY?: string;
  CLAUDE_MODEL?: string;
  AI_MODEL?: string;
  AI_MODEL_FALLBACK?: string;
}
