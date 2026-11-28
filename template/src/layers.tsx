import React, { useEffect, useState } from "react";
import {
  AbsoluteFill,
  OffthreadVideo,
  continueRender,
  delayRender,
  interpolate,
  random,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { C, asset, clamp, ease } from "./theme";

/* ---------- Fontes ---------- */
export const Fonts: React.FC = () => {
  const [handle] = useState(() => delayRender("fonts"));
  useEffect(() => {
    const fams = [
      "300 40px Sora",
      "400 40px Sora",
      "600 40px Sora",
      "700 40px Sora",
      "800 40px Sora",
      "700 40px Heros",
      "italic 700 40px Heros",
    ];
    Promise.all(fams.map((f) => document.fonts.load(f)))
      .then(() => continueRender(handle))
      .catch(() => continueRender(handle));
  }, [handle]);
  const sora = [300, 400, 600, 700, 800]
    .map(
      (w) =>
        `@font-face{font-family:'Sora';font-weight:${w};font-style:normal;src:url('${asset(
          `sora-${w}.woff2`
        )}') format('woff2');}`
    )
    .join("");
  return (
    <style>
      {sora +
        `@font-face{font-family:'Heros';font-weight:700;font-style:normal;src:url('${asset(
          "heros-bold.otf"
        )}') format('opentype');}` +
        `@font-face{font-family:'Heros';font-weight:700;font-style:italic;src:url('${asset(
          "heros-bolditalic.otf"
        )}') format('opentype');}`}
    </style>
  );
};

/* ---------- Gradient map do PSD como filtro SVG ---------- */
const stops: [number, [number, number, number]][] = [
  [0, [40, 40, 45]],
  [0.014, [40, 40, 45]],
  [0.633, [25, 155, 181]],
  [0.846, [120, 220, 220]],
  [1, [255, 255, 255]],
];
const table = (ch: number) => {
  const out: string[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [p0, c0] = stops[k];
    const [p1, c1] = stops[k + 1];
    const u = p1 === p0 ? 0 : (t - p0) / (p1 - p0);
    out.push(((c0[ch] + (c1[ch] - c0[ch]) * Math.min(1, Math.max(0, u))) / 255).toFixed(3));
  }
  return out.join(" ");
};

export const SvgDefs: React.FC = () => {
  const frame = useCurrentFrame();
  return (
    <svg width="0" height="0" style={{ position: "absolute" }}>
      <defs>
        <filter id="gmap" colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={table(0)} />
            <feFuncG type="table" tableValues={table(1)} />
            <feFuncB type="table" tableValues={table(2)} />
          </feComponentTransfer>
        </filter>
        <filter id="grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed={frame % 12} />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
    </svg>
  );
};

/* ---------- Fundo: gradiente da ID + luzes mesh + vídeo com gradient map ---------- */
export const Background: React.FC<{ warp: number; videoStart?: number }> = ({ warp }) => {
  const f = useCurrentFrame();
  const s1 = Math.sin(f / 70);
  const s2 = Math.cos(f / 95);
  const s3 = Math.sin(f / 120 + 1.3);
  // parallax lento: camada de fundo anda 0.3x
  const dolly = 1.1 + warp * 0.00025;
  return (
    <AbsoluteFill style={{ background: C.ink, overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          background: `linear-gradient(162deg, ${C.deepBlue} 0%, ${C.deepTeal} 28%, ${C.teal} 55%, ${C.tealMid} 72%, ${C.aqua} 100%)`,
        }}
      />
      {/* vídeo de adoração com gradient map do PSD (camada mais funda) */}
      <AbsoluteFill
        style={{
          transform: `scale(${dolly}) translate3d(${s2 * 14}px, ${s1 * 8}px, 0)`,
          opacity: 0.42,
          mixBlendMode: "luminosity",
        }}
      >
        <OffthreadVideo
          src={asset("bg_worship.mp4")}
          muted
          playbackRate={0.6}
          style={{ width: "100%", height: "100%", objectFit: "cover", filter: "url(#gmap) blur(7px)" }}
        />
      </AbsoluteFill>
      {/* recolore para as cores exatas do flyer */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(162deg, ${C.deepBlue} 0%, ${C.deepTeal} 30%, ${C.teal} 58%, ${C.aqua} 100%)`,
          mixBlendMode: "color",
          opacity: 0.85,
        }}
      />
      {/* luzes mesh (luz blur do PSD) */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 55% 45% at ${30 + s1 * 8}% ${72 + s2 * 6}%, ${C.aquaLight}cc 0%, transparent 70%),
            radial-gradient(ellipse 50% 40% at ${78 + s3 * 7}% ${38 + s1 * 6}%, ${C.gmMid}99 0%, transparent 70%),
            radial-gradient(ellipse 60% 50% at ${12 + s2 * 6}% ${10 + s3 * 5}%, ${C.deepBlue}ee 0%, transparent 70%)`,
          mixBlendMode: "normal",
        }}
      />
      {/* halftone das referências, bem sutil */}
      <AbsoluteFill
        style={{
          backgroundImage: `url(${asset("dot.png")})`,
          backgroundSize: `${11 + warp * 0.004}px`,
          backgroundPosition: "center",
          opacity: 0.07,
          mixBlendMode: "overlay",
          WebkitMaskImage: "radial-gradient(ellipse 60% 60% at 50% 50%, transparent 30%, black 100%)",
          maskImage: "radial-gradient(ellipse 60% 60% at 50% 50%, transparent 30%, black 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

/* ---------- Projeção de câmera fixa ---------- */
const P = 1000;
const proj = (z: number) => P / (P - z);

/* ---------- Luzes que passam pela lente (camada média do parallax) ---------- */
export const LightPass: React.FC<{ warp: number; intensity?: number }> = ({ warp, intensity = 1 }) => {
  const N = 9;
  const items = [];
  for (let i = 0; i < N; i++) {
    const period = 180 + random(`p${i}`) * 110;
    const phase = random(`ph${i}`) * period;
    const t = ((warp + phase) % period) / period;
    const ang = random(`a${i}`) * Math.PI * 2;
    const R = 260 + random(`r${i}`) * 520;
    const z = -4200 + Math.pow(t, 1.8) * 5150; // acelera ao chegar na lente
    if (z >= 980) continue;
    const s = proj(z);
    const x = 960 + Math.cos(ang) * R * s;
    const y = 540 + Math.sin(ang) * R * 0.62 * s;
    const size = (150 + random(`s${i}`) * 170) * s;
    const fadeIn = interpolate(t, [0, 0.25], [0, 1], clamp);
    const fadeOut = interpolate(s, [3, 12], [1, 0], clamp);
    const col = [C.cyanHot, C.gmLight, "#FFFFFF", C.aquaLight][i % 4];
    const op = fadeIn * fadeOut * (0.32 + random(`o${i}`) * 0.3) * intensity;
    items.push(
      <div
        key={i}
        style={{
          position: "absolute",
          left: x - size * 0.8,
          top: y - size * 0.5,
          width: size * 1.6,
          height: size,
          borderRadius: "50%",
          background: `radial-gradient(ellipse at center, ${col} 0%, ${col}66 28%, transparent 70%)`,
          opacity: op,
          mixBlendMode: "screen",
        }}
      />
    );
  }
  return <AbsoluteFill style={{ overflow: "hidden" }}>{items}</AbsoluteFill>;
};

/* ---------- Partículas/bokeh em primeiro plano (camada rápida do parallax) ---------- */
export const Bokeh: React.FC<{ warp: number }> = ({ warp }) => {
  const N = 46;
  const items = [];
  for (let i = 0; i < N; i++) {
    const period = 320 + random(`bp${i}`) * 260;
    const t = ((warp * 1.15 + random(`bph${i}`) * period) % period) / period;
    const z = -3000 + t * 3850;
    const s = proj(z);
    const ang = random(`ba${i}`) * Math.PI * 2;
    const R = 120 + random(`br${i}`) * 900;
    const x = 960 + Math.cos(ang) * R * s;
    const y = 540 + Math.sin(ang) * R * 0.6 * s;
    const size = (2.2 + random(`bs${i}`) * 3) * s;
    const blur = Math.max(0, (s - 1.2) * 1.6);
    const op =
      interpolate(t, [0, 0.2], [0, 1], clamp) *
      interpolate(s, [2.5, 6], [1, 0], clamp) *
      (0.35 + random(`bo${i}`) * 0.45);
    items.push(
      <div
        key={i}
        style={{
          position: "absolute",
          left: x - size / 2,
          top: y - size / 2,
          width: size,
          height: size,
          borderRadius: "50%",
          background: i % 3 === 0 ? C.gmLight : "#FFFFFF",
          opacity: op,
          filter: blur > 0.3 ? `blur(${blur}px)` : undefined,
          boxShadow: `0 0 ${size * 2}px ${C.cyanHot}`,
        }}
      />
    );
  }
  return <AbsoluteFill style={{ overflow: "hidden" }}>{items}</AbsoluteFill>;
};

/* ---------- Flash de lente + streak anamórfico nos hits ---------- */
export const LensHit: React.FC<{ at: number; power?: number }> = ({ at, power = 1 }) => {
  const f = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const flash = interpolate(f, [at - 3, at, at + 22], [0, 1, 0], { ...clamp, easing: ease.out });
  if (flash <= 0.001) return null;
  const streakP = interpolate(f, [at - 2, at + 24], [0, 1], { ...clamp, easing: ease.out });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse 70% 60% at 50% 50%, #FFFFFF 0%, ${C.gmLight}cc 25%, ${C.cyanHot}55 50%, transparent 80%)`,
          opacity: flash * 0.85 * power,
          mixBlendMode: "screen",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: height / 2 - 3,
          width,
          height: 6,
          background: `linear-gradient(90deg, transparent 0%, ${C.cyanHot} 30%, #FFFFFF 50%, ${C.cyanHot} 70%, transparent 100%)`,
          transform: `scaleX(${0.2 + streakP * 1.5})`,
          opacity: (1 - streakP) * power,
          filter: "blur(1.5px)",
          boxShadow: `0 0 40px 8px ${C.cyanHot}`,
          mixBlendMode: "screen",
        }}
      />
    </AbsoluteFill>
  );
};

/* ---------- Grade, vinheta e grão ---------- */
export const Finish: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <AbsoluteFill style={{ background: C.gmMid, mixBlendMode: "soft-light", opacity: 0.2 }} />
    <AbsoluteFill
      style={{ background: "radial-gradient(ellipse at center, transparent 52%, rgba(4,14,24,0.55) 100%)" }}
    />
    <AbsoluteFill style={{ filter: "url(#grain)", opacity: 0.05, mixBlendMode: "overlay", background: "#808080" }} />
  </AbsoluteFill>
);

