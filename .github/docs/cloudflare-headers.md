# Cloudflare response headers (authoritative security headers)

GitHub Pages cannot set custom HTTP headers. Cloudflare (free plan) adds them at the edge.
The same CSP is also embedded as a `<meta>` fallback at build time (`vite.config.ts`), but
`frame-ancestors` is **only** honoured as a real header, so the edge rule below is the source of truth.

## Where to add

Cloudflare dashboard → your zone `tophcomm.systems` → **Rules → Transform Rules → Modify Response Header → Create rule**

- Rule name: `Security headers`
- When incoming requests match: **Hostname equals `tophcomm.systems`** (apply a second identical rule for `www` only if you do not redirect it)
- Then: **Set static** for each header below.

## Header set

| Header | Value |
|---|---|
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains; preload` *(add `preload` and submit to hstspreload.org only after everything works over HTTPS for a few weeks)* |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Cross-Origin-Resource-Policy` | `same-site` |
| `X-Frame-Options` | `DENY` *(legacy browsers; CSP `frame-ancestors` is the modern control)* |
| `Content-Security-Policy` | see below (single line) |

### Content-Security-Policy

```
default-src 'self'; script-src 'self' 'sha256-OAZvx2gOhE6UCLwbMHh9LE8UiPjBCkq7BANXskDFfMo=' 'wasm-unsafe-eval' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: blob: https:; connect-src 'self' https://*.spline.design https://forms.tophcomm.systems https://cloudflareinsights.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; frame-src https://challenges.cloudflare.com https://cal.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
```

Why each exception exists:

- `'wasm-unsafe-eval'` : the Spline 3D runtime compiles WebAssembly. It does **not** allow JavaScript `eval`.
- `style-src 'unsafe-inline'` : Tailwind/Framer/Radix set inline style attributes. Tighten with nonces only if you later leave static hosting.
- `challenges.cloudflare.com` : Turnstile widget (scripts and iframe).
- `static.cloudflareinsights.com` / `cloudflareinsights.com` : cookie-less Web Analytics beacon.
- `*.spline.design` : the 3D scene file. Replace with your exact scene host when you use your own scene.
- `forms.tophcomm.systems` : the forms Worker.
- `cal.com` : booking iframe (only loaded when the dialog opens).
- Fonts are self-hosted (Inter variable, `@fontsource-variable/inter`): no third-party font origin is allowed.

## Roll out safely (Report-Only first)

1. Create the rule with header name **`Content-Security-Policy-Report-Only`** (same value) and browse every page with DevTools open. Fix any violation (typically a new third-party host).
2. When the console is clean for a few days, rename the header to **`Content-Security-Policy`**.
3. If you add any new external service, add its origin here **and** in `vite.config.ts` (`CSP` constant).

## Other Cloudflare settings (same dashboard)

| Area | Setting |
|---|---|
| SSL/TLS → Overview | **Full (strict)** |
| SSL/TLS → Edge Certificates | Always Use HTTPS **on** · Minimum TLS **1.2** · TLS 1.3 **on** · Automatic HTTPS Rewrites **on** · HSTS (as above) |
| Network | HTTP/3 **on** · 0-RTT **off** |
| Speed → Optimization | Brotli **on** · Auto Minify **off** (Vite already minifies) · Rocket Loader **off** (breaks CSP) |
| Security → Bots | Bot Fight Mode **on** |
| Security → WAF | Managed rules **on**; add a rate-limit rule: `Hostname = forms.tophcomm.systems` → 20 requests / 10 min / IP → Block |
| DNS | **DNSSEC on** · CAA `0 issue "letsencrypt.org"` |
| Rules → Redirect | `www.tophcomm.systems/*` → `https://tophcomm.systems/$1` (301) |
| Caching → Cache Rules | `/assets/*` → Edge TTL 1 year, Browser TTL 1 year (files are content-hashed) · HTML → Respect origin / short TTL |

## Verify after go-live

- https://securityheaders.com → expect **A** or **A+**
- https://www.ssllabs.com/ssltest/ → expect **A** or **A+**
- https://developer.mozilla.org/en-US/observatory → expect **A** or better

## Theme script hash

The page has exactly one inline script (it applies the saved design and theme before first paint). It is allowed by hash, never by `'unsafe-inline'`. The hash above (`'sha256-OAZvx2gOhE6UCLwbMHh9LE8UiPjBCkq7BANXskDFfMo='`) must be in the `script-src` of the header-level CSP. If `src/lib/theme-init.js` changes, the hash changes: run `npm run build`, copy the value from `dist/csp-hash.txt` here and into the Cloudflare Transform Rule. `npm test` fails if this file does not contain the current hash.
