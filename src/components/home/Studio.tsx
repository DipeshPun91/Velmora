"use client";
import { useEffect, useState, type RefObject } from "react";
import { cars, paintStore, usePaints } from "@/lib/cars";
import type { View } from "@/lib/view";

const angles: Record<string, [number, number]> = {
  "Three quarter": [0.7, 0.2],
  Front: [0, 0.12],
  Side: [Math.PI / 2, 0.1],
  Rear: [Math.PI, 0.18],
  Top: [Math.PI / 2, 1.5],
};

type Props = {
  view: RefObject<View>;
  update: (patch: Partial<View>) => void;
  index: number;
  onGo: (i: number) => void;
  onClose: () => void;
};

const btn =
  "cursor-pointer border-2 border-transparent bg-[#1b1d24] px-3.5 py-2.5 font-[inherit] text-[0.85rem] text-white transition-colors hover:bg-[#242733] aria-pressed:bg-white aria-pressed:text-black";

export default function Studio({ view, update, index, onGo, onClose }: Props) {
  const car = cars[index];
  const paint = usePaints()[car.id];
  const [angle, setAngle] = useState("Three quarter");
  const [wall, setWall] = useState(() => view.current.wall);
  const [lights, setLights] = useState(() => view.current.lights);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);

  const look = (name: string) => {
    const [yaw, pitch] = angles[name];
    update({ yaw, pitch });
    setAngle(name);
  };

  return (
    <>
      <button
        className="absolute left-(--edge) top-20 z-6 cursor-pointer border-2 border-transparent bg-[#1b1d24] px-3.5 py-2.5 font-[inherit] text-[0.85rem] text-white transition-colors hover:bg-[#242733]"
        onClick={onClose}
      >
        ← Back to the hall
      </button>

      <div className="absolute bottom-6 left-(--edge) z-6 flex flex-wrap max-[800px]:bottom-[calc(45%+8px)]">
        {Object.keys(angles).map((a) => (
          <button
            key={a}
            aria-pressed={a === angle}
            onClick={() => look(a)}
            className={btn}
          >
            {a}
          </button>
        ))}
      </div>

      <aside
        data-lenis-prevent
        className="absolute inset-y-0 right-0 z-6 flex w-85 flex-col gap-3.5 overflow-y-auto bg-[#07080b]/90 p-6 pt-20 max-[800px]:inset-x-0 max-[800px]:bottom-0 max-[800px]:top-auto max-[800px]:h-[45%] max-[800px]:w-auto max-[800px]:p-4"
      >
        <h3 className="text-[2rem] leading-[1.05] font-stretch-125%">
          {car.maker} {car.name}
        </h3>

        <p>
          Paint <b>{paint.name}</b>
        </p>

        <div className="flex flex-wrap gap-1.5">
          {car.paints.map((p) => (
            <button
              key={p.name}
              aria-label={p.name}
              aria-pressed={p === paint}
              style={{ background: p.color }}
              onClick={() => paintStore.set(car.id, p)}
              className="h-10 w-11 cursor-pointer border-2 border-transparent p-0 aria-pressed:border-white"
            />
          ))}
        </div>

        <p>Light wall</p>
        <div className="flex flex-wrap gap-1.5">
          {["To match", "White", "Stripes"].map((w) => (
            <button
              key={w}
              aria-pressed={w === wall}
              onClick={() => {
                update({ wall: w });
                setWall(w);
              }}
              className={btn}
            >
              {w}
            </button>
          ))}
        </div>

        <button
          aria-pressed={lights}
          onClick={() => {
            const next = !lights;
            update({ lights: next });
            setLights(next);
          }}
          className={btn}
        >
          Headlights {lights ? "on" : "off"}
        </button>

        <dl className="grid grid-cols-[1fr_auto] gap-2">
          <dt>Power</dt>
          <dd className="text-right font-bold">{car.ps} PS</dd>
          <dt>0 to 100</dt>
          <dd className="text-right font-bold">{car.sec} s</dd>
          <dt>Top speed</dt>
          <dd className="text-right font-bold">{car.top} km/h</dd>
        </dl>

        <div className="mt-auto flex flex-wrap gap-1.5">
          <button
            onClick={() => onGo((index + cars.length - 1) % cars.length)}
            className={`${btn} flex-1`}
          >
            Previous
          </button>
          <button
            onClick={() => onGo((index + 1) % cars.length)}
            className={`${btn} flex-1`}
          >
            Next car
          </button>
        </div>
      </aside>
    </>
  );
}
