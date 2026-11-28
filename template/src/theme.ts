import { Easing, staticFile } from "remotion";

export const FPS = 30;
export const BPM = 112.35;
export const FPB = (FPS * 60) / BPM; // ~16.02 frames por batida

// Cores amostradas dos flyers + gradient map do PSD
export const C = {
  ink: "#0A1A26",
  deepBlue: "#1C3F68",
  deepTeal: "#245B75",
  teal: "#00758F",
  tealMid: "#008D9E",
  aqua: "#00A89A",
  aquaLight: "#00B2A6",
  gmDark: "#28282D",
  gmMid: "#199BB5",
  gmLight: "#78DCDC",
  cyanHot: "#3FE6F2",
  white: "#FFFFFF",
};

export const ease = {
  out: Easing.bezier(0.16, 1, 0.3, 1),
  softOut: Easing.bezier(0.22, 1, 0.36, 1),
  inOut: Easing.bezier(0.83, 0, 0.17, 1),
  sine: Easing.bezier(0.45, 0, 0.55, 1),
  in: Easing.bezier(0.7, 0, 0.84, 0),
  inStrong: Easing.bezier(0.6, 0, 0.9, 0.2),
};

export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

// No player web os assets ficam em ./assets/, no render em public/
export const asset = (n: string) => {
  if (typeof window !== "undefined" && (window as any).__ASSET_BASE__) {
    return (window as any).__ASSET_BASE__ + n;
  }
  return staticFile(n);
};
