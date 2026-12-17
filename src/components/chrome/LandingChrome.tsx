"use client";

import { Preloader } from "./Preloader";
import { SmoothScroll } from "./SmoothScroll";
import { EditorTabs } from "./EditorTabs";
import { ConsolePanel } from "./ConsolePanel";
import { NavPill } from "./NavPill";
import { GlitchOverlay } from "./GlitchOverlay";
import { CursorSystem } from "@/components/fx/CursorSystem";
import { Interactions } from "@/components/fx/Interactions";

interface LandingChromeProps {
  registrationOpen: boolean;
  userRole: "participant" | "organizer" | "super_admin" | null;
  children: React.ReactNode;
}

export function LandingChrome({ registrationOpen, userRole, children }: LandingChromeProps) {
  return (
    <div className="landing-shell">
      <Preloader />
      <SmoothScroll />
      <Interactions />
      <EditorTabs />
      <ConsolePanel />
      {children}
      <NavPill registrationOpen={registrationOpen} userRole={userRole} />
      <CursorSystem />
      <GlitchOverlay />
    </div>
  );
}
