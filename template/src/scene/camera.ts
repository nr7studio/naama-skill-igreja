// Trajetória da câmera: sempre avançando em -Z, devagar enquanto o conteúdo está na tela,
// e acelerando forte só para atravessar textos e slides.
import TL from "../timeline.json";
export const DUR = TL.END;
export const DREF = 540 / Math.tan((20 * Math.PI) / 180); // distância em que 1 unidade = 1px (fov 40)
export const PASSES = [119, 201, 290, TL.TITLE, TL.B1, TL.B2, TL.B3, TL.B4, TL.COM, TL.SP1, TL.SP2, TL.SP3, TL.SP4, TL.CTA];
const A = 230; // pico extra de velocidade (unid/frame)
const W = 6.5; // largura do pulso (frames)
export const CRUISE = 4; // aproximação lenta: texto e fotos respiram na tela

export const baseSpeed = (_f: number) => CRUISE;
export const burst = (f: number) => PASSES.reduce((a, p) => a + A * Math.exp(-(((f - p) / W) ** 2)), 0);
export const speed = (f: number) => baseSpeed(f) + burst(f);

const SUB = 8;
const camZArr: number[] = [0];
{
  let z = 0;
  for (let f = 0; f < DUR + 80; f++) {
    for (let s = 0; s < SUB; s++) z -= speed(f + (s + 0.5) / SUB) / SUB;
    camZArr.push(z);
  }
}
export const camZ = (f: number) => {
  const i = Math.max(0, Math.min(camZArr.length - 2, Math.floor(f)));
  const t = f - i;
  return camZArr[i] * (1 - t) + camZArr[i + 1] * t;
};
export const Z_TITLE = camZ(TL.TITLE);
export const Z_END = camZ(DUR - 1) - 1350;

// quanto da aceleração está acontecendo agora (0..1) -> motion blur e tremor
export const burstAmount = (f: number) => Math.min(1, burst(f) / A);

// tremor progressivo: zero com a câmera lenta, cresce com a velocidade
export const shake = (f: number) => {
  const a = Math.pow(burstAmount(f), 1.6);
  if (a < 0.003) return { x: 0, y: 0, r: 0 };
  return {
    x: a * 9 * (Math.sin(f * 2.31) + 0.55 * Math.sin(f * 4.73 + 1.2)),
    y: a * 7 * (Math.sin(f * 2.87 + 0.7) + 0.5 * Math.sin(f * 5.29 + 2.1)),
    r: a * 0.006 * Math.sin(f * 3.11 + 0.4),
  };
};
