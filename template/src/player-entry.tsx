import React from "react";
import TL from "./timeline.json";
import { createRoot } from "react-dom/client";
import { Player, PlayerRef } from "@remotion/player";
import { Intro } from "./Intro";

(window as any).__ASSET_BASE__ = "assets/";
if (location.search.includes("nocanvas")) (globalThis as any).__NOCANVAS = true;
const ref = React.createRef<PlayerRef>();
(window as any).__player = ref;

const V = document.body.dataset.format === "reels";
const App = () => (
  <Player
    ref={ref}
    component={Intro}
    durationInFrames={TL.END}
    fps={30}
    compositionWidth={V ? 1080 : 1920}
    compositionHeight={V ? 1920 : 1080}
    controls
    loop
    clickToPlay
    showVolumeControls
    allowFullscreen
    acknowledgeRemotionLicense
    style={{ width: "100%", aspectRatio: V ? "9 / 16" : "16 / 9", borderRadius: 12, overflow: "hidden", boxShadow: "0 30px 80px -20px rgba(0,0,0,.6)" }}
  />
);
createRoot(document.getElementById("root")!).render(<App />);
