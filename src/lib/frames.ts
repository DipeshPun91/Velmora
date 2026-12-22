import { dpr, weak } from "@/lib/perf";

// Cap sharpness: a retina screen otherwise fills up to 4x the pixels
export const ratio = (max = 1.25) => Math.min(dpr(), weak() ? 1 : max);

// Returns true only when the value differs from the last call
export function changes() {
  let last = "";
  return (key: string) => {
    if (key === last) return false;
    last = key;
    return true;
  };
}
