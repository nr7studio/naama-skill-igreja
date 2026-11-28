import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { Easing, continueRender, delayRender, getRemotionEnvironment, random, useCurrentFrame, interpolate } from "remotion";
import { asset, clamp, ease } from "../theme";
import { DREF, PASSES, Z_END, Z_TITLE, burstAmount, camZ, shake } from "./camera";
import { SPEAKERS, TAKES, Take } from "../takes";
import TL from "../timeline.json";
import TM from "../textman.json";
import LETTERS from "../letters.json";
import SX from "../strokeX.json";
import { FloatingParticles, PhraseDots } from "./Floaters";

type WordM = { id: string; w: number; h: number; iw: number; ih: number; x: number; y: number; defocus: boolean };
const TMAN = TM as unknown as Record<string, { words: WordM[] }>;

/* formato vertical (9:16): mesma edição, enquadramento adaptado */
export const VCtx = React.createContext(false);
const useV = () => React.useContext(VCtx);

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ---------------- texturas ---------------- */
const TEX_LIST = (() => {
  const l: string[] = ["t/cloud0.png", "t/cloud1.png", "t/cloud2.png", "t/cloud3.png", "t/bokeh.png"];
  for (const k of Object.keys(LETTERS as object)) l.push(`t/atlas_${k}_s.png`, `t/atlas_${k}_b.png`);
  l.push("t/gloria_s.png", "t/gloria_dl.png", "t/gloria_dr.png", "t/gloria_b.png", "t/logo.png", "t/p_fred.png", "t/p_jeff.png", "t/p_wand.png", "t/p_vineA.png", "t/p_vineB.png");
  return l;
})();

const TexCtx = React.createContext<Record<string, THREE.Texture>>({});
const useT = (k: string) => React.useContext(TexCtx)[k];

const TextureProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const gl = useThree((s) => s.gl);
  const [map, setMap] = useState<Record<string, THREE.Texture> | null>(null);
  const [h] = useState(() => delayRender("textures"));
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    const aniso = gl.capabilities.getMaxAnisotropy();
    Promise.all(
      TEX_LIST.map(
        (u) =>
          new Promise<[string, THREE.Texture | null]>((res) =>
            loader.load(
              asset(u),
              (t) => {
                t.colorSpace = THREE.SRGBColorSpace;
                t.anisotropy = aniso;
                t.minFilter = THREE.LinearMipmapLinearFilter;
                t.generateMipmaps = true;
                res([u, t]);
              },
              undefined,
              () => res([u, null])
            )
          )
      )
    ).then((arr) => {
      const m: Record<string, THREE.Texture> = {};
      arr.forEach(([u, t]) => t && (m[u] = t));
      setMap(m);
    });
  }, [gl, h]);
  const advance = useThree((st) => st.advance);
  useLayoutEffect(() => {
    if (!map) return;
    requestAnimationFrame(() => {
      advance(performance.now());
      continueRender(h);
    });
  }, [map, advance, h]);
  if (!map) return null;
  return <TexCtx.Provider value={map}>{children}</TexCtx.Provider>;
};

/* ---------------- câmera ---------------- */
type Gap = { p: number; x: number; y: number; roll: number };
const CameraRig: React.FC<{ gaps: Gap[] }> = ({ gaps }) => {
  const f = useCurrentFrame();
  const cam = useThree((s) => s.camera);
  useLayoutEffect(() => {
    const sh = shake(f);
    cam.position.set(sh.x, sh.y, camZ(f));
    cam.rotation.set(0, 0, sh.r);
    cam.updateMatrixWorld();
  }, [f, cam, gaps]);
  return null;
};

/* ---------------- fundo em gradiente (cores do flyer) ---------------- */
const GradientBackground: React.FC = () => {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 960;
    c.height = 540;
    const g = c.getContext("2d")!;
    const lg = g.createLinearGradient(0, 0, 420, 700);
    lg.addColorStop(0, "#0C2443");
    lg.addColorStop(0.3, "#163A5C");
    lg.addColorStop(0.62, "#00657C");
    lg.addColorStop(1, "#00A396");
    g.fillStyle = lg;
    g.fillRect(0, 0, 960, 540);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return <primitive attach="background" object={tex} />;
};

/* ---------------- vídeos no fundo: manchas com gradient map, longe da lente ---------------- */
const VIDEO_FRAG = `
uniform sampler2D map; uniform float opacity; uniform float blur; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3;
varying vec2 vUv;
void main(){
  vec3 t = texture2D(map, vUv).rgb;
  if (blur > 0.001) {
    vec3 acc = t; float n = 1.0;
    for (int i = 0; i < 12; i++) { float a = float(i) * 0.5236; for (int k = 1; k <= 2; k++) { acc += texture2D(map, vUv + vec2(cos(a), sin(a) * 1.78) * blur * float(k) * 0.5).rgb; n += 1.0; } }
    t = acc / n;
  }
  float l = pow(dot(t, vec3(0.299,0.587,0.114)), 0.8);
  vec3 col = l < 0.633 ? mix(c0, c1, smoothstep(0.014, 0.633, l)) : (l < 0.846 ? mix(c1, c2, (l-0.633)/0.213) : mix(c2, c3, (l-0.846)/0.154));
  vec2 q = (vUv - 0.5) * 2.0;
  float m = 1.0 - smoothstep(0.25, 1.0, length(q));
  gl_FragColor = vec4(col, m * opacity);
  #include <colorspace_fragment>
}`;
const VIDEO_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

const VideoPatch: React.FC<{
  vref: React.RefObject<HTMLVideoElement | null>;
  x: number;
  y: number;
  w: number;
  dist: number;
  opacity: number;
  seed: string;
  blur?: number;
}> = ({ vref, x, y, w, dist, opacity, seed, blur = 0 }) => {
  const f = useCurrentFrame();
  const tex = useVidTex(vref);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          map: { value: null },
          opacity: { value: opacity },
          blur: { value: 0 },
          c0: { value: new THREE.Color("#1C2A36") },
          c1: { value: new THREE.Color("#199BB5") },
          c2: { value: new THREE.Color("#78DCDC") },
          c3: { value: new THREE.Color("#FFFFFF") },
        },
        vertexShader: VIDEO_VERT,
        fragmentShader: VIDEO_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    [opacity]
  );
  if (tex) {
    tex.colorSpace = THREE.SRGBColorSpace;
    mat.uniforms.map.value = tex;
  }
  // parallax: longe, se aproxima só 7% da velocidade da câmera, nunca é alcançado
  const z = camZ(f) * 0.93 - dist;
  const drift = -f * 2.4; // parallax: camada mais funda anda mais devagar
  mat.uniforms.opacity.value = opacity;
  mat.uniforms.blur.value = blur;
  return (
    <mesh position={[x + drift, y, z]} material={mat} visible={!!tex && opacity > 0.002}>
      <planeGeometry args={[w, (w * 9) / 16]} />
    </mesh>
  );
};

/* nada de névoa/luz forte entre a câmera e os personagens */
const CLEAR_ZONES = SPEAKERS.map((sp) => camZ(sp.to));
const zoneFactor = (z: number) => (CLEAR_ZONES.some((zz) => z > zz - 2400 && z < zz + 3200) ? 0.1 : 1);

