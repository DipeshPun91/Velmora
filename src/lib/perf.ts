// Call these in the browser only.
export const weak = () =>
  matchMedia("(pointer: coarse)").matches || innerWidth < 800;
export const dpr = () => Math.min(devicePixelRatio, weak() ? 1 : 1.25);
