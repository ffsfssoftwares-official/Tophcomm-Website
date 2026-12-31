import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ExternalLink, Mail } from "lucide-react";
import { ENV, SITE } from "@/config";
import { useUI } from "@/context/UIContext";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/track";
import { loadFeatures } from "@/lib/features";
import { BookingScheduler } from "@/components/BookingScheduler";

/** Cal.com booking embed. The iframe is only mounted when the dialog is open (no third-party load otherwise). */
export function BookingDialog() {
  const { bookingOpen, setBookingOpen } = useUI();
  useEffect(() => { if (bookingOpen) track("booking_open"); }, [bookingOpen]);
  const configured = ENV.calLink.trim().length > 0;
  // With no Cal.com link, the built-in calendar is used when the console has it switched on.
  const [builtIn, setBuiltIn] = useState<boolean | null>(null);
  useEffect(() => { if (bookingOpen && !configured) void loadFeatures().then((f) => setBuiltIn(f.booking)); }, [bookingOpen, configured]);
  const base = `https://cal.com/${ENV.calLink.replace(/^\/+/, "")}`;
  const embedSrc = `${base}?embed=true&theme=dark&layout=month_view`;
  const contentRef = useRef<HTMLDivElement | null>(null);
  // Cal.com is a third party: it sees the visitor's IP address as soon as the frame loads, so it loads only after a click.
  const [calLoaded, setCalLoaded] = useState(false);
  useEffect(() => { if (!bookingOpen) setCalLoaded(false); }, [bookingOpen]);

  return (
    <Dialog open={bookingOpen} onOpenChange={setBookingOpen}>
      <DialogContent
        ref={contentRef}
        className="max-h-[92vh] max-w-3xl overflow-y-auto p-0 sm:p-0"
        // The cross-origin iframe is the first tabbable element and would otherwise take focus on open,
        // which swallows Escape. Keep focus on the dialog; Tab still reaches the calendar.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        <DialogHeader className="px-6 pt-6">
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" /> Book a call
          </DialogTitle>
          <DialogDescription>
            {configured || builtIn ? `Pick a time that suits you. Prefer email? Write to ${SITE.emails.hello}.` : "Tell us when suits you and we will confirm a time by email."}
          </DialogDescription>
        </DialogHeader>
        {configured ? (
          <>
            <div className="h-[70vh] min-h-[420px] w-full overflow-hidden bg-muted/30">
              {bookingOpen && !calLoaded && (
                <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center" data-testid="cal-gate">
                  <p className="max-w-md text-sm font-light text-muted-foreground">The calendar is provided by Cal.com, a third party. Loading it shares your IP address with Cal.com, and Cal.com may set its own cookies. Nothing loads until you choose.</p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button type="button" onClick={() => setCalLoaded(true)}>Load calendar</Button>
                    <Button asChild variant="outline"><Link to="/contact" onClick={() => setBookingOpen(false)}>Send a message instead</Link></Button>
                  </div>
                </div>
              )}
              {bookingOpen && calLoaded && (
                <iframe
                  title="Book a call with Tophcomm Systems"
                  src={embedSrc}
                  className="h-full w-full border-0"
                  loading="lazy"
                  // Some embeds grab focus when they finish loading; hand it back so Escape and the close button keep working.
                  onLoad={(event) => {
                    if (document.activeElement === event.currentTarget) contentRef.current?.focus();
                  }}
                  referrerPolicy="strict-origin-when-cross-origin"
                  sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
                />
              )}
            </div>
            <div className="flex items-center justify-between gap-3 px-6 pb-5">
              <p className="text-xs font-light text-muted-foreground">Calendar not loading?</p>
              <Button asChild variant="outline" size="sm">
                <a href={base} target="_blank" rel="noopener noreferrer">
                  Open in new tab <ExternalLink />
                </a>
              </Button>
            </div>
          </>
        ) : builtIn ? (
          bookingOpen && <BookingScheduler onClose={() => setBookingOpen(false)} />
        ) : (
          <div className="space-y-4 px-6 pb-6" data-testid="booking-fallback">
            <p className="font-light text-muted-foreground">
              Online booking is being set up. The quickest way to book a discovery call is to email us two or three times that suit you, with your time zone.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <a href={`mailto:${SITE.emails.sales}?subject=${encodeURIComponent("Discovery call request")}`}>
                  <Mail /> Email {SITE.emails.sales}
                </a>
              </Button>
              <Button asChild variant="outline">
                <Link to="/contact" onClick={() => setBookingOpen(false)}>Send a message instead</Link>
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
