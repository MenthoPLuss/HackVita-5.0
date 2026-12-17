import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { MotionProvider, useMotion } from "@/lib/motion";
import { buildFaqs, getFallbackPublicConfig } from "@/lib/public-config";
import { NavPill } from "@/components/chrome/NavPill";
import { HeroShader } from "@/components/fx/HeroShader";
import { Participate } from "@/components/sections/Participate";
import { Winners } from "@/components/sections/Winners";
import { Faq } from "@/components/sections/Faq";
import { Footer } from "@/components/sections/Footer";
import { Legacy } from "@/components/sections/Legacy";
import { Hero } from "@/components/sections/Hero";
import { Contact } from "@/components/sections/Contact";
import type { Edition } from "@/content/hackvita";

vi.mock("ogl", () => ({
  Renderer: class {
    constructor() {
      throw new Error("WebGL unsupported in test");
    }
  },
  Program: class {},
  Mesh: class {},
  RenderTarget: class {},
  Texture: class {},
  Triangle: class {},
}));

describe("Public Website Accessibility, Fallbacks, Dynamic Content & Regressions", () => {
  it("opens/closes NavPill mobile menu with Escape and keeps scroll-hidden nav inert", () => {
    render(
      <MotionProvider>
        <NavPill registrationOpen={false} userRole={null} />
      </MotionProvider>,
    );

    const openBtn = screen.getByRole("button", { name: /open menu/i });
    fireEvent.click(openBtn);
    const dialog = screen.getByRole("dialog", { name: /menu/i });
    expect(dialog).toBeVisible();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(dialog).toHaveAttribute("hidden");
    expect(openBtn).toHaveFocus();

    // Move focus out of nav, then simulate fast scroll down -> nav becomes hidden and inert
    fireEvent.blur(openBtn, { relatedTarget: document.body });
    Object.defineProperty(window, "scrollY", { value: 400, writable: true });
    fireEvent.scroll(window);
    const nav = screen.getByRole("navigation", { hidden: true });
    expect(nav.inert).toBe(true);
    expect(nav).toHaveAttribute("inert");
    expect(nav).toHaveAttribute("aria-hidden", "true");
  });

  it("reveals HeroShader CSS fallback immediately (.is-ready) when WebGL initialization fails", () => {
    function BootedWrapper({ children }: { children: React.ReactNode }) {
      const { setBooted } = useMotion();
      useEffect(() => {
        setBooted(true);
      }, [setBooted]);
      return <>{children}</>;
    }

    const { container } = render(
      <MotionProvider>
        <BootedWrapper>
          <HeroShader />
        </BootedWrapper>
      </MotionProvider>,
    );

    const glWrap = container.querySelector(".hero-gl");
    expect(glWrap).toHaveClass("is-ready");
    expect(container.querySelector(".hero-gl__fallback")).toBeInTheDocument();
  });

  it("wires onCampusArrangements into Participate and derives FAQs from event settings", () => {
    const cfg = getFallbackPublicConfig();
    cfg.exactDatesDisplay = "14–15 February 2027";
    cfg.registrationOpen = true;
    cfg.onCampusArrangements = "24h workspace tables and dining passes confirmed.";
    cfg.registrationFeeDisplay = "Free";

    const faqs = buildFaqs(cfg);
    expect(faqs.find((f) => f.q === "When is it happening?")?.a).toContain("14–15 February 2027");
    expect(faqs.find((f) => f.q === "Are registrations open?")?.a).toContain("registrations are open");

    render(
      <MotionProvider>
        <Participate config={cfg} />
        <Faq faqs={faqs} />
      </MotionProvider>,
    );

    expect(screen.getByText("On-campus arrangements")).toBeInTheDocument();
    expect(screen.getByText("24h workspace tables and dining passes confirmed.")).toBeInTheDocument();
  });

  it("supports multiple photos on WinnerRecord cards with next/prev controls", () => {
    const customEditions: Edition[] = [
      {
        id: "4-0",
        version: "4.0",
        year: "2026",
        status: "Completed",
        description: "Fourth edition",
        detailNote: null,
        winners: [
          {
            award: "Winner",
            teamName: "Team MultiPhoto",
            institutions: ["JEC"],
            projectName: "Multi View",
            projectSummary: "Testing multiple photos",
            members: ["Alice", "Bob"],
            photos: [
              { src: "/winners/p1.webp", alt: "First photo" },
              { src: "/winners/p2.webp", alt: "Second photo" },
            ],
            links: [],
          },
        ],
      },
      { id: "3-0", version: "3.0", year: "2025", status: "Completed", description: "Third", detailNote: null, winners: [] },
      { id: "2-0", version: "2.0", year: "2024", status: "Completed", description: "Second", detailNote: null, winners: [] },
      { id: "1-0", version: "1.0", year: "2023", status: "Completed", description: "First", detailNote: null, winners: [] },
    ];

    render(
      <MotionProvider>
        <Winners editions={customEditions} />
      </MotionProvider>,
    );

    expect(screen.getByAltText("First photo")).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /next team photo/i }));
    expect(screen.getByAltText("Second photo")).toBeInTheDocument();
    expect(screen.getByText("2 / 2")).toBeInTheDocument();
  });

  it("labels illustrative/AI imagery visibly, keeps unconfirmed contacts null, and renders current copyright year + policy links", () => {
    const cfg = getFallbackPublicConfig();
    render(
      <MotionProvider>
        <Hero config={cfg} />
        <Legacy />
        <Contact config={cfg} />
        <Footer config={cfg} />
      </MotionProvider>,
    );

    expect(screen.getByText(/not a documentary event photo/i)).toBeInTheDocument();
    expect(screen.getByText(/not a HackVita attendee/i)).toBeInTheDocument();
    expect(screen.getByText("+91 93947 13455")).toBeInTheDocument();
    expect(screen.getAllByText("Number to be provided").length).toBe(2);
    expect(screen.getByText(new RegExp(`© ${new Date().getFullYear()} HackVita`))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "Refund Policy" })).toHaveAttribute("href", "/refund-policy");
  });
});
