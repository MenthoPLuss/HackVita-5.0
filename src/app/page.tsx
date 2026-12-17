import { buildEventJsonLd, buildFaqs } from "@/lib/public-config";
import { getCurrentSession } from "@/server/auth/service";
import { getPublicEditions, getPublicEventConfig } from "@/server/domain/public-config";
import { LandingChrome } from "@/components/chrome/LandingChrome";
import { Hero } from "@/components/sections/Hero";
import { About } from "@/components/sections/About";
import { Statements } from "@/components/sections/Statements";
import { Legacy } from "@/components/sections/Legacy";
import { Participate } from "@/components/sections/Participate";
import { History } from "@/components/sections/History";
import { Winners } from "@/components/sections/Winners";
import { Communities } from "@/components/sections/Communities";
import { Faq } from "@/components/sections/Faq";
import { Contact } from "@/components/sections/Contact";
import { PreFooter } from "@/components/sections/PreFooter";
import { Footer } from "@/components/sections/Footer";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [config, editions, session] = await Promise.all([
    getPublicEventConfig(),
    getPublicEditions(),
    getCurrentSession(),
  ]);

  const faqs = buildFaqs(config, editions);
  const jsonLd = buildEventJsonLd(config);

  return (
    <LandingChrome
      registrationOpen={config.registrationOpen}
      userRole={session?.user.role ?? null}
    >
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <main id="main" className="site-main" tabIndex={-1}>
        <Hero config={config} />
        <About />
        <Statements />
        <Legacy />
        <Participate config={config} />
        <History />
        <Winners editions={editions} />
        <Communities />
        <Faq faqs={faqs} />
        <Contact config={config} />
        <PreFooter config={config} />
      </main>
      <Footer config={config} />
    </LandingChrome>
  );
}