/* ---------------- névoas: campo ao longo de todo o trajeto + faixa distante ---------------- */
type Fog = { x: number; y: number; z: number; s: number; tex: number; col: string; op: number; rot: number; spin: number; dark: boolean };
const makeFogs = (): Fog[] => {
  const out: Fog[] = [];
  const zEnd = camZ(450) - 3000;
  const N = 110;
  const cols = ["#78DCDC", "#3FE6F2", "#FFFFFF", "#00B2A6", "#199BB5"];
  for (let i = 0; i < N; i++) {
    const z = -300 + (zEnd + 300) * (i / N) + (random(`fz${i}`) - 0.5) * 140;
    const near = random(`fn${i}`) < 0.6; // 60% cruzam a frente da lente
    const R = near ? 700 : 2200;
    const ang = random(`fa${i}`) * Math.PI * 2;
    const rr = (0.25 + random(`fr${i}`) * 0.75) * R;
    const dark = random(`fd${i}`) < 0.24;
    out.push({
      x: Math.cos(ang) * rr,
      y: Math.sin(ang) * rr * 0.6,
      z,
      s: 900 + random(`fs${i}`) * 2200,
      tex: Math.floor(random(`ft${i}`) * 4),
      col: dark ? "#06202E" : cols[i % cols.length],
      op: dark ? 0.5 : 0.07 + random(`fo${i}`) * 0.12,
      rot: random(`fro${i}`) * Math.PI * 2,
      spin: (random(`fsp${i}`) - 0.5) * 0.006,
      dark,
    });
  }
  return out;
};

const FogField: React.FC = () => {
  const f = useCurrentFrame();
  const fogs = useMemo(makeFogs, []);
  const cz = camZ(f);
  const t0 = useT("t/cloud0.png"),
    t1 = useT("t/cloud1.png"),
    t2 = useT("t/cloud2.png"),
    t3 = useT("t/cloud3.png");
  const texs = [t0, t1, t2, t3];
  return (
    <>
      {fogs.map((g, i) => {
        const d = cz - g.z;
        if (d < 4 || d > 14000) return null;
        const o = g.op * sstep(20, 700, d) * (1 - sstep(9000, 14000, d)) * zoneFactor(g.z);
        return (
          <mesh key={i} position={[g.x, g.y, g.z]} rotation={[0, 0, g.rot + f * g.spin]}>
            <planeGeometry args={[g.s * 1.6, g.s]} />
            <meshBasicMaterial
              map={texs[g.tex]}
              color={g.col}
              transparent
              opacity={o}
              depthWrite={false}
              toneMapped={false}
              blending={g.dark ? THREE.NormalBlending : THREE.NormalBlending}
            />
          </mesh>
        );
      })}
    </>
  );
};

