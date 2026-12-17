"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { editions as defaultEditions, winners, type Edition, type WinnerRecord } from "@/content/hackvita";
import { useMotion } from "@/lib/motion";
import { Reveal } from "@/components/fx/Reveal";
import { pixelDissolveIn } from "@/components/fx/PixelDissolve";

export function Winners({ editions = defaultEditions }: { editions?: Edition[] }) {
  const ordered = useMemo(
    () =>
      winners.order
        .map((id) => editions.find((e) => e.id === id))
        .filter((e): e is Edition => Boolean(e)),
    [editions],
  );

  const [active, setActive] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const { reduced } = useMotion();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const el = panelRef.current;
    if (!el || reduced) {
      setPrev(null);
      return;
    }
    return pixelDissolveIn(el, 450, () => setPrev(null));
  }, [active, reduced]);

  const select = (i: number) => {
    if (i === active) return;
    setPrev(active);
    setActive(i);
  };

  const onKey = (e: React.KeyboardEvent, i: number) => {
    const n = ordered.length;
    let next = -1;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (i + 1) % n;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft") next = (i - 1 + n) % n;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = n - 1;
    if (next < 0) return;
    e.preventDefault();
    select(next);
    tabRefs.current[next]?.focus();
  };

  const hasAnyRecords = ordered.some((e) => e.winners.length > 0);
  const activeEdition = ordered[active] ?? ordered[0];

  return (
    <section id="winners" data-section="winners" className="section winners" aria-labelledby="winners-title">
      <div className="wrap">
        <p className="eyebrow">winners.section</p>
        <div data-skew>
          <Reveal as="h2" id="winners-title" className="h2 winners__title">
            {winners.heading}
          </Reveal>
        </div>
        {hasAnyRecords && (
          <p className="body-l muted winners__intro" data-reveal>
            {winners.introWhenAvailable}
          </p>
        )}

        <div className="winners__layout">
          <div className="winners__tabs" role="tablist" aria-orientation="vertical" aria-label="Edition">
            {ordered.map((ed, i) => (
              <button
                key={ed.id}
                ref={(el) => {
                  tabRefs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`wtab-${ed.id}`}
                aria-selected={i === active}
                aria-controls="winners-panel"
                tabIndex={i === active ? 0 : -1}
                className={`wtab ${i === active ? "is-active glass" : ""}`}
                onClick={() => select(i)}
                onKeyDown={(e) => onKey(e, i)}
              >
                <span className="wtab__bar" aria-hidden="true" />
                <span className="wtab__name">
                  {i === 0 ? `HACKVITA ${ed.version}` : ed.version}
                  <span className="wtab__year"> · {ed.year}</span>
                </span>
                <span className="wtab__state mono-s">{ed.winners.length ? `${ed.winners.length} record(s)` : "compiling"}</span>
              </button>
            ))}
          </div>

          <div className="winners__stage">
            {prev !== null && ordered[prev] && (
              <div className="winners__panel winners__panel--prev" aria-hidden="true">
                <PanelContent edition={ordered[prev]} />
              </div>
            )}
            {activeEdition && (
              <div
                ref={panelRef}
                className="winners__panel glass"
                role="tabpanel"
                id="winners-panel"
                aria-labelledby={`wtab-${activeEdition.id}`}
                tabIndex={0}
              >
                <PanelContent edition={activeEdition} />
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function PanelContent({ edition }: { edition: Edition }) {
  return edition.winners.length ? <Records edition={edition} /> : <Dossier edition={edition} />;
}

function Dossier({ edition }: { edition: Edition }) {
  return (
    <div className="dossier">
      <header className="dossier__head mono-s">
        <span>FILE: winners_{edition.id.replace("-", "_")}.json</span>
        <span>
          HACKVITA {edition.version} · {edition.year}
        </span>
        <span className="chip chip--tba">
          <span>STATUS: AWAITING_RECORDS</span>
        </span>
      </header>
      <div className="dossier__grid" aria-hidden="true">
        <div className="dossier__photo">
          <span className="dossier__photo-label mono-s">IMG: REDACTED</span>
        </div>
        <div className="dossier__fields">
          {[
            ["AWARD", [38]],
            ["TEAM NAME", [62]],
            ["PROJECT", [80, 54]],
            ["MEMBERS", [30, 36, 26, 32]],
            ["INSTITUTION", [70]],
          ].map(([label, bars]) => (
            <div key={label as string} className="dossier__field">
              <span className="dossier__label mono-s">{label as string}</span>
              <span className="dossier__bars">
                {(bars as number[]).map((w, i) => (
                  <span key={i} className="redact" style={{ width: `${w}%` }} />
                ))}
              </span>
            </div>
          ))}
        </div>
        <div className="dossier__stats">
          {["RANK", "TEAM", "LINKS"].map((s) => (
            <span key={s} className="chip dossier__chip">
              {s}: <span className="redact redact--inline" />
            </span>
          ))}
        </div>
      </div>
      <div className="dossier__status">
        <p className="dossier__code mono-s">
          ARCHIVE.STATUS = <span className="dossier__str">&quot;COMPILING&quot;</span>
          <span className="blink-cursor" />
        </p>
        <p className="dossier__msg">{winners.status}</p>
      </div>
    </div>
  );
}

function Records({ edition }: { edition: Edition }) {
  return (
    <div className="records">
      <header className="dossier__head mono-s">
        <span>
          HACKVITA {edition.version} · {edition.year}
        </span>
        <span className="chip chip--solid">
          <span>{edition.winners.length} RECORD(S)</span>
        </span>
      </header>
      {edition.winners.map((w, i) => (
        <Record key={`${w.teamName}-${i}`} w={w} />
      ))}
    </div>
  );
}

function Record({ w }: { w: WinnerRecord }) {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [imgError, setImgError] = useState(false);
  const photos = w.photos;
  const activePhoto = photos[photoIdx] ?? photos[0];

  const stepPhoto = (delta: number) => {
    if (photos.length <= 1) return;
    setImgError(false);
    setPhotoIdx((i) => (i + delta + photos.length) % photos.length);
  };

  return (
    <article className="record">
      <div className="record__media">
        {activePhoto && !imgError ? (
          <img
            src={activePhoto.src}
            alt={activePhoto.alt}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
          />
        ) : (
          <div className="dossier__photo" aria-hidden="true">
            <span className="dossier__photo-label mono-s">IMG: UNAVAILABLE</span>
          </div>
        )}
        {photos.length > 1 && (
          <div className="record__gallery-nav" aria-label={`${w.teamName} photo gallery controls`}>
            <button
              type="button"
              className="record__gal-btn"
              onClick={() => stepPhoto(-1)}
              aria-label="Previous team photo"
            >
              ←
            </button>
            <span className="mono-s record__gal-count">
              {photoIdx + 1} / {photos.length}
            </span>
            <button
              type="button"
              className="record__gal-btn"
              onClick={() => stepPhoto(1)}
              aria-label="Next team photo"
            >
              →
            </button>
          </div>
        )}
      </div>
      <div className="record__body">
        <p className="eyebrow">{w.award}</p>
        <h3 className="record__team">{w.teamName}</h3>
        <p className="record__project">{w.projectName}</p>
        <p className="muted">{w.projectSummary}</p>
        {w.members.length > 0 && <p className="mono-s record__members">{w.members.join(" · ")}</p>}
        {w.links.length > 0 && (
          <ul className="record__links">
            {w.links.map((l) => (
              <li key={l.href}>
                <a className="ulink" href={l.href} target="_blank" rel="noopener noreferrer">
                  {l.label} ↗
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ul className="record__stats">
        <li className="chip chip--solid">{w.award}</li>
        {w.institutions.map((inst) => (
          <li key={inst} className="chip">
            {inst}
          </li>
        ))}
        {w.members.length > 0 && <li className="chip">{w.members.length} members</li>}
      </ul>
    </article>
  );
}
