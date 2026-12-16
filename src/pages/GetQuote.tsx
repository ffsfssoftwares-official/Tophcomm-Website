import { Seo } from "@/components/Seo";
import { PageHeader } from "@/components/PageHeader";
import { QuoteWizard } from "@/components/forms/QuoteWizard";
import { breadcrumbLd } from "@/lib/seo";

export default function GetQuote() {
  return (
    <>
      <Seo
        title="Get a quote"
        description="Request a tailored quote for Tophcomm Systems services or FS Softwares products in five short steps."
        path="/get-quote"
        jsonLd={[breadcrumbLd([{ name: "Home", path: "/" }, { name: "Get a quote", path: "/get-quote" }])]}
      />
      <PageHeader
        eyebrow="Get a quote"
        title={
          <>
            Five steps to a <span className="text-primary">tailored proposal.</span>
          </>
        }
        lead="Tell us what you need. We review every request personally and reply with next steps within one business day."
        crumbs={[{ label: "Get a quote" }]}
      />
      <section className="section-pad bg-background" aria-label="Quote request">
        <div className="container-x max-w-3xl">
          <QuoteWizard />
        </div>
      </section>
    </>
  );
}