// névoa lá no fundo: anda com a câmera (15% de aproximação), sempre distante
const FarFog: React.FC = () => {
  const f = useCurrentFrame();
  const cz = camZ(f);
  const t = [useT("t/cloud0.png"), useT("t/cloud1.png"), useT("t/cloud2.png"), useT("t/cloud3.png")];
  const items = useMemo(
    () =>
      new Array(16).fill(0).map((_, i) => ({
        x: (random(`ffx${i}`) - 0.5) * 30000,
        y: (random(`ffy${i}`) - 0.5) * 16000,
        dist: 14000 + random(`ffd${i}`) * 12000,
        s: 9000 + random(`ffs${i}`) * 12000,
        col: i % 3 === 0 ? "#06182A" : ["#78DCDC", "#199BB5", "#00B2A6", "#3FE6F2"][i % 4],
        op: i % 3 === 0 ? 0.3 : 0.06 + random(`ffo${i}`) * 0.08,
        tex: i % 4,
        rot: random(`ffr${i}`) * 6,
      })),
    []
  );
  return (
    <>
      {items.map((g, i) => (
        <mesh key={i} position={[g.x - f * 3.2, g.y, cz * 0.85 - g.dist]} rotation={[0, 0, g.rot + f * 0.0008]}>
          <planeGeometry args={[g.s * 1.6, g.s]} />
          <meshBasicMaterial map={t[g.tex]} color={g.col} transparent opacity={g.op} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
};

/* ---------------- luzes (bokeh) e partículas ao longo do trajeto ---------------- */
const Lights: React.FC = () => {
  const f = useCurrentFrame();
  const cz = camZ(f);
  const tex = useT("t/bokeh.png");
  const items = useMemo(() => {
    const zEnd = camZ(450) - 2000;
    return new Array(12).fill(0).map((_, i) => {
      const ang = random(`la${i}`) * Math.PI * 2;
      const r = 300 + random(`lr${i}`) * 1500;
      return {
        x: Math.cos(ang) * r,
        y: Math.sin(ang) * r * 0.6,
        z: -200 + (zEnd + 200) * random(`lz${i}`),
        s: 90 + random(`ls${i}`) * 380,
        col: ["#3FE6F2", "#FFFFFF", "#78DCDC"][i % 3],
        op: 0.18 + random(`lo${i}`) * 0.25,
      };
    });
  }, []);
  return (
    <>
      {items.map((g, i) => {
        const d = cz - g.z;
        if (d < 4 || d > 12000) return null;
        const o = g.op * sstep(10, 300, d) * (1 - sstep(8000, 12000, d)) * zoneFactor(g.z);
        return (
          <mesh key={i} position={[g.x, g.y, g.z]}>
            <planeGeometry args={[g.s * 1.5, g.s]} />
            <meshBasicMaterial map={tex} color={g.col} transparent opacity={o} depthWrite={false} toneMapped={false} blending={THREE.AdditiveBlending} />
          </mesh>
        );
      })}
    </>
  );
};

const Particles: React.FC = () => {
  const tex = useT("t/bokeh.png");
  const geo = useMemo(() => {
    const n = 140;
    const zEnd = camZ(450) - 3000;
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (random(`px${i}`) - 0.5) * 3600;
      p[i * 3 + 1] = (random(`py${i}`) - 0.5) * 2100;
      p[i * 3 + 2] = -100 + (zEnd + 100) * random(`pz${i}`);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial
        map={tex}
        size={6}
        sizeAttenuation
        color="#CFFBFB"
        transparent
        opacity={0.4}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
};

/* camadas 3D: cada camada em uma profundidade, escala compensada para manter o mesmo tamanho na leitura */
const D_REF = 1700; // distância em que o texto pousa: aqui tudo tem o mesmo tamanho
const lay = (dz: number) => (D_REF - dz) / D_REF;
const DZ_BIG = 300; // frase grande à frente
const DZ_SMALL = -2200; // frase pequena atrás (2.500 de separação)
const DZ_NAME = 300; // nome do personagem à frente
const DZ_PERSON = -2200; // foto do personagem atrás
const TDZ_BIG = 450; // título: GLÓRIA à frente
const TDZ_SMALL = -800; // título: CONFERÊNCIA, 2026, logo e datas atrás
const BG_DZ = -4400; // vídeo do personagem ainda mais ao fundo

/* saída em camadas 3D: 0 -> 1 nos frames que antecedem a passagem da câmera */
const exitness = (f: number, pass: number) => sstep(pass - 16, pass + 1, f);
const LAG_BIG = -220; // elemento grande fica para trás (sai depois)
const LAG_SMALL = 160; // elemento pequeno vem antes (sai mais rápido)

/* ---------------- tipografia 3D (nível de letra) ---------------- */
type Anim = "track" | "depth" | "rise" | "focus";
const gentle = Easing.bezier(0.33, 0, 0.15, 1); // entrada suave, pouso macio
const animOffsets = (a: Anim, pe: number, wx: number, wy: number) => {
  const q = 1 - pe;
  switch (a) {
    case "track":
      return { dx: wx * 0.22 * q, dy: 0, dz: 0, sc: 1 };
    case "depth":
      return { dx: 0, dy: 0, dz: -520 * q, sc: 1 };
    case "rise":
      return { dx: 0, dy: -42 * q, dz: 0, sc: 1 };
    case "focus":
      return { dx: wx * 0.06 * q, dy: wy * 0.06 * q, dz: 0, sc: 1 + 0.07 * q };
  }
};

const useRectGeo = (w: number, h: number, uv: number[] | undefined) =>
  useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h);
    if (uv) {
      const a = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < a.count; i++) {
        a.setXY(i, uv[0] + a.getX(i) * (uv[2] - uv[0]), uv[1] + a.getY(i) * (uv[3] - uv[1]));
      }
      a.needsUpdate = true;
    }
    return g;
  }, [w, h, uv]);

type CharM = { id: string; w: number; x: number; y: number; bw: number; bh: number; edge: "left" | "right" | null; uvS: number[]; uvB: number[]; uvE?: number[] };
type LineM = { words: { x: number; l: number; r: number; text: string }[]; chars: CharM[] };
const LET = LETTERS as unknown as Record<string, LineM>;
export const lineWidth = (id: string) => {
  const w = LET[id].words;
  return w[w.length - 1].r - w[0].l;
};

const LetterMesh: React.FC<{
  line: string;
  c: CharM;
  k: number;
  pos: [number, number, number];
  sc: number;
  sharpO: number;
  softO: number;
  spread: number;
}> = ({ line, c, k, pos, sc, sharpO, softO, spread }) => {
  const tS = useT(`t/atlas_${line}_s.png`);
  const tB = useT(`t/atlas_${line}_b.png`);
  const gS = useRectGeo(c.bw * k, c.bh * k, c.uvS);
  const gB = useRectGeo(c.bw * k, c.bh * k, c.uvB);
  const gE = useRectGeo(c.bw * k, c.bh * k, c.uvE);
  const dir = c.edge === "left" ? -1 : 1;
  return (
    <group position={pos} scale={[sc, sc, 1]}>
      {softO > 0.003 && (
        <mesh geometry={gB}>
          <meshBasicMaterial map={tB} transparent opacity={softO} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {sharpO > 0.003 && (
        <mesh geometry={gS}>
          <meshBasicMaterial map={tS} transparent opacity={sharpO} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {c.edge && sharpO > 0.003 && (
        <>
          {/* borda desfocada escorrendo para fora, devagar */}
          {[0, 1, 2, 3].map((j) => (
            <mesh key={j} geometry={gE} position={[dir * (1.5 + (5 + j * 4) * spread) * k, 0, 0.4 - j * 0.05]} scale={[1 + 0.08 * j * spread, 1, 1]}>
              <meshBasicMaterial
                map={tS}
                transparent
                opacity={sharpO * (j === 0 ? 1 - 0.15 * spread : 0.16 * spread)}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
};

const TextLine: React.FC<{
  line: string;
  x: number;
  y: number;
  z: number;
  anim: Anim;
  start: number;
  stagger: number;
  dur: number;
  k?: number;
  trackEnd: number;
  trackAmt?: number;
  exitLag?: number;
  exitAt?: number;
  dof?: number;
}> = ({ line, x, y, z, anim, start, stagger, dur, k = 1, trackEnd, trackAmt = 0.045, exitLag = 0, exitAt, dof = 0 }) => {
  const f = useCurrentFrame();
  const cz = camZ(f);
  if (f < start - 1) return null;
  const L = LET[line];
  // tracking lento: letras se afastando do centro da linha
  const tr = interpolate(f, [start, trackEnd], [0, trackAmt], { ...clamp, easing: (t) => t * 0.6 + ease.sine(t) * 0.4 });
  const spread = interpolate(f, [start + dur * 0.5, trackEnd], [0, 1], { ...clamp, easing: ease.sine });
  return (
    <>
      {L.chars.map((c) => {
        const wi = c.w;
        const pe = interpolate(f, [start + wi * stagger, start + wi * stagger + dur], [0, 1], { ...clamp, easing: gentle });
        if (pe <= 0) return null;
        const wx = L.words[wi].x * k;
        const o = animOffsets(anim, pe, wx, 0);
        const lz = z + o.dz + exitLag * exitness(f, exitAt ?? trackEnd);
        const d = cz - lz;
        if (d < 2) return null;
        const passF = exitAt ?? trackEnd;
        // camada de trás que ainda está à frente da câmera na passagem: sai junto, sem invadir a cena seguinte
        const behind = camZ(passF) - lz > 100;
        const fade = sstep(3, 70, d) * (behind ? 1 - sstep(passF - 3, passF + 5, f) : 1);
        const bias = anim === "focus" ? 0.4 : 0.25;
        const sharpO = Math.max(0, Math.min(1, (pe - bias) / (1 - bias))) * fade;
        const softO = Math.min(1, pe * 1.4) * (1 - Math.max(0, Math.min(1, (pe - bias) / (1 - bias)))) * fade;
        const lx = c.x * k * (1 + tr);
        return (
          <LetterMesh
            key={c.id}
            line={line}
            c={c}
            k={k}
            pos={[x + (lx - wx) * o.sc + wx + o.dx, y - c.y * k * o.sc + o.dy, lz]}
            sc={o.sc}
            sharpO={sharpO * (1 - dof * 0.55) * (1 - dof * 0.18)}
            softO={(softO + sharpO * dof * 0.55) * (1 - dof * 0.18)}
            spread={spread}
          />
        );
      })}
    </>
  );
};

/* frase de duas linhas: linha de impacto sempre mais comprida e próxima da de cima */
const CAP: Record<string, number> = { p1t: 52, p2t: 52, p3t: 52, p1b: 121, p2b: 121, p3b: 101, cb: 101 };
const Phrase: React.FC<{
  top: string;
  bottom: string;
  z: number;
  x: number;
  kB?: number;
  topAnim: Anim;
  botAnim: Anim;
  topStart: number;
  botStart: number;
  pass: number;
  y?: number;
  boldTop?: boolean;
  dzBig?: number;
  dzSmall?: number;
  dofSmall?: number;
}> = ({ top, bottom, z, x: x0, kB: kB0 = 1, topAnim, botAnim, topStart, botStart, pass, y = 0, boldTop = false, dzBig = DZ_BIG, dzSmall = DZ_SMALL, dofSmall = 0.6 }) => {
  const V = useV();
  const x = V ? 0 : x0; // no 9:16 tudo centralizado
  const fitW = 820; // largura máxima da linha grande no 9:16
  const kB = V ? kB0 * Math.min(1, fitW / (lineWidth(boldTop ? top : bottom) * kB0)) : kB0;
  const sB = lay(dzBig);
  const sS = lay(dzSmall);
  if (boldTop) {
    // top = linha em destaque (negrito), bottom = linha fina, sempre mais curta
    const wBold = lineWidth(top) * kB;
    const kL = Math.min(1, wBold / (lineWidth(bottom) * 1.2));
    const yL = y - (121 * kB) / 2 - (52 * kL) / 2 - 30;
    return (
      <>
        <TextLine line={top} x={x * sB} y={y * sB} z={z + dzBig} anim={topAnim} start={topStart} stagger={5} dur={44} k={kB * sB} trackEnd={pass} exitLag={LAG_BIG} />
        <TextLine line={bottom} x={x * sS} y={yL * sS} z={z + dzSmall} anim={botAnim} start={botStart} stagger={4} dur={42} k={kL * sS} trackEnd={pass} exitLag={LAG_SMALL} />
      </>
    );
  }
  const wB = lineWidth(bottom) * kB;
  const kT = Math.min(1, wB / (lineWidth(top) * 1.2));
  const yTop = y + ((CAP[top] ?? 52) * kT) / 2 + ((CAP[bottom] ?? 121) * kB) / 2 + 42;
  return (
    <>
      <TextLine line={top} x={x * sS} y={yTop * sS} z={z + dzSmall} anim={topAnim} start={topStart} stagger={4} dur={42} k={kT * sS} trackEnd={pass} exitLag={LAG_SMALL} dof={dofSmall} />
      <TextLine line={bottom} x={x * sB} y={y * sB} z={z + dzBig} anim={botAnim} start={botStart} stagger={5} dur={44} k={kB * sB} trackEnd={pass} exitLag={LAG_BIG} />
    </>
  );
};

/* ---------------- lockup do título em 3D ---------------- */
const ELLIPSE_FRAG = `
uniform float reveal; uniform float opacity; varying vec2 vUv;
void main(){
  vec2 p = (vUv - 0.5) * vec2(150.0, 62.0);
  float r = length(vec2(p.x/72.0, p.y/27.0));
  float px = 1.6 / 27.0;
  float a = 1.0 - smoothstep(px*0.5, px*0.5 + 0.03, abs(r - 1.0));
  float ang = atan(p.y, p.x) / 6.2831853 + 0.5;
  a *= step(ang, reveal);
  gl_FragColor = vec4(vec3(1.0), a * opacity * 0.9);
  #include <colorspace_fragment>
}`;
const LINE_FRAG = `
uniform float sweep; uniform float opacity; varying vec2 vUv;
void main(){
  vec3 c = mix(vec3(1.0), vec3(0.47,0.86,0.86), vUv.x);
  float h = exp(-pow((vUv.x - sweep) * 9.0, 2.0));
  gl_FragColor = vec4(c + h, (0.78 + h * 0.6) * opacity);
  #include <colorspace_fragment>
}`;

const GloriaArt: React.FC<{ pos: [number, number, number]; pe: number; spread: number }> = ({ pos, pe, spread }) => {
  const s = useT("t/gloria_s.png");
  const b = useT("t/gloria_b.png");
  const dl = useT("t/gloria_dl.png");
  const dr = useT("t/gloria_dr.png");
  const w = 1060;
  const h = (1060 * 342) / 918;
  const sharp = Math.max(0, Math.min(1, (pe - 0.3) / 0.7));
  const soft = Math.min(1, pe * 1.4) * (1 - sharp);
  const m = (map: THREE.Texture, o: number, px = 0, sx = 1, z = 0) =>
    o > 0.003 && (
      <mesh position={[px, 0, z]} scale={[sx, 1, 1]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={map} transparent opacity={o} depthWrite={false} toneMapped={false} />
      </mesh>
    );
  return (
    <group position={pos}>
      {m(b, soft)}
      {m(s, sharp)}
      {[0, 1, 2, 3].map((j) => (
        <React.Fragment key={j}>
          {m(dl, sharp * (j === 0 ? 1 - 0.15 * spread : 0.16 * spread), -(1.5 + (5 + j * 4) * spread), 1, 0.4 - j * 0.05)}
          {m(dr, sharp * (j === 0 ? 1 - 0.15 * spread : 0.16 * spread), 1.5 + (5 + j * 4) * spread, 1, 0.4 - j * 0.05)}
        </React.Fragment>
      ))}
    </group>
  );
};

const TitleLockup: React.FC<{ z: number; start: number; extras?: boolean; pass?: number }> = ({ z, start, extras = false, pass }) => {
  const f = useCurrentFrame();
  const V = useV();
  const T = start;
  const ellMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { reveal: { value: 0 }, opacity: { value: 1 } },
        vertexShader: VIDEO_VERT,
        fragmentShader: ELLIPSE_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  const lineMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { sweep: { value: 0 }, opacity: { value: 1 } },
        vertexShader: VIDEO_VERT,
        fragmentShader: LINE_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  if (f < T - 2) return null;
  const gP = interpolate(f, [T, T + 26], [0, 1], { ...clamp, easing: ease.out });
  const gz = z - 6000 * (1 - gP);
  const spread = interpolate(f, [T + 20, T + 170], [0, 1], { ...clamp, easing: ease.sine });
  const lineP = interpolate(f, [T + 22, T + 56], [0, 1], { ...clamp, easing: gentle });
  const ellP = interpolate(f, [T + 28, T + 64], [0, 1], { ...clamp, easing: gentle });
  ellMat.uniforms.reveal.value = ellP;
  lineMat.uniforms.sweep.value = (((f - T) % 75) / 75) * 1.4 - 0.2;
  const lineW = 526;
  const lineX0 = -200;
  const tScale = V ? 0.84 : 1;
  return (
    <group scale={[tScale, tScale, 1]}>
      <group position={[0, 0, TDZ_BIG]} scale={[lay(TDZ_BIG), lay(TDZ_BIG), 1]}>
        <GloriaArt pos={[0, -77, gz + (pass ? LAG_BIG * exitness(f, pass) : 0)]} pe={gP} spread={spread} />
      </group>
      <TextLine line="tfome" x={0} y={174} z={z} anim="rise" start={T + 6} stagger={5} dur={40} trackEnd={T + 170} trackAmt={0.035} exitLag={pass ? LAG_BIG * 0.5 : 0} exitAt={pass} />
      <TextLine line="tconf" x={-356 * lay(TDZ_SMALL)} y={264 * lay(TDZ_SMALL)} z={z + TDZ_SMALL} k={lay(TDZ_SMALL)} anim="track" start={T + 16} stagger={0} dur={40} trackEnd={T + 170} trackAmt={0.03} exitLag={pass ? LAG_SMALL : 0} exitAt={pass} />
      <group position={[0, 0, TDZ_SMALL]} scale={[lay(TDZ_SMALL), lay(TDZ_SMALL), 1]}>
      {lineP > 0 && (
        <mesh position={[lineX0 + (lineW * lineP) / 2, 264, z + (pass ? LAG_SMALL * exitness(f, pass) : 0)]} scale={[lineP, 1, 1]} material={lineMat}>
          <planeGeometry args={[lineW, 1.8]} />
        </mesh>
      )}
      {ellP > 0 && (
        <mesh position={[415, 271, z + (pass ? LAG_SMALL * exitness(f, pass) : 0)]} rotation={[0, 0, (Math.sin((f - T) / 38) * 3.5 - 6) * (Math.PI / 180)]} material={ellMat}>
          <planeGeometry args={[150, 62]} />
        </mesh>
      )}
      </group>
      <TextLine line="t2026" x={415 * lay(TDZ_SMALL)} y={271 * lay(TDZ_SMALL)} z={z + TDZ_SMALL + 0.5} k={lay(TDZ_SMALL)} anim="rise" start={T + 34} stagger={0} dur={36} trackEnd={T + 170} trackAmt={0.02} exitLag={pass ? LAG_SMALL : 0} exitAt={pass} />
      {extras && (
        <>
          <group position={[0, 0, TDZ_SMALL]} scale={[lay(TDZ_SMALL), lay(TDZ_SMALL), 1]}>
            <LogoPlane pos={[0, 392, z]} start={T + 24} />
          </group>
          <TextLine line="edate" x={0} y={-345 * lay(TDZ_SMALL)} z={z + TDZ_SMALL} k={lay(TDZ_SMALL)} anim="rise" start={T + 40} stagger={1} dur={40} trackEnd={T + 170} trackAmt={0.02} />
        </>
      )}
    </group>
  );
};

/* ---------------- textura de vídeo (aguarda o elemento montar) ---------------- */
const useVidTex = (ref: React.RefObject<HTMLVideoElement | null>) => {
  const [tex, setTex] = useState<THREE.VideoTexture | null>(null);
  useEffect(() => {
    let id = 0;
    let cur: HTMLVideoElement | null = null;
    const check = () => {
      const el = ref.current;
      if (el && el !== cur) {
        cur = el;
        const t = new THREE.VideoTexture(el);
        t.colorSpace = THREE.SRGBColorSpace;
        setTex(t);
      }
      id = requestAnimationFrame(check);
    };
    check();
    return () => cancelAnimationFrame(id);
  }, [ref]);
  // no render final: espera o vídeo chegar no frame certo antes de desenhar a cena 3D
  const frame = useCurrentFrame();
  const advance = useThree((st) => st.advance);
  useLayoutEffect(() => {
    if (!getRemotionEnvironment().isRendering) return;
    const v = ref.current;
    if (!v || !tex) return;
    const h = delayRender("video frame", { timeoutInMilliseconds: 60000 });
    const from = Number(v.dataset.from ?? 0);
    const rate = Number(v.dataset.rate ?? 1);
    let target = Math.max(0, ((frame - from) / 30) * rate);
    if (v.duration && isFinite(v.duration)) target = target % Math.max(0.05, v.duration - 0.05);
    let to = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      tex.needsUpdate = true;
      advance(performance.now());
      continueRender(h);
    };
    if (Math.abs(v.currentTime - target) > 0.004) {
      v.addEventListener("seeked", () => (to = window.setTimeout(finish, 15)), { once: true });
      v.currentTime = target;
      to = window.setTimeout(finish, 8000); // segurança: nunca trava o render
    } else to = window.setTimeout(finish, 5);
    return () => {
      clearTimeout(to);
      finish();
    };
  }, [frame, tex, ref, advance]);
  return tex;
};

/* ---------------- takes de fundo agendados (um por vez) ---------------- */
const XF = 14;
const ScheduledTake: React.FC<{ vref: React.RefObject<HTMLVideoElement | null>; take: Take; first: boolean; last: boolean }> = ({ vref, take, first, last }) => {
  const f = useCurrentFrame();
  const a = take.from;
  const b = take.to;
  const o = interpolate(f, [a - XF / 2, a + XF / 2, b - XF / 2, b + XF / 2], [first ? 1 : 0, 1, 1, last ? 1 : 0], clamp);
  const broll = take.kind === "broll";
  const fadeOut = take.src === "b_facade.mp4" && take.from === 600;
  const fb = fadeOut ? interpolate(f, [TL.B1 + 12, b - 4], [0, 1], { ...clamp, easing: ease.sine }) : 0;
  const oo = fadeOut ? (f < a ? o : interpolate(f, [a - XF / 2, a + XF / 2], [0, 1], clamp) * (1 - fb)) : o;
  if (oo <= 0.002) return null;
  return (
    <VideoPatch
      vref={vref}
      x={broll ? 0 : 600}
      y={broll ? 400 : 900}
      w={broll ? 33000 : 27000}
      dist={30000}
      opacity={(broll ? 0.78 : 0.5) * oo}
      seed={`t${a}`}
      blur={fb * 0.02}
    />
  );
};

/* ---------------- slides dos pregadores e cantores ---------------- */
const PERSON_FRAG = `
uniform sampler2D map; uniform float opacity; uniform vec2 texel; varying vec2 vUv;
void main(){
  vec4 c = texture2D(map, vUv);
  float fade = smoothstep(0.0, 0.12, vUv.y);
  float aL = texture2D(map, vUv - vec2(texel.x * 2.5, 0.0)).a;
  float aR = texture2D(map, vUv + vec2(texel.x * 2.5, 0.0)).a;
  float aU = texture2D(map, vUv + vec2(0.0, texel.y * 2.5)).a;
  float aD = texture2D(map, vUv - vec2(0.0, texel.y * 2.5)).a;
  float edge = clamp(c.a - min(min(aL, aR), min(aU, aD)), 0.0, 1.0);
  vec3 col = c.rgb;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(l), col, 0.8);                       // tira um pouco da saturação própria da foto
  col *= vec3(0.78, 0.97, 1.06);                      // luz do ambiente (teal)
  col += vec3(0.0, 0.035, 0.05) * (1.0 - smoothstep(0.0, 0.5, l)); // sombras puxadas para o teal
  col = mix(col, vec3(0.47, 0.86, 0.86), smoothstep(0.15, 0.9, edge) * 0.22); // leve luz de recorte ciano
  gl_FragColor = vec4(col, c.a * fade * opacity);
  #include <colorspace_fragment>
}`;
const SPBG_FRAG = `
uniform sampler2D map; uniform float opacity; uniform vec2 px; uniform float mx; uniform vec4 crop; uniform vec3 c0; uniform vec3 c1; uniform vec3 c2; uniform vec3 c3; varying vec2 vUv;
void main(){
  vec3 t = vec3(0.0);
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) t += texture2D(map, crop.xy + vUv * crop.zw + vec2(float(i), float(j)) * px * 2.5).rgb;
  t /= 9.0;
  float l = pow(dot(t, vec3(0.299,0.587,0.114)), 0.8);
  vec3 col = l < 0.633 ? mix(c0, c1, smoothstep(0.014, 0.633, l)) : (l < 0.846 ? mix(c1, c2, (l-0.633)/0.213) : mix(c2, c3, (l-0.846)/0.154));
  vec2 q = (vUv - vec2(mx, 0.5)) * 2.0;
  float m = 1.0 - smoothstep(0.45, 1.05, length(q));
  gl_FragColor = vec4(col, m * opacity);
  #include <colorspace_fragment>
}`;

const PersonPlane: React.FC<{ tex: string; w: number; h: number; pos: [number, number, number]; opacity: number }> = ({ tex, w, h, pos, opacity }) => {
  const t = useT(tex);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { map: { value: null }, opacity: { value: 1 }, texel: { value: new THREE.Vector2(1 / 800, 1 / 800) } },
        vertexShader: VIDEO_VERT,
        fragmentShader: PERSON_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  mat.uniforms.map.value = t;
  mat.uniforms.opacity.value = opacity;
  const img = t?.image as { width?: number; height?: number } | undefined;
  if (img?.width && img?.height) mat.uniforms.texel.value.set(1 / img.width, 1 / img.height);
  return (
    <mesh position={pos} material={mat}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
};

const SpeakerBg: React.FC<{ vref: React.RefObject<HTMLVideoElement | null>; z: number; vertical: boolean; opacity: number; bx?: number; by?: number; mx?: number; crop?: number[]; bw?: number; bh?: number }> = ({ vref, z, vertical, opacity, bx, by, mx = 0.5, crop, bw, bh }) => {
  const tex = useVidTex(vref);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          map: { value: null },
          opacity: { value: 0 },
          px: { value: new THREE.Vector2(1 / 960, 1 / 540) },
          mx: { value: 0.5 },
          crop: { value: new THREE.Vector4(0, 0, 1, 1) },
          c0: { value: new THREE.Color("#1C2A36") },
          c1: { value: new THREE.Color("#199BB5") },
          c2: { value: new THREE.Color("#78DCDC") },
          c3: { value: new THREE.Color("#FFFFFF") },
        },
        vertexShader: VIDEO_VERT,
        fragmentShader: SPBG_FRAG,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    []
  );
  mat.uniforms.map.value = tex;
  mat.uniforms.opacity.value = opacity;
  if (vertical) mat.uniforms.px.value.set(1 / 540, 1 / 960);
  mat.uniforms.mx.value = mx;
  if (crop) mat.uniforms.crop.value.set(crop[0], crop[1], crop[2], crop[3]);
  const W = bw ?? (vertical ? 2200 : 4400);
  const H = bh ?? (vertical ? 3900 : 2475);
  return (
    <mesh position={[bx ?? (vertical ? 500 : 200), by ?? 120, z]} material={mat} visible={!!tex && opacity > 0.002}>
      <planeGeometry args={[W, H]} />
    </mesh>
  );
};

const GLOW_FRAG = `
uniform float t; uniform float opacity; uniform vec3 cA; uniform vec3 cB; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
void main(){
  vec2 q = (vUv - 0.5) * 2.0;
  // deformação tipo displacement map: o brilho ondula devagar, sem pulsar
  vec2 d = vec2(fbm(q * 1.4 + vec2(t, -t * 0.7)), fbm(q * 1.4 + vec2(-t * 0.8, t) + 7.3)) - 0.5;
  q += d * 0.55;
  float r = length(q * vec2(1.0, 0.82));
  float core = exp(-r * r * 9.0);
  float glow = exp(-r * r * 3.0) * 0.8 + core * 0.45;
  glow *= 1.0 - smoothstep(0.75, 1.0, length((vUv - 0.5) * 2.0));
  vec3 col = mix(cA, cB, core) * glow;
  gl_FragColor = vec4(col * opacity, glow * opacity);
  #include <colorspace_fragment>
}`;
const GlowBlob: React.FC<{ pos: [number, number, number]; w: number; h: number; opacity: number }> = ({ pos, w, h, opacity }) => {
  const f = useCurrentFrame();
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { t: { value: 0 }, opacity: { value: 0 }, cA: { value: new THREE.Color("#3FE6F2") }, cB: { value: new THREE.Color("#BFF8FA") } },
        vertexShader: VIDEO_VERT,
        fragmentShader: GLOW_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    []
  );
  mat.uniforms.t.value = f * 0.006;
  mat.uniforms.opacity.value = opacity;
  if (opacity <= 0.003) return null;
  // flutua discretamente
  const fx = Math.sin(f / 95) * 22;
  const fy = Math.cos(f / 120) * 16;
  return (
    <mesh position={[pos[0] + fx, pos[1] + fy, pos[2]]} material={mat}>
      <planeGeometry args={[w, h]} />
    </mesh>
  );
};

const inOut = Easing.bezier(0.65, 0, 0.35, 1);
const NAME_ANIMS: [Anim, Anim][] = [
  ["depth", "track"],
  ["focus", "rise"],
  ["track", "depth"],
  ["rise", "track"],
];
const Veil: React.FC<{ tex: number; pos: [number, number, number]; w: number; h: number; col: string; op: number; rot: number }> = ({ tex, pos, w, h, col, op, rot }) => {
  const t = useT(`t/cloud${tex}.png`);
  if (op <= 0.003) return null;
  return (
    <mesh position={pos} rotation={[0, 0, rot]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={t} color={col} transparent opacity={op} depthWrite={false} toneMapped={false} />
    </mesh>
  );
};
const SpeakerSlide: React.FC<{ i: number; vref: React.RefObject<HTMLVideoElement | null> }> = ({ i, vref }) => {
  const f = useCurrentFrame();
  const sp = SPEAKERS[i];
  const z = camZ(sp.to);
  const prev = sp.from;
  const start = prev + 14; // conteúdo entra depois que a câmera desacelera
  if (f < prev - 10 || camZ(f) < z - 1700) return null;
  // o vídeo de fundo já está lá antes do nome e da foto
  const bgO =
    interpolate(f, [prev - 10, prev + 4], [0, 0.82], { ...clamp, easing: ease.softOut }) *
    interpolate(f, [sp.to - 4, sp.to + 6], [1, 0], clamp);
  const H = 1150;
  const ppl = sp.people.map((p) => {
    const h = H * p.k;
    return { ...p, hh: h, ww: (h * p.w) / p.h };
  });
  const l = Math.min(...ppl.map((p) => p.x - p.ww / 2));
  const r = Math.max(...ppl.map((p) => p.x + p.ww / 2));
  const visW = (r - l) * 0.82;
  const kB = 0.9;
  const wBold = lineWidth(sp.top) * kB;
  const gap = 110;
  const total = wBold + gap + visW;
  const left = -total / 2;
  const V = useV();
  const nameX = V ? 0 : left + wBold / 2;
  const ENTRY = 30;
  const midDrift = Math.max(0, sp.to - start - ENTRY) * 0.25; // meio do deslizamento lento
  const vc = (sp as any).vc ?? (l + r) / 2; // centro visual das pessoas
  const rest = V ? -vc + midDrift : left + wBold + gap + visW / 2 - (l + r) / 2;
  const pY = V ? 420 : 0; // foto sobe no vertical
  const bgK = V ? 1.7 : 1; // vídeo de fundo cobre a altura do 9:16
  const bg = (V && (sp as any).vbg) || (sp as any).bg;
  // entra da direita para a esquerda com aceleração e desaceleração, depois segue devagar em velocidade constante
  const pe = interpolate(f, [start, start + ENTRY], [0, 1], { ...clamp, easing: inOut });
  const drift = Math.max(0, f - (start + ENTRY)) * 0.5;
  const baseX = rest + 1500 * (1 - pe) - drift;
  const dP = camZ(f) - z;
  const leave = DZ_PERSON < 0 ? 1 - sstep(sp.to - 3, sp.to + 5, f) : 1;
  const pOpacity = interpolate(pe, [0, 0.25], [0, 1], clamp) * sstep(3, 70, dP) * leave;
  const [ta, ba] = NAME_ANIMS[i % NAME_ANIMS.length];
  const vx = baseX * 0.7 + rest * 0.3;
  const pLag = LAG_BIG * exitness(f, sp.to); // foto grande sai depois
  const glowO = interpolate(f, [start + 10, start + 40], [0, 1], { ...clamp, easing: ease.sine }) * sstep(3, 70, dP) * leave;
  const sw = Math.sin(f / 50 + i);
  return (
    <>
      <group position={[0, 0, BG_DZ + 1500]} scale={[((D_REF - BG_DZ) / (D_REF + 1500)) * bgK, ((D_REF - BG_DZ) / (D_REF + 1500)) * bgK, 1]}>
        <SpeakerBg vref={vref} z={z - 1500} vertical={sp.vertical} opacity={bgO} bx={bg?.x} by={bg?.y} mx={bg?.mx} crop={bg?.crop} bw={bg?.w} bh={bg?.h} />
      </group>
      {/* camada da foto: um pouco mais atrás, escala compensada */}
      <group position={[0, 0, DZ_PERSON]} scale={[lay(DZ_PERSON), lay(DZ_PERSON), 1]}>
      <group position={[0, pY, 0]}>
      {/* névoa atrás do corpo */}
      <Veil tex={1} pos={[vx + 80 + sw * 30, 60, z - 140]} w={1500} h={950} col="#78DCDC" op={0.22 * pOpacity} rot={0.2} />
      {/* brilho desfocado atrás do personagem (descola a foto do vídeo de fundo) */}
      <GlowBlob pos={[rest - drift + (V ? vc : (l + r) / 2), -120 + H * 0.1, z + 40 + Math.min(...ppl.map((p) => p.dz)) - 40 + pLag]} w={(r - l) * 1.35 + 300} h={H * 1.15} opacity={glowO} />
      {ppl.map((p, k) => (
        <PersonPlane key={k} tex={p.tex} w={p.ww} h={p.hh} pos={[baseX + p.x, -120 + (p.hh - H) / 2, z + 40 + p.dz + pLag]} opacity={pOpacity} />
      ))}
      {/* névoa na frente da parte de baixo do corpo: recorte intercalado com o fundo */}
      <Veil tex={0} pos={[vx - 200 + sw * 40, -470, z + 120]} w={1250} h={700} col="#0B7E93" op={0.6 * pOpacity} rot={-0.15} />
      <Veil tex={2} pos={[vx + 300 - sw * 35, -400, z + 200]} w={1000} h={620} col="#12A3B4" op={0.45 * pOpacity} rot={0.35} />
      <Veil tex={3} pos={[vx + 520 + sw * 20, 80, z + 160]} w={700} h={900} col="#0E6F86" op={0.28 * pOpacity} rot={1.2} />
      </group>
      </group>
      <PhraseDots z={z} start={start} seed={`sp${i}`} count={60} zSpread={2600} />
      <Phrase top={sp.top} bottom={sp.bottom} z={z} x={nameX} y={V ? -290 : 40} kB={kB} topAnim={ta} botAnim={ba} topStart={start + 6} botStart={start + 16} pass={sp.to} boldTop dzBig={DZ_NAME} dzSmall={DZ_NAME} />
    </>
  );
};

/* ---------------- logo da Videira ---------------- */
const LogoPlane: React.FC<{ pos: [number, number, number]; start: number }> = ({ pos, start }) => {
  const f = useCurrentFrame();
  const t = useT("t/logo.png");
  const pe = interpolate(f, [start, start + 40], [0, 1], { ...clamp, easing: Easing.bezier(0.33, 0, 0.15, 1) });
  if (pe <= 0) return null;
  return (
    <mesh position={[pos[0], pos[1] - 30 * (1 - pe), pos[2]]}>
      <planeGeometry args={[323, 48]} />
      <meshBasicMaterial map={t} transparent opacity={pe} depthWrite={false} toneMapped={false} />
    </mesh>
  );
};


/* ---------------- pós: motion blur radial + aberração na aceleração ---------------- */
const POST_FRAG = `
uniform sampler2D tDiffuse; uniform float strength; uniform float chroma; uniform vec2 center; varying vec2 vUv;
void main(){
  vec3 outc;
  if (strength < 0.0005) {
    outc = texture2D(tDiffuse, vUv).rgb;
  } else {
    vec2 dir = vUv - center; vec3 acc = vec3(0.0); float ws = 0.0;
    for (int i = 0; i < 28; i++) {
      float t = float(i) / 27.0; float s = 1.0 - strength * t; float w = 1.0 - t * 0.55;
      acc.r += texture2D(tDiffuse, center + dir * (s - chroma * t)).r * w;
      acc.g += texture2D(tDiffuse, center + dir * s).g * w;
      acc.b += texture2D(tDiffuse, center + dir * (s + chroma * t)).b * w;
      ws += w;
    }
    outc = acc / ws;
  }
  float l = dot(outc, vec3(0.2126, 0.7152, 0.0722));
  outc = max(mix(vec3(l), outc, 1.45), 0.0);
  outc = outc * outc * 0.35 + outc * 0.75; // contraste suave
  gl_FragColor = vec4(outc, 1.0);
  #include <colorspace_fragment>
}`;

/* ---------------- fundo: luz desfocada fluindo (blurred flowing light) nas cores do flyer ---------------- */
const FLOW_FRAG = `
uniform float t; uniform vec2 res; varying vec2 vUv;
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.02; a *= 0.5; } return v; }
float blob(vec2 p, vec2 c, float r){ vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }
void main(){
  vec2 p = vUv; p.x *= res.x / res.y;
  // deformação lenta do espaço: a luz escorre e ondula
  vec2 w = vec2(fbm(p * 1.3 + vec2(t * 0.05, -t * 0.04)), fbm(p * 1.3 + vec2(-t * 0.045, t * 0.05) + 5.2)) - 0.5;
  vec2 q = p + w * 0.45;
  // gradiente base do flyer, com o eixo girando devagar
  float ang = 0.95 + 0.35 * sin(t * 0.07);
  vec2 dir = vec2(cos(ang), -sin(ang));
  float g = clamp(dot(vUv - 0.5, dir) * 1.1 + 0.5, 0.0, 1.0);
  vec3 col = mix(lin(vec3(0.047, 0.141, 0.263)), lin(vec3(0.0, 0.396, 0.486)), smoothstep(0.0, 0.6, g));
  col = mix(col, lin(vec3(0.0, 0.62, 0.59)), smoothstep(0.55, 1.0, g));
  float A = res.x / res.y;
  // manchas de luz e sombra que circulam pela tela
  vec2 c1 = vec2(A * (0.75 + 0.22 * sin(t * 0.11)), 0.42 + 0.25 * cos(t * 0.09));
  vec2 c2 = vec2(A * (0.25 + 0.2 * cos(t * 0.08 + 1.3)), 0.62 + 0.22 * sin(t * 0.1 + 0.6));
  vec2 c3 = vec2(A * (0.5 + 0.35 * sin(t * 0.06 + 2.1)), 0.18 + 0.15 * sin(t * 0.12 + 1.7));
  vec2 c4 = vec2(A * (0.15 + 0.15 * sin(t * 0.07 + 3.4)), 0.85 + 0.12 * cos(t * 0.09 + 2.2));
  vec2 c5 = vec2(A * (0.88 + 0.1 * cos(t * 0.1 + 4.0)), 0.88 + 0.1 * sin(t * 0.08));
  col = mix(col, lin(vec3(0.0, 0.72, 0.68)), blob(q, c1, 0.40) * 0.9);
  col = mix(col, lin(vec3(0.30, 0.92, 0.96)), blob(q, c2, 0.28) * 0.6);
  col = mix(col, lin(vec3(0.10, 0.61, 0.71)), blob(q, c3, 0.36) * 0.65);
  col = mix(col, lin(vec3(0.02, 0.07, 0.14)), blob(q, c4, 0.42) * 0.85);
  col = mix(col, lin(vec3(0.04, 0.12, 0.25)), blob(q, c5, 0.34) * 0.75);
  gl_FragColor = vec4(col, 1.0);
}`;

const PostFX: React.FC = () => {
  const f = useCurrentFrame();
  const fRef = useRef(f);
  fRef.current = f;
  const { gl, size } = useThree();
  const res = useMemo(() => {
    const rt = new THREE.WebGLRenderTarget(1920, 1080, { type: THREE.HalfFloatType, samples: 4 });
    const mat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: rt.texture }, strength: { value: 0 }, chroma: { value: 0 }, center: { value: new THREE.Vector2(0.5, 0.5) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: POST_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    const sc = new THREE.Scene();
    sc.add(quad);
    const oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const flowMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: 0 }, res: { value: new THREE.Vector2(1920, 1080) } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: FLOW_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const flowQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), flowMat);
    flowQuad.frustumCulled = false;
    const flowSc = new THREE.Scene();
    flowSc.add(flowQuad);
    return { rt, mat, sc, oc, flowMat, flowSc };
  }, []);
  useEffect(() => {
    const v = new THREE.Vector2();
    gl.getDrawingBufferSize(v);
    res.rt.setSize(v.x, v.y);
  }, [gl, size, res]);
  useFrame((state) => {
    const b = burstAmount(fRef.current);
    res.mat.uniforms.strength.value = Math.pow(b, 1.3) * 0.16;
    res.mat.uniforms.chroma.value = Math.pow(b, 1.3) * 0.012;
    state.gl.setRenderTarget(res.rt);
    state.gl.clear();
    res.flowMat.uniforms.t.value = (fRef.current / 30) * 4.2; // fluxo visível
    res.flowMat.uniforms.res.value.set(size.width, size.height);
    const ac = state.gl.autoClear;
    state.gl.autoClear = false;
    state.gl.render(res.flowSc, res.oc);
    state.gl.clearDepth();
    state.gl.render(state.scene, state.camera);
    state.gl.autoClear = ac;
    state.gl.setRenderTarget(null);
    state.gl.render(res.sc, res.oc);
  }, 2);
  return null;
};

/* ---------------- cena ---------------- */
export const Scene3D: React.FC<{
  takeRefs: React.RefObject<HTMLVideoElement | null>[];
  speakerRefs: React.RefObject<HTMLVideoElement | null>[];
  vertical?: boolean;
}> = ({ takeRefs, speakerRefs, vertical = false }) => {
  // planos ficam exatamente onde a câmera passa no pico de cada aceleração
  const zP1 = camZ(PASSES[0]);
  const zP2 = camZ(PASSES[1]);
  const zP3 = camZ(PASSES[2]);
  const zTitle = Z_TITLE;
  const Z = (k: keyof typeof TL) => camZ(TL[k]);
  return (
    <VCtx.Provider value={vertical}>
      <CameraRig gaps={[]} />
      <TextureProvider>
        {!(globalThis as any).__NOVIDEO &&
          TAKES.map((t, i) => <ScheduledTake key={i} vref={takeRefs[i]} take={t} first={i === 0} last={i === TAKES.length - 1} />)}
        <FarFog />
        <FogField />
        <Lights />
        <FloatingParticles />
        <PhraseDots z={zP1} start={0} seed="d1" count={70} zSpread={2600} />
        <PhraseDots z={zP2} start={128} seed="d2" count={70} zSpread={2600} />
        <PhraseDots z={zP3} start={208} seed="d3" count={70} zSpread={2600} />
        <PhraseDots z={zTitle} start={PASSES[2] + 4} seed="d4" count={40} />
        {/* Frase 1 */}
        <Phrase top="p1t" bottom="p1b" z={zP1} x={-SX.p1b} topAnim="track" botAnim="depth" topStart={0} botStart={10} pass={PASSES[0]} />
        {/* Frase 2 */}
        <Phrase top="p2t" bottom="p2b" z={zP2} x={-SX.p2b} topAnim="rise" botAnim="focus" topStart={130} botStart={139} pass={PASSES[1]} />
        {/* Frase 3 */}
        <Phrase top="p3t" bottom="p3b" z={zP3} x={-SX.p3b * 0.78} kB={0.78} topAnim="depth" botAnim="track" topStart={210} botStart={219} pass={PASSES[2]} />
        {/* Título */}
        <TitleLockup z={zTitle} start={PASSES[2] - 2} pass={TL.TITLE} />

        {/* Local e datas (b-roll da cidade e da fachada no fundo) */}
        <PhraseDots z={Z("B1")} start={TL.TITLE + 2} seed="db1" count={70} zSpread={2600} />
        <Phrase top="b1t" bottom="b1b" z={Z("B1")} x={0} topAnim="rise" botAnim="depth" topStart={TL.TITLE + 12} botStart={TL.TITLE + 22} pass={TL.B1} />
        <PhraseDots z={Z("B2")} start={TL.B1 + 2} seed="db2" count={70} zSpread={2600} />
        <Phrase top="b2t" bottom="b2b" z={Z("B2")} x={0} topAnim="track" botAnim="focus" topStart={TL.B1 + 12} botStart={TL.B1 + 22} pass={TL.B2} />
        <PhraseDots z={Z("B3")} start={TL.B2 + 2} seed="db3" count={70} zSpread={2600} />
        <Phrase top="b3t" bottom="b3b" z={Z("B3")} x={0} topAnim="depth" botAnim="track" topStart={TL.B2 + 12} botStart={TL.B2 + 22} pass={TL.B3} />
        <PhraseDots z={Z("B4")} start={TL.B3 + 2} seed="db4" count={70} zSpread={2600} />
        <Phrase top="b4t" bottom="b4b" z={Z("B4")} x={0} topAnim="rise" botAnim="depth" topStart={TL.B3 + 12} botStart={TL.B3 + 22} pass={TL.B4} />
        <TextLine line="com" x={0} y={0} z={Z("COM")} anim="focus" start={TL.B4 + 12} stagger={0} dur={36} trackEnd={TL.COM} trackAmt={0.08} />

        {/* Pregadores e cantores */}
        {SPEAKERS.map((_, i) => (
          <SpeakerSlide key={i} i={i} vref={speakerRefs[i]} />
        ))}

        {/* Mais informações */}
        <PhraseDots z={Z("CTA")} start={TL.SP4 + 2} seed="dct" count={70} zSpread={2600} />
        <Phrase top="ct" bottom="cb" z={Z("CTA")} x={0} kB={0.78} topAnim="track" botAnim="depth" topStart={TL.SP4 + 12} botStart={TL.SP4 + 22} pass={TL.CTA} />

        {/* Fechamento: ID do flyer com logo e datas */}
        <PhraseDots z={Z_END} start={TL.CTA + 4} seed="dend" count={40} />
        <TitleLockup z={Z_END} start={TL.CTA + 6} extras />
      </TextureProvider>
      {(globalThis as any).__NOPOST ? null : <PostFX />}
    </VCtx.Provider>
  );
};

export { DREF };
