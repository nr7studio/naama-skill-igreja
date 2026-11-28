import React from "react";
import TL from "./timeline.json";
import { Composition } from "remotion";
import { Intro } from "./Intro";
import { Test3D } from "./Test3D";
export const Root: React.FC = () => (
  <>
  <Composition id="Test3D" component={Test3D} durationInFrames={30} fps={30} width={1920} height={1080} />
  <Composition id="Intro" component={Intro} durationInFrames={TL.END} fps={30} width={1920} height={1080} />
  <Composition id="Reels" component={Intro} durationInFrames={TL.END} fps={30} width={1080} height={1920} />
  </>
);
