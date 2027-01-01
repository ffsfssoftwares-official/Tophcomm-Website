import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

/** Facet theme switch: dark smoked glass (default) or light. Shows the theme it will switch to. */
export function ThemeToggle({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
        showLabel ? "px-3 text-sm" : "w-10",
        className,
      )}
    >
      <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
      {showLabel && <span>{next === "light" ? "Light theme" : "Dark theme"}</span>}
    </button>
  );
}
