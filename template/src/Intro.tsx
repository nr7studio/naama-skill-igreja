import React, { createRef, useEffect, useMemo, useState } from "react";
import { AbsoluteFill, Audio, Html5Video, Sequence, continueRender, delayRender, getRemotionEnvironment, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { Finish, Fonts, LensHit, SvgDefs } from "./layers";
import { Scene3D } from "./scene/Scene3D";
import { PASSES } from "./scene/camera";
import { SPEAKERS, TAKES } from "./takes";
import TL from "./timeline.json";
import { asset } from "./theme";

const hidden: React.CSSProperties = { position: "absolute", width: 160, height: 90, opacity: 0, pointerEvents: "none" };

/* no render final: vídeo comum controlado por nós (cada frame é posicionado e aguardado em Scene3D) */
const RawVideo = React.forwardRef<HTMLVideoElement, { src: string; from: number; rate: number }>(({ src, from, rate }, ref) => {
  const [h] = useState(() => delayRender(`carregando ${src}`, { timeoutInMilliseconds: 120000 }));
  useEffect(() => {
    const el = (ref as React.RefObject<HTMLVideoElement>).current;
    if (!el) return continueRender(h);
    const done = () => continueRender(h);
    if (el.readyState >= 2) done();
    else {
      el.addEventListener("loadeddata", done, { once: true });
      el.addEventListener("error", done, { once: true });
    }
  }, [h, ref]);
  return <video ref={ref} src={src} muted playsInline preload="auto" data-from={from} data-rate={rate} style={hidden} />;
});

export const Intro: React.FC = () => {
  const takeRefs = useMemo(() => TAKES.map(() => createRef<HTMLVideoElement>()), []);
  const speakerRefs = useMemo(() => SPEAKERS.map(() => createRef<HTMLVideoElement>()), []);
  const novideo = (globalThis as any).__NOVIDEO;
  const rendering = getRemotionEnvironment().isRendering;
  const { width, height } = useVideoConfig();
  const vertical = height > width;
  // mesma escala de elementos do 16:9 (1 unidade = 1px a 1483), só que mostrando mais altura
  const fov = vertical ? (2 * Math.atan(height / 2 / (540 / Math.tan((20 * Math.PI) / 180))) * 180) / Math.PI : 40;
  return (
    <AbsoluteFill style={{ background: "#0A2A3A" }}>
      <Fonts />
      <SvgDefs />
      {!novideo && rendering &&
        TAKES.map((t, i) => <RawVideo key={`rt${i}`} ref={takeRefs[i]} src={asset(t.src)} from={t.mountAt0 ? 0 : Math.max(0, t.from - 12)} rate={t.rate} />)}
      {!novideo && rendering &&
        SPEAKERS.map((s, i) => <RawVideo key={`rs${i}`} ref={speakerRefs[i]} src={asset(s.video)} from={s.from - 4} rate={1} />)}
      {!novideo && !rendering &&
        TAKES.map((t, i) => {
          const from = t.mountAt0 ? 0 : Math.max(0, t.from - 12);
          return (
            <Sequence key={`t${i}`} from={from} durationInFrames={t.to - from + 20} layout="none">
              <Html5Video ref={takeRefs[i]} src={asset(t.src)} muted loop playbackRate={t.rate} style={hidden} />
            </Sequence>
          );
        })}
      {!novideo && !rendering &&
        SPEAKERS.map((s, i) => (
          <Sequence key={`s${i}`} from={s.from - 4} durationInFrames={s.to - s.from + 40} layout="none">
            <Html5Video ref={speakerRefs[i]} src={asset(s.video)} muted loop style={hidden} />
          </Sequence>
        ))}
      {!(globalThis as any).__NOCANVAS && (
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1}
        flat
        gl={{ antialias: true, powerPreference: "high-performance", alpha: false, preserveDrawingBuffer: true }}
        camera={{ fov, near: 2, far: 120000, position: [0, 0, 0] }}
      >
        <Scene3D takeRefs={takeRefs} speakerRefs={speakerRefs} vertical={vertical} />
      </ThreeCanvas>
      )}
      <LensHit at={PASSES[0]} power={0.3} />
      <LensHit at={PASSES[1]} power={0.3} />
      <LensHit at={PASSES[2]} power={0.9} />
      <LensHit at={TL.COM} power={0.7} />
      <LensHit at={TL.CTA} power={0.5} />
      <Finish />
      <Audio src={asset("music_full.mp3")} />
      {/* whoosh baixo quando as palavras atravessam a câmera (pico em 33 frames) */}
      {PASSES.map((p) => (
        <Sequence key={p} from={p - 33} durationInFrames={51} layout="none">
          <Audio src={asset("whoosh.mp3")} volume={0.3} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
