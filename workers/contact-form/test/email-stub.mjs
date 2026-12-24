// Stands in for the Cloudflare Workers runtime module "cloudflare:email" when the Worker is bundled for Node tests.
export class EmailMessage {
  constructor(from, to, raw) { this.from = from; this.to = to; this.raw = raw; }
}
