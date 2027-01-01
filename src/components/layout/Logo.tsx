import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  onClick?: () => void;
}

/** Wordmark + circular brand mark. Uses the dark-background marks supplied by the brand. */
export function Logo({ className, onClick }: LogoProps) {
  return (
    <Link
      to="/"
      onClick={onClick}
      className={cn("group inline-flex items-center gap-3", className)}
      aria-label="Tophcomm Systems home"
    >
      <img
        src="/brand/ts-mark-128.webp"
        width={36}
        height={36}
        alt=""
        className="h-9 w-9 rounded-full ring-1 ring-foreground/15 transition-transform duration-300 group-hover:scale-105"
        decoding="async"
      />
      <span className="text-xl font-semibold leading-none tracking-tight text-foreground">
        TOPHCOMM{" "}
        <span className="ml-0.5 hidden font-light text-muted-foreground sm:inline">SYSTEMS</span>
      </span>
    </Link>
  );
}
