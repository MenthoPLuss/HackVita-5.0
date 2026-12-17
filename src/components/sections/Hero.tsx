import { event, hero, media } from "@/content/hackvita";
import { getFallbackPublicConfig, type PublicEventConfig } from "@/lib/public-config";
import { HeroShader } from "@/components/fx/HeroShader";
import { Reveal } from "@/components/fx/Reveal";
import { RegisterCta } from "@/components/ui/PlusButton";
import { Chip, TbaChip } from "@/components/ui/Chip";

export function Hero({ config = getFallbackPublicConfig() }: { config?: PublicEventConfig }) {
  const [l1, l2] = hero.headlineLines;
  const [before, after] = l1.split(event.edition);
  const subtitleLine = config.statusLabel !== "Coming Soon" ? config.statusLabel : l2;
  const dateLabel = config.exactDatesDisplay ?? null;

  return (
    <section id="index" data-section="index" className="hero" aria-labelledby="hero-title">
      <HeroShader />
      <div className="hero__fade" aria-hidden="true" />
      <div className="wrap hero__inner">
        <div className="hero__left">
          <p className="eyebrow hero__eyebrow">
            {event.festival} · {event.host}
          </p>
          <div className="hero__title-wrap" data-skew>
            <span className="bloom hero__bloom" aria-hidden="true" />
            <Reveal as="h1" id="hero-title" className="display-xl hero__title" onBoot>
              {before}
              <span className="chrome-text">{event.edition}</span>
              {after}
              <br />
              {subtitleLine}
            </Reveal>
          </div>
          <ul className="hero__chips" aria-label="Format" data-reveal>
            {hero.metaChips.map((c) => (
              <li key={c}>
                <Chip>{c}</Chip>
              </li>
            ))}
          </ul>
        </div>
        <div className="hero__right">
          <p className="body-l hero__desc" data-reveal>
            {hero.description}
          </p>
          <div className="hero__cta" data-reveal>
            <RegisterCta registrationOpen={config.registrationOpen} />
            {dateLabel ? <Chip variant="solid">{dateLabel}</Chip> : <TbaChip label="Exact dates" />}
          </div>
        </div>
      </div>
      <div className="hero__hud wrap">
        <span aria-hidden="true">[ SCAN.MODE ]</span>
        <span className="hero__visual-note">{media.heroCaption}</span>
        <span className="hero__hud-rec" aria-hidden="true">
          ● REC
        </span>
      </div>
    </section>
  );
}
