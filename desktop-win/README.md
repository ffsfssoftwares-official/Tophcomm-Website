# Tophcomm Systems for Windows

Two installers from one codebase, built with Electron and NSIS. They install per user, so no administrator rights are needed.

| Edition | What it does | File |
|---|---|---|
| Web-based | Opens https://tophcomm.systems in a hardened window. Always current. Shows an offline page and reconnects by itself. | `Tophcomm-Systems-Web-Setup-<version>.exe` |
| Standalone | Bundles the website and runs fully offline from `app://tophcomm/`. Updates arrive as new versions. | `Tophcomm-Systems-Standalone-Setup-<version>.exe` |

## Build

```bash
npm ci                          # in the repo root (the standalone edition builds the website)
cd desktop-win && npm ci
npm test                        # navigation-policy unit tests
npm run build:all               # web, then standalone  ->  release/*.exe
```

The Windows installers build on Linux, macOS or Windows. On Linux you need `nsis` (`apt install nsis`). Nothing needs Wine.
End-to-end tests (real Electron, virtual display): `npm run stage:site && npm run test:e2e` (needs `xvfb`).

## Security model

- The page has no Node, no preload and no IPC. Context isolation, sandbox, no node integration, developer tools off.
- Navigation is allow-listed in `src/nav.js` (unit tested): the live site over https, and `app://tophcomm/` in the standalone edition. Everything else is blocked in the window. Only https, mailto and tel links open in the user's default apps. New windows are always denied.
- Every device permission request (camera, microphone, location, notifications) is denied.
- The bundled-site protocol cannot read outside the site folder (path traversal is tested).
- Electron fuses are set after packaging (`scripts/after-pack.js`): no run-as-node, no `NODE_OPTIONS`, no inspector flags, app code only from the asar, asar integrity checked.
- Single instance: launching again focuses the open window.

## Code signing

The installers are **unsigned**, so Windows SmartScreen shows "Windows protected your PC" until the app builds reputation or you sign it. To sign, buy a code-signing certificate and sign `release/web/win-unpacked/*.exe` and the setup `.exe` with `signtool` (or a cloud signing service) as an extra CI step. Without a certificate, tell users to choose **More info, then Run anyway**.

## Release

Push a tag such as `v1.0.0`. `.github/workflows/desktop-win-release.yml` tests, builds both installers, writes `SHA256SUMS.txt` and attaches everything to the GitHub Release. Then put each file's SHA-256 and URL into `src/data/downloads.ts` and set `available: true`.

## Alternative shell

`desktop/` holds a lighter Tauri shell (about 5 MB instead of about 80 MB) that also produces MSI packages. Its Rust code compiles and its unit tests pass on Linux, but it has not been built on Windows. Run its workflow manually (`desktop-release.yml`) if you need MSI.
