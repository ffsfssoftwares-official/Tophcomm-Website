# Replacing the placeholder Spline scene

The hero uses one constant, so swapping the scene is a one-line change.

1. Design your scene at https://spline.design (suggested: abstract network/node motion in your green / blue / orange palette, dark background).
2. **Export → Code → Viewer (React)** or **Export → Web → Public URL**, and copy the `.splinecode` URL (looks like `https://prod.spline.design/<id>/scene.splinecode`).
3. Edit `src/config.ts`:

```ts
export const SPLINE_SCENE_URL = "https://prod.spline.design/<YOUR_ID>/scene.splinecode";
```

4. If your scene is hosted on a different host than `*.spline.design`, add that origin to `connect-src` in **both** `vite.config.ts` and the Cloudflare CSP (`cloudflare-headers.md`).
5. Rebuild and check the hero on desktop. Keep the scene under ~3 MB; heavy scenes hurt Lighthouse.

Performance behaviour already built in (`HeroSection.tsx`):

- 3D loads **only** when: viewport ≥ 768 px, not `prefers-reduced-motion`, not Save-Data / 2G, and not a low-power device.
- Otherwise a pre-rendered poster image is used (no 3D download at all).
- The render loop **pauses** when the hero is off-screen or the tab is hidden.
- If the scene fails to load, the poster is shown instead.
