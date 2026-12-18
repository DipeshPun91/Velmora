import { useSyncExternalStore } from "react";

export type Paint = { name: string; color: string };
const P = (name: string, color: string): Paint => ({ name, color });
const white = P("White", "#e9eaea"),
  red = P("Red", "#b30d12"),
  blue = P("Blue", "#0b57b8"),
  green = P("Green", "#4c9a1e"),
  black = P("Black", "#15161a"),
  yellow = P("Yellow", "#f2b400"),
  lime = P("Lime", "#a8d61c");

// Verify these figures against each maker's site before publishing.
export const cars = [
  {
    id: "sf90",
    maker: "Ferrari",
    name: "SF90",
    ps: 1000,
    sec: 2.5,
    top: 340,
    paints: [red, yellow, white, black],
  },
  {
    id: "911",
    maker: "Porsche",
    name: "911 GT3",
    ps: 510,
    sec: 3.4,
    top: 318,
    paints: [white, red, blue, green, black],
  },
  {
    id: "revuelto",
    maker: "Lamborghini",
    name: "Revuelto",
    ps: 1015,
    sec: 2.5,
    top: 350,
    paints: [green, yellow, white, black],
  },
  {
    id: "i8",
    maker: "BMW",
    name: "i8",
    ps: 362,
    sec: 4.4,
    top: 250,
    paints: [white, red, black, blue],
  },
  {
    id: "m2",
    maker: "BMW",
    name: "M2",
    ps: 370,
    sec: 4.5,
    top: 250,
    paints: [blue, white, red, black],
  },
  {
    id: "gt2",
    maker: "Maserati",
    name: "GT3",
    ps: 640,
    sec: 2.8,
    top: 324,
    paints: [lime, white, blue, red, black],
  },
  {
    id: "chiron",
    maker: "Bugatti",
    name: "Chiron",
    ps: 1500,
    sec: 2.3,
    top: 420,
    paints: [blue, white, red, black],
  },
];

let chosen: Record<string, Paint> = Object.fromEntries(
  cars.map((c) => [c.id, c.paints[0]]),
);
const subs = new Set<() => void>();
export const paintStore = {
  get: () => chosen,
  set(id: string, p: Paint) {
    chosen = { ...chosen, [id]: p };
    subs.forEach((f) => f());
  },
  sub(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};
export const usePaints = () =>
  useSyncExternalStore(paintStore.sub, paintStore.get, paintStore.get);