/* ---------- Nuvens/luzes de fundo (camada mais funda, bem lenta) ---------- */
export const FarClouds: React.FC<{ warp: number }> = ({ warp }) => {
  const f = useCurrentFrame();
  const sc = 1.18 + warp * 0.00018;
  const blobs = [0, 1, 2, 3, 4].map((i) => {
    const bx = 15 + random(`fc${i}`) * 70 + Math.sin(f / (90 + i * 17) + i) * 5;
    const by = 20 + random(`fcy${i}`) * 60 + Math.cos(f / (110 + i * 13) + i) * 4;
    const w = 28 + random(`fcw${i}`) * 22;
    const col = i % 2 ? "rgba(120,220,220,0.22)" : "rgba(255,255,255,0.14)";
    return `radial-gradient(ellipse ${w}% ${w * 0.55}% at ${bx}% ${by}%, ${col} 0%, transparent 70%)`;
  });
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          backgroundImage: `url(${asset("tex_fluid.jpg")})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          transform: `scale(${sc.toFixed(5)}) translate3d(${(Math.sin(f / 140) * 18).toFixed(3)}px, ${(Math.cos(f / 160) * 10).toFixed(3)}px, 0)`,
          filter: "blur(10px)",
          mixBlendMode: "soft-light",
          opacity: 0.75,
        }}
      />
      <AbsoluteFill style={{ background: blobs.join(","), mixBlendMode: "screen" }} />
    </AbsoluteFill>
  );
};

/* ---------- Nuvens/luzes encostando na lente (primeiro plano, mais rápidas) ---------- */
export const NearClouds: React.FC<{ warp: number }> = ({ warp }) => {
  const f = useCurrentFrame();
  // luzes grandes desfocadas que entram pelas bordas e crescem em direção à lente
  const anchors = [
    [0.1, 0.16],
    [0.9, 0.2],
    [0.86, 0.86],
    [0.12, 0.84],
    [0.55, 0.04],
  ];
  const lights = anchors.map(([ax, ay], i) => {
    const period = 230 + i * 37;
    const t = ((warp + i * 61) % period) / period;
    const s = 1 + t * 1.6; // aproxima da lente
    const op = Math.pow(Math.sin(Math.PI * t), 1.4) * (i === 4 ? 0.55 : 0.9);
    const spread = 0.72 + t * 0.5; // desliza para fora enquanto cresce
    const x = 960 + (ax * 1920 - 960) * spread;
    const y = 540 + (ay * 1080 - 540) * spread;
    const size = 520 * s;
    const col = i % 2 ? C.gmLight : C.cyanHot;
    return (
      <div
        key={`l${i}`}
        style={{
          position: "absolute",
          left: x - size * 0.75,
          top: y - size * 0.5,
          width: size * 1.5,
          height: size,
          borderRadius: "50%",
          background: `radial-gradient(ellipse at center, #FFFFFFcc 0%, ${col}88 22%, ${col}22 48%, transparent 70%)`,
          opacity: op,
          mixBlendMode: "screen",
        }}
      />
    );
  });
  // véus escuros desfocados nos cantos (objeto fora de foco perto da câmera)
  const darks = [
    [0.0, 1.0, 0],
    [1.0, 0.0, 1],
  ].map(([ax, ay, i]) => {
    const dx = Math.sin(f / 80 + i * 2) * 30;
    const dy = Math.cos(f / 95 + i) * 18;
    return (
      <div
        key={`d${i}`}
        style={{
          position: "absolute",
          left: ax * 1920 - 700 + dx,
          top: ay * 1080 - 450 + dy,
          width: 1400,
          height: 900,
          borderRadius: "50%",
          background: "radial-gradient(ellipse at center, rgba(2,10,20,0.95) 0%, rgba(2,10,20,0.5) 45%, transparent 70%)",
        }}
      />
    );
  });
  const streakX = ((warp * 2.2) % 2600) - 1300;
  return (
    <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
      {darks}
      <AbsoluteFill
        style={{
          backgroundImage: `url(${asset("tex_streak.jpg")})`,
          backgroundSize: "140% auto",
          backgroundRepeat: "repeat-x",
          backgroundPosition: `${streakX.toFixed(2)}px 50%`,
          transform: "scale(1.6) rotate(-8deg)",
          filter: "blur(18px)",
          mixBlendMode: "screen",
          opacity: 0.4,
          WebkitMaskImage: "radial-gradient(ellipse 50% 45% at 50% 50%, transparent 35%, black 90%)",
          maskImage: "radial-gradient(ellipse 50% 45% at 50% 50%, transparent 35%, black 90%)",
        }}
      />
      {/* névoa desfocada passando rente à lente */}
      <AbsoluteFill
        style={{
          backgroundImage: `url(${asset("tex_fluid.jpg")})`,
          backgroundSize: "cover",
          transform: `scale(${(2.1 + ((warp % 600) / 600) * 0.0).toFixed(4)}) translate3d(${(-Math.sin(f / 60) * 60 - warp * 0.12).toFixed(3)}px, ${(Math.cos(f / 75) * 25).toFixed(3)}px, 0) rotate(${(f * 0.02).toFixed(4)}deg)`,
          filter: "blur(34px)",
          mixBlendMode: "screen",
          opacity: 0.32,
          WebkitMaskImage: "radial-gradient(ellipse 55% 50% at 50% 50%, transparent 40%, black 95%)",
          maskImage: "radial-gradient(ellipse 55% 50% at 50% 50%, transparent 40%, black 95%)",
        }}
      />
      {lights}
    </AbsoluteFill>
  );
};
