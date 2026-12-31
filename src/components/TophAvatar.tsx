import { useEffect, useRef, useState } from "react";

export type AvatarState = "idle" | "thinking" | "talking";
const SIZES = { sm: 28, md: 40, lg: 76 } as const;

const motionAllowed = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Toph's face: a small 3D robot head built from CSS (no 3D library, so it costs nothing to load).
 * It floats, blinks, follows the pointer or a finger with its eyes and head, and changes expression while Toph is thinking or answering.
 * It is decorative: hidden from screen readers, and fully still when the device asks for reduced motion.
 */
export function TophAvatar({ size = "md", state = "idle", className = "" }: { size?: keyof typeof SIZES; state?: AvatarState; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const [motion, setMotion] = useState(motionAllowed());

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setMotion(!mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el || !motion) return;
    let raf = 0;
    let tx = 0, ty = 0; // target, -1 to 1
    const apply = () => {
      raf = 0;
      el.style.setProperty("--tx", tx.toFixed(3));
      el.style.setProperty("--ty", ty.toFixed(3));
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0) return;
      const dx = (e.clientX - (r.left + r.width / 2)) / Math.max(window.innerWidth * 0.5, 240);
      const dy = (e.clientY - (r.top + r.height / 2)) / Math.max(window.innerHeight * 0.5, 240);
      tx = Math.max(-1, Math.min(1, dx));
      ty = Math.max(-1, Math.min(1, dy));
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const leave = () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(apply); };
    window.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("pointerleave", leave);
    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [motion]);

  return (
    <span ref={root} className={`toph-avatar ${className}`} data-state={state} data-motion={motion ? "on" : "off"} data-testid="toph-avatar" aria-hidden="true" style={{ fontSize: SIZES[size] }}>
      <span className="toph-float">
        <span className="toph-head">
          <span className="toph-antenna"><i /></span>
          <span className="toph-ear toph-ear-l" />
          <span className="toph-ear toph-ear-r" />
          <span className="toph-face">
            <span className="toph-visor">
              <span className="toph-eye" />
              <span className="toph-eye" />
            </span>
            <span className="toph-mouth"><i /><i /><i /><i /><i /></span>
          </span>
        </span>
      </span>
      <span className="toph-shadow" />
    </span>
  );
}
