import { ImageIcon } from "lucide-react";
import { SectionHeading } from "@/components/sections/SectionHeading";
import { Reveal } from "@/components/Reveal";
import { ENV } from "@/config";
import { getConfig } from "@/lib/site-config";
import { mediaUrl } from "../../../shared/site-config";

const TBA_SLOTS = 5;

/**
 * Partners and clients. Names and logos are added in the console (Partners module), never in code.
 * Until then the section shows "To be announced" tiles, so no company is named without being added on purpose.
 */
export function Partners() {
  const { partners } = getConfig();
  const showing = partners.mode === "show" && partners.items.length > 0;

  return (
    <section aria-label="Partners and clients" className="section-pad border-t border-border bg-background">
      <div className="container-x">
        <SectionHeading
          eyebrow="Partners and clients"
          title="Who we build with."
          lead={showing ? undefined : "Our partner and client roster is being finalised. Names and logos will appear here once confirmed."}
        />
        {showing ? (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
            {partners.items.map((p) => {
              const body = (
                <>
                  <span className="flex h-20 w-full items-center justify-center">
                    {p.logo ? (
                      <img
                        src={mediaUrl(ENV.formsEndpoint, p.logo)}
                        alt={p.name}
                        loading="lazy"
                        decoding="async"
                        className="max-h-20 w-auto max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-lg font-semibold text-foreground">{p.name}</span>
                    )}
                  </span>
                  {p.caption && <span className="text-xs font-light text-muted-foreground">{p.caption}</span>}
                </>
              );
              return (
                <Reveal as="li" key={p.id}>
                  {p.url ? (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" className="glass-card flex h-full flex-col items-center gap-3 p-5 text-center" aria-label={`${p.name} (opens in a new tab)`}>
                      {body}
                    </a>
                  ) : (
                    <div className="glass-card flex h-full flex-col items-center gap-3 p-5 text-center">{body}</div>
                  )}
                </Reveal>
              );
            })}
          </ul>
        ) : (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5" aria-label="Partner names to be announced">
            {Array.from({ length: TBA_SLOTS }, (_, i) => (
              <li key={i}>
                <div className="glass-card flex h-full flex-col items-center justify-center gap-3 p-5 text-center">
                  <ImageIcon className="h-7 w-7 text-muted-foreground/60" aria-hidden="true" />
                  <span className="text-sm font-medium text-foreground">To be announced</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
