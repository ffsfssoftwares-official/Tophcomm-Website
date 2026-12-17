/**
 * Facet cursor glow: a soft lavender light follows the pointer across glass cards.
 * One delegated listener, fine pointers only, off for reduced motion. It only sets two CSS variables.
 */
export function initGlassGlow(): void {
  if (typeof window === "undefined") return;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  let frame = 0;
  let last: PointerEvent | null = null;

  const paint = () => {
    frame = 0;
    const e = last;
    if (!e || !(e.target instanceof Element)) return;
    if (document.documentElement.getAttribute("data-glow") === "off") return;
    const card = e.target.closest<HTMLElement>(".glass-card");
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
    card.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
  };

  document.addEventListener(
    "pointermove",
    (e) => {
      last = e;
      if (!frame) frame = requestAnimationFrame(paint);
    },
    { passive: true },
  );
}
