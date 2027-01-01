import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { Menu, Search } from "lucide-react";
import { NAV_LINKS } from "@/config";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useUI } from "@/context/UIContext";
import { cn } from "@/lib/utils";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { setSearchOpen } = useUI();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // Over the dark home hero the bar keeps dark tokens, whatever theme is chosen.
  const overHero = pathname === "/" && !scrolled;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      aria-label="Primary"
      style={{ top: "var(--announce-h, 0px)" }}
      data-theme={overHero ? "dark" : undefined}
      className={cn(
        "fixed left-0 right-0 top-0 z-50 flex items-center justify-between px-6 py-5 transition-all duration-300 sm:px-8 xl:px-10 2xl:px-16",
        scrolled && "border-b border-border/60 bg-background/80 py-3.5 backdrop-blur-xl",
      )}
    >
      <Logo />

      <div className="hidden items-center gap-5 xl:flex 2xl:gap-8">
        {NAV_LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            className={({ isActive }) =>
              cn(
                "text-[13px] uppercase tracking-[0.16em] transition-colors hover:text-foreground 2xl:text-sm 2xl:tracking-widest",
                isActive ? "text-foreground" : "text-muted-foreground",
              )
            }
          >
            {link.label}
          </NavLink>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <ThemeToggle className="hidden xl:inline-flex" />
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search the site (Ctrl or Command K)"
          className="hidden h-10 items-center gap-2 rounded-lg px-3 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground xl:inline-flex"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          {/* Decorative shortcut hint, drawn by CSS so the button's name stays the full wording above (WCAG 2.5.3). */}
          <kbd aria-hidden="true" data-hint="⌘K" className="rounded border border-border px-1.5 py-0.5 text-[10px] tracking-widest text-muted-foreground after:content-[attr(data-hint)]" />
        </button>

        <Button
          variant="navCta"
          size="lg"
          className="hidden rounded-lg px-6 text-xs uppercase tracking-widest xl:inline-flex"
          onClick={() => navigate("/get-quote")}
        >
          Get Quote
        </Button>

        {/* Mobile: theme + search + hamburger */}
        <ThemeToggle className="xl:hidden" />
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Search the site"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground xl:hidden"
        >
          <Search className="h-5 w-5" aria-hidden="true" />
        </button>
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <button
              type="button"
              aria-label="Open menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-secondary xl:hidden"
            >
              <Menu className="h-6 w-6" aria-hidden="true" />
            </button>
          </SheetTrigger>
          <SheetContent side="right" aria-label="Main menu">
            <SheetHeader>
              <SheetTitle>Menu</SheetTitle>
              <SheetDescription>Navigate Tophcomm Systems and FS Softwares.</SheetDescription>
            </SheetHeader>
            <ul className="mt-8 flex flex-col">
              {NAV_LINKS.map((link) => (
                <li key={link.to} className="border-b border-border">
                  <SheetClose asChild>
                    <Link
                      to={link.to}
                      className="block py-4 text-lg font-light uppercase tracking-widest text-foreground transition-colors hover:text-primary"
                    >
                      {link.label}
                    </Link>
                  </SheetClose>
                </li>
              ))}
            </ul>
            <ThemeToggle showLabel className="mt-4 w-full justify-start border border-border" />
            <SheetClose asChild>
              <Button
                variant="default"
                size="lg"
                className="mt-8 w-full uppercase tracking-widest"
                onClick={() => navigate("/get-quote")}
              >
                Get Quote
              </Button>
            </SheetClose>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
