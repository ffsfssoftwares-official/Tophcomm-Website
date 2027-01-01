# Windows installers (Tauri)

Two editions are built from the same Rust shell (`desktop/src-tauri`):

| Edition | Behaviour | Files produced |
|---|---|---|
| **Web-based** | Opens the live `https://tophcomm.systems` in a hardened WebView2 window. Always current. | `Tophcomm-Systems-Setup-x64.exe`, `Tophcomm-Systems-x64.msi` |
| **Standalone** | Bundles the built website (`/dist`) for fully offline use. | `Tophcomm-Systems-Standalone-Setup-x64.exe`, `Tophcomm-Systems-Standalone-x64.msi` |

The two editions have different app identifiers, so both can be installed side by side.

## Security model

- **No native IPC is granted to the website** (`app.security.capabilities` is empty and there is no remote-URL capability file). Remote content cannot call native code.
- **Navigation allow-list** (`src-tauri/src/lib.rs → is_internal`): only `https://tophcomm.systems`, `https://www.tophcomm.systems` and the bundled app protocol are allowed. Everything else is blocked in-window; `https`, `mailto` and `tel` links open in the user's default app/browser. Look-alike hosts, plain `http`, `file:`, `javascript:` and `data:` are rejected (6 unit tests cover this).
- **Standalone** ships its own strict CSP (`tauri.standalone.conf.json`).
- Per-user install (`installMode: currentUser`): no admin rights needed.
- WebView2 is installed automatically by the installer if missing.

## Build a release (CI)

```bash
git tag v1.0.0 && git push origin v1.0.0
```

`.github/workflows/desktop-release.yml` builds both editions on `windows-latest`, renames the files, computes
SHA-256 sums, and attaches everything (plus `SHA256SUMS.txt`) to a GitHub Release.
Then update `src/data/downloads.ts` (`available`, `url`, `sha256`) and redeploy the site.

## Build locally (Windows 10/11)

Requirements: Node 20, Rust (MSVC toolchain), Microsoft C++ Build Tools, WebView2 (preinstalled on Win 11).

```powershell
cd desktop
npm install
npm run build:web                    # web-based edition
cd .. ; npm ci ; npm run build ; cd desktop
npm run build:standalone             # offline edition (needs ../dist)
```

Installers land in `desktop/src-tauri/target/release/bundle/{nsis,msi}`.

## Code signing (strongly recommended)

Unsigned installers trigger Microsoft SmartScreen warnings until reputation builds. To sign in CI add two repository secrets:

- `WINDOWS_CERT_PFX_BASE64` : base64 of your `.pfx` (OV or EV code-signing certificate)
- `WINDOWS_CERT_PASSWORD` : the PFX password

The workflow imports the certificate and passes its thumbprint to Tauri automatically. With no secrets it builds unsigned installers.
EV certificates give immediate SmartScreen trust; OV certificates build reputation over time.

## Auto-update (optional, not enabled yet)

- **Web edition:** website updates are instant because the window loads the live site. Only the thin shell would need updating.
- To add signed shell updates later: add `tauri-plugin-updater`, generate a key with `npx tauri signer generate`, store the private key in the `TAURI_SIGNING_PRIVATE_KEY` secret, and publish `latest.json` with each release. This is intentionally left out of v1.0 to keep the shell minimal.

## Known limitations

- **Form submissions from the Standalone edition** are blocked by the Worker's origin allow-list (the app origin is `http://tauri.localhost`). The forms show a friendly "email us" fallback. To enable them, add `http://tauri.localhost` to `ALLOWED_ORIGINS` in `workers/contact-form/wrangler.toml` and add `tauri.localhost` to the Turnstile widget's allowed domains. Decide whether that exposure is acceptable first.
- The service worker (PWA) may not register inside the Standalone edition. The site works without it.
- The Tauri crate has not been compiled in the authoring environment (Linux, no WebKitGTK). The first CI run on `windows-latest` is the compile check; commit the generated `Cargo.lock` afterwards.
- App icons were generated from the ~500 px supplied logo. Provide a 1024 px+ master to sharpen them (`npm run icons` in `desktop/`).
