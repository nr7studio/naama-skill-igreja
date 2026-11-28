import React, { useMemo } from "react";
import * as THREE from "three";
import { interpolate, random, useCurrentFrame } from "remotion";
import { clamp, ease } from "../theme";
import { camZ } from "./camera";

const FRAG = `
uniform vec3 uColor; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d);
  gl_FragColor = vec4(uColor * 1.6, a * vA);
  #include <colorspace_fragment>
}`;

/* ---------- partículas flutuando em todas as profundidades (perto pequenas, discretas) ---------- */
const FLOAT_VERT = `
uniform float uTime; uniform float uCamZ; uniform float uRange; attribute vec4 seed; varying float vA;
void main(){
  vec3 p = position;
  float ahead = 40.0 + mod(uCamZ - p.z, uRange);
  float z = uCamZ - ahead;
  float t = uTime;
  p.x += sin(t * 0.018 * seed.y + seed.x * 6.28) * 70.0 + t * 0.35 * (seed.y - 0.5);
  p.y += cos(t * 0.014 * seed.y + seed.x * 4.1) * 50.0 + t * 0.45 * seed.y;
  vec4 mv = modelViewMatrix * vec4(p.x, p.y, z, 1.0);
  float dist = -mv.z;
  gl_PointSize = clamp(seed.z * 1100.0 / dist, 1.6, 3.6);
  vA = seed.w * smoothstep(40.0, 320.0, dist) * (1.0 - smoothstep(uRange * 0.7, uRange, ahead));
  gl_Position = projectionMatrix * mv;
}`;

export const FloatingParticles: React.FC = () => {
  const f = useCurrentFrame();
  const { geo, mat } = useMemo(() => {
    const n = 650;
    const range = 5200;
    const p = new Float32Array(n * 3);
    const s = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (random(`fpx${i}`) - 0.5) * 3800;
      p[i * 3 + 1] = (random(`fpy${i}`) - 0.5) * 2200;
      p[i * 3 + 2] = -random(`fpz${i}`) * range;
      s[i * 4] = random(`fps${i}`);
      s[i * 4 + 1] = 0.4 + random(`fpv${i}`) * 0.9;
      s[i * 4 + 2] = 1.2 + random(`fpz2${i}`) * 2.2;
      s[i * 4 + 3] = 0.35 + random(`fpa${i}`) * 0.5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(s, 4));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uCamZ: { value: 0 }, uRange: { value: range }, uColor: { value: new THREE.Color("#CFFBFB") } },
      vertexShader: FLOAT_VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    return { geo: g, mat: m };
  }, []);
  mat.uniforms.uTime.value = f;
  mat.uniforms.uCamZ.value = camZ(f);
  return <points geometry={geo} material={mat} frustumCulled={false} />;
};

/* ---------- pontinhos de luz presos a cada frase: andam pela tela e saem junto com o texto ---------- */
const DOTS_VERT = `
uniform float uTime; uniform float uOpacity; attribute vec4 seed; attribute vec2 vel; varying float vA;
void main(){
  vec3 p = position;
  float t = uTime;
  p.x += vel.x * t + sin(t * 0.03 * seed.y + seed.x * 6.28) * 38.0;
  p.y += vel.y * t + cos(t * 0.025 * seed.y + seed.x * 5.0) * 28.0;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = -mv.z;
  gl_PointSize = clamp(seed.z * 1700.0 / dist, 2.2, 5.0);
  float tw = 0.75 + 0.25 * sin(t * 0.12 * seed.y + seed.x * 20.0);
  vA = seed.w * tw * uOpacity * smoothstep(4.0, 90.0, dist);
  gl_Position = projectionMatrix * mv;
}`;

export const PhraseDots: React.FC<{ z: number; start: number; seed: string; count?: number; zSpread?: number }> = ({ z, start, seed, count = 46, zSpread = 0 }) => {
  const f = useCurrentFrame();
  const { geo, mat } = useMemo(() => {
    const p = new Float32Array(count * 3);
    const s = new Float32Array(count * 4);
    const v = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const ang = random(`${seed}a${i}`) * Math.PI * 2;
      const r = 260 + random(`${seed}r${i}`) * 900;
      p[i * 3] = Math.cos(ang) * r;
      p[i * 3 + 1] = Math.sin(ang) * r * 0.5;
      p[i * 3 + 2] = zSpread > 0 ? z - zSpread * 0.55 + random(`${seed}z${i}`) * zSpread : z - 260 + random(`${seed}z${i}`) * 340;
      s[i * 4] = random(`${seed}s${i}`);
      s[i * 4 + 1] = 0.5 + random(`${seed}v${i}`) * 0.8;
      s[i * 4 + 2] = 1.4 + random(`${seed}k${i}`) * 1.6;
      s[i * 4 + 3] = 0.6 + random(`${seed}o${i}`) * 0.4;
      // deriva lenta para fora do centro (se espalham pela tela)
      v[i * 2] = Math.cos(ang) * (0.6 + random(`${seed}d${i}`) * 1.2);
      v[i * 2 + 1] = Math.sin(ang) * 0.5 * (0.6 + random(`${seed}d${i}`) * 1.2) + 0.25;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("seed", new THREE.BufferAttribute(s, 4));
    g.setAttribute("vel", new THREE.BufferAttribute(v, 2));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 0 }, uColor: { value: new THREE.Color("#E8FFFF") } },
      vertexShader: DOTS_VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    return { geo: g, mat: m };
  }, [z, seed, count, zSpread]);
  if (f < start - 1) return null;
  if (camZ(f) < z - 400) return null; // já passou junto com o texto
  mat.uniforms.uTime.value = f - start;
  mat.uniforms.uOpacity.value = interpolate(f, [start, start + 40], [0, 1], { ...clamp, easing: ease.softOut });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
};
