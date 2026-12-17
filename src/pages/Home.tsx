import { Seo } from "@/components/Seo";
import { organizationLd, websiteLd } from "@/lib/seo";
import { HeroSection } from "@/components/sections/HeroSection";
import { DivisionSplit } from "@/components/sections/DivisionSplit";
import { ServicesGrid } from "@/components/sections/ServicesGrid";
import { ProductDiscovery } from "@/components/sections/ProductDiscovery";
import { FlagshipSpotlight } from "@/components/sections/FlagshipSpotlight";
import { ProcessTimeline } from "@/components/sections/ProcessTimeline";
import { Partners } from "@/components/sections/Partners";
import { OptionalProof } from "@/components/sections/OptionalProof";
import { CredentialsBand } from "@/components/sections/CredentialsBand";
import { InsightsPreview } from "@/components/sections/InsightsPreview";
import { CtaBand } from "@/components/sections/CtaBand";

export default function Home() {
  return (
    <div className="bg-hero-bg min-h-screen">
      <Seo path="/" jsonLd={[organizationLd(), websiteLd()]} />
      <HeroSection />
      <DivisionSplit />
      <ServicesGrid />
      <ProductDiscovery />
      <FlagshipSpotlight />
      <ProcessTimeline />
      <OptionalProof />
      <Partners />
      <CredentialsBand />
      <InsightsPreview />
      <CtaBand />
    </div>
  );
}
