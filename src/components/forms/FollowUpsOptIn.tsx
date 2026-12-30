import { forwardRef, type InputHTMLAttributes } from "react";
import { Link } from "react-router-dom";

/**
 * The optional, unticked box that turns on the follow-up email series. It works with react-hook-form (spread `register(...)`)
 * and as a plain controlled input. Nothing is sent unless the visitor ticks it themselves.
 */
export const FollowUpsOptIn = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function FollowUpsOptIn(props, ref) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm font-light text-muted-foreground">
      <input ref={ref} type="checkbox" className="mt-1 h-4 w-4 accent-[hsl(var(--primary))]" {...props} />
      <span>
        Optional: also send me a few useful emails over the next two weeks. I can unsubscribe at any time.{" "}
        <Link to="/privacy#follow-ups" className="text-primary underline underline-offset-4">
          How this works
        </Link>
        .
      </span>
    </label>
  );
});
