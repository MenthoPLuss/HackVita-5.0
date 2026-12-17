"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { event, registration, tabs } from "@/content/hackvita";
import { getLenis, scrollState, scrollToTarget } from "@/lib/lenis";
import { PlusIcon } from "@/components/ui/PlusButton";
import { PixelMark } from "./PixelMark";

const links = tabs.filter((t) => t.nav !== null) as unknown as { id: string; nav: string }[];

interface NavPillProps {
  registrationOpen?: boolean;
  userRole?: "participant" | "organizer" | "super_admin" | null;
}

export function NavPill({ registrationOpen = false, userRole = null }: NavPillProps) {
  const [hidden, setHidden] = useState(false);
  const [overFooter, setOverFooter] = useState(false);
  const [hasFocusInside, setHasFocusInside] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const live = registrationOpen || Boolean(event.registrationUrl);

  // Passive scroll listener (avoids running an infinite rAF loop)
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      const v = Math.abs(scrollState.velocity) > 0 ? scrollState.velocity : dy;
      if (v > 6 && y > 200) setHidden(true);
      else if (v < -2 || y < 200) setHidden(false);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Fully hidden over the footer.
  useEffect(() => {
    const footer = document.getElementById("footer");
    if (!footer) return;
    const io = new IntersectionObserver(([e]) => setOverFooter(e.isIntersecting), {
      rootMargin: "0px 0px -30% 0px",
    });
    io.observe(footer);
    return () => io.disconnect();
  }, []);

  const isNavOffscreen = ((hidden && !hasFocusInside) || overFooter) && !menuOpen;

  // Prevent keyboard focus from reaching any offscreen control in the hidden nav.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    el.inert = isNavOffscreen;
    if (isNavOffscreen) el.setAttribute("inert", "");
    else el.removeAttribute("inert");
  }, [isNavOffscreen]);

  // Mobile sheet: lock scroll, Escape to close, trap focus, return focus.
  useEffect(() => {
    if (!menuOpen) return;
    const lenis = getLenis();
    lenis?.stop();
    document.documentElement.classList.add("menu-open");
    const first = menuRef.current?.querySelector<HTMLElement>("button, a");
    first?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
      if (e.key === "Tab" && menuRef.current) {
        const f = menuRef.current.querySelectorAll<HTMLElement>("button, a, [tabindex='0']");
        if (f.length === 0) return;
        const a = f[0];
        const b = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) {
          e.preventDefault();
          b.focus();
        } else if (!e.shiftKey && document.activeElement === b) {
          e.preventDefault();
          a.focus();
        }
      }
    };
    const toggleBtn = toggleRef.current;
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      lenis?.start();
      document.documentElement.classList.remove("menu-open");
      toggleBtn?.focus();
    };
  }, [menuOpen]);

  const go = (id: string) => {
    setMenuOpen(false);
    window.setTimeout(() => scrollToTarget(id), menuOpen ? 60 : 0);
  };

  const accountHref = userRole === "organizer" || userRole === "super_admin" ? "/admin" : userRole ? "/dashboard" : "/login";
  const accountLabel = userRole === "organizer" || userRole === "super_admin" ? "Admin" : userRole ? "Dashboard" : "Sign in";

  const register = live ? (
    <Link className="nav__register gloss" href={registrationOpen ? "/dashboard/register" : event.registrationUrl!}>
      <span className="nav__plus">
        <PlusIcon />
      </span>
      <span className="nav__reg-label">{registration.liveLabel}</span>
    </Link>
  ) : (
    <span
      className="nav__register is-disabled"
      role="link"
      aria-disabled="true"
      tabIndex={0}
      data-tip={registration.pendingTooltip}
      aria-label={`Register soon — ${registration.pendingTooltip}`}
    >
      <span className="nav__plus">
        <PlusIcon />
      </span>
      <span className="nav__reg-label">
        Register <span className="cta__soon">SOON</span>
      </span>
    </span>
  );

  return (
    <>
      <nav
        ref={navRef}
        className={`nav ${hidden && !hasFocusInside && !menuOpen ? "is-hidden" : ""} ${overFooter ? "is-gone" : ""}`}
        aria-label="Primary"
        aria-hidden={isNavOffscreen}
        onFocus={() => setHasFocusInside(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setHasFocusInside(false);
          }
        }}
      >
        <div className="nav__pill glass">
          <button type="button" className="nav__logo" onClick={() => go("index")} aria-label="HackVita 5.0 — back to top">
            <PixelMark word="HV" className="nav__mark" />
            <span className="nav__word">HackVita</span>
          </button>
          <ul className="nav__links">
            {links.map((l) => (
              <li key={l.id}>
                <button type="button" className="nav__link" onClick={() => go(l.id)}>
                  <span>{l.nav}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="nav__right">
            <Link className="nav__ghost ulink" href={accountHref}>
              {accountLabel}
            </Link>
            {register}
          </div>
          <button
            ref={toggleRef}
            type="button"
            className="nav__menu-btn"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span className={`nav__burger ${menuOpen ? "is-open" : ""}`} aria-hidden="true">
              <i />
              <i />
            </span>
          </button>
        </div>
      </nav>

      <div
        id="mobile-menu"
        ref={menuRef}
        className={`sheet ${menuOpen ? "is-open" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        hidden={!menuOpen}
      >
        <div className="sheet__head">
          <span className="eyebrow">menu.open()</span>
          <button type="button" className="sheet__close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            ×
          </button>
        </div>
        <ul className="sheet__links">
          {links.map((l, i) => (
            <li key={l.id} style={{ "--i": i } as React.CSSProperties}>
              <button type="button" onClick={() => go(l.id)}>
                <span className="sheet__idx">{String(i + 1).padStart(2, "0")}</span>
                {l.nav}
              </button>
            </li>
          ))}
        </ul>
        <div className="sheet__foot">
          <div className="sheet__foot-row">
            {register}
            <Link className="sheet__account ulink" href={accountHref} onClick={() => setMenuOpen(false)}>
              {accountLabel} →
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
