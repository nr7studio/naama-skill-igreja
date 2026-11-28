import TL from "./timeline.json";
// um take por vez (≈4s), fusão curta entre eles. kind "broll" = imagens do local, mais presentes
export type Take = { src: string; from: number; to: number; rate: number; kind: "bg" | "broll"; mountAt0?: boolean };
export const TAKES: Take[] = [
  { src: "v_hands.mp4", from: 0, to: 120, rate: 0.6, kind: "bg", mountAt0: true },
  { src: "v_crowd.mp4", from: 120, to: 240, rate: 0.75, kind: "bg", mountAt0: true },
  { src: "v_stage.mp4", from: 240, to: 360, rate: 0.75, kind: "bg", mountAt0: true },
  { src: "v_crowd2.mp4", from: 360, to: 480, rate: 0.75, kind: "bg", mountAt0: true },
  { src: "b_city.mp4", from: 480, to: 600, rate: 1, kind: "broll" },
  { src: "b_facade.mp4", from: 600, to: 720, rate: 1, kind: "broll" },
  { src: "v_hands.mp4", from: 720, to: 840, rate: 0.75, kind: "bg" },
  { src: "v_crowd.mp4", from: 840, to: 960, rate: 0.75, kind: "bg" },
  { src: "v_stage.mp4", from: 960, to: 1080, rate: 0.75, kind: "bg" },
  { src: "v_crowd2.mp4", from: 1080, to: TL.COM, rate: 0.75, kind: "bg" },
  // "mais informações": só o texto, sem vídeo
  { src: "v_hands.mp4", from: TL.CTA - 4, to: TL.CTA + 116, rate: 0.75, kind: "bg" },
  { src: "v_crowd.mp4", from: TL.CTA + 116, to: TL.END + 10, rate: 0.75, kind: "bg" },
];
export const SPEAKERS = [
  { id: "fred", vc: -140, video: "sp_fred.mp4", vertical: false, top: "n1a", bottom: "n1c", from: TL.COM, to: TL.SP1, people: [{ tex: "t/p_fred.png", w: 1177, h: 1133, x: 0, dz: 0, k: 1.0 }] },
  { id: "jeff", vc: 8, vbg: { x: 0, y: -120, mx: 0.5, crop: [0.05, 0.36, 0.78, 0.62], w: 2200, h: 3107 }, video: "sp_jeff.mp4", vertical: true, top: "n2a", bottom: "n2c", from: TL.SP1, to: TL.SP2, people: [{ tex: "t/p_jeff.png", w: 985, h: 1073, x: 0, dz: 0, k: 0.95 }] },
  { id: "wand", vc: -7, video: "sp_wand.mp4", vertical: false, bg: { x: 0, y: 150, mx: 0.5, crop: [0.52, 0.0, 0.44, 1.0], w: 2400, h: 3070 }, top: "n3a", bottom: "n3c", from: TL.SP2, to: TL.SP3, people: [{ tex: "t/p_wand.png", w: 858, h: 1288, x: 0, dz: 0, k: 1.0 }] },
  {
    id: "vine",
    vc: 37,
    video: "sp_vine.mp4",
    vertical: false,
    top: "n4a",
    bottom: "n4c",
    from: TL.SP3,
    to: TL.SP4,
    people: [
      { tex: "t/p_vineA.png", w: 469, h: 896, x: -170, dz: 0, k: 1.0 },
      { tex: "t/p_vineB.png", w: 515, h: 698, x: 330, dz: -140, k: 0.92 },
    ],
  },
];
