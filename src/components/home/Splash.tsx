"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { cars } from "@/lib/cars";
import { fetchCar } from "@/lib/loadCar";
import { boot } from "@/lib/boot";

const MIN_MS = 2600; // long enough for the logo to appear
const MAX_MS = 12000; // never trap a slow connection behind the splash
const SLATS = 6;
let started = false;

// Only transform and opacity move, so the animation stays smooth while 3D is being prepared.
const css = `
@keyframes vl-in { from { transform: translateX(-101%) } to { transform: none } }
@keyframes vl-counter { from { transform: translateX(101%) } to { transform: none } }
@keyframes vl-rise { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .vl-anim { animation: none !important } }
`;

export default function Splash() {
  const [loaded, setLoaded] = useState(0);
  const [out, setOut] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (started) return; // React runs effects twice in development
    started = true;
    document.documentElement.style.overflow = "hidden";
    const begin = performance.now();
    let count = 0;
    const each = () => setLoaded(++count);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const urls = cars.map((c) => `/cars/${c.id}.glb`);
    // Hall sends this after it has drawn its hidden first frame
    const hall = new Promise((r) =>
      addEventListener("velmora:hall-ready", r, { once: true }),
    );

    urls.forEach((u) => fetch(u).catch(() => {})); // downloads run side by side, decoding does not

    const all = (async () => {
      for (const u of urls) {
        await fetchCar(u).then(each, each);
        await wait(80);
      }
      await hall;
      await wait(200); // let the browser settle before anything moves
    })();

    Promise.race([all, wait(MAX_MS)])
      .then(() => wait(Math.max(0, MIN_MS - (performance.now() - begin))))
      .then(() => {
        setOut(true);
        setTimeout(() => boot.reveal(), 500); // cars roll in as the shutters open
        setTimeout(() => {
          setGone(true);
          document.documentElement.style.overflow = "";
        }, 1300);
      });
  }, []);

  if (gone) return null;

  return (
    <div
      role="status"
      aria-label="Loading Velmora"
      className="fixed inset-0 z-100 overflow-hidden text-white"
    >
      <style>{css}</style>

      {/* Shutters that lift one after another */}
      <div aria-hidden="true" className="absolute inset-0 flex">
        {Array.from({ length: SLATS }, (_, i) => (
          <span
            key={i}
            className={`h-full flex-1 bg-[#05070d] outline outline-[#05070d] transition-transform duration-800 ease-[cubic-bezier(0.76,0,0.24,1)] ${
              out ? "translate-y-[-101%]" : ""
            }`}
            style={{ transitionDelay: `${i * 70}ms` }}
          />
        ))}
      </div>

      <div
        className={`absolute inset-0 grid place-content-center justify-items-center gap-10 transition-[opacity,transform] duration-400 ${
          out ? "-translate-y-6 opacity-0" : ""
        }`}
      >
        {/* Logo: revealed left to right */}
        <div className="relative w-[min(420px,76vw)] overflow-hidden">
          <div
            className="vl-anim"
            style={{ animation: "vl-in 1.3s cubic-bezier(0.65,0,0.35,1) both" }}
          >
            <div
              className="vl-anim"
              style={{
                animation: "vl-counter 1.3s cubic-bezier(0.65,0,0.35,1) both",
              }}
            >
              <Image
                src="/velmora-logo.svg"
                alt="Velmora"
                width={420}
                height={156}
                priority
                unoptimized
                className="block h-auto w-full"
              />
            </div>
          </div>
        </div>

        {/* One bar per car */}
        <div
          className="vl-anim grid justify-items-center gap-3"
          style={{ animation: "vl-rise 0.6s ease-out 0.5s both" }}
        >
          <div className="flex gap-1.5">
            {cars.map((c, i) => (
              <span
                key={c.id}
                className="relative h-1.5 w-[min(38px,8vw)] skew-x-[-30deg] overflow-hidden bg-white/12"
              >
                <i
                  className={`absolute inset-0 origin-left transition-transform duration-500 ${
                    i === cars.length - 1 ? "bg-[#e4482b]" : "bg-[#4d8dff]"
                  } ${i < loaded ? "scale-x-100" : "scale-x-0"}`}
                />
              </span>
            ))}
          </div>
          <p className="m-0 text-[0.8rem] font-medium text-white/60 [font-variant-numeric:tabular-nums]">
            {loaded < cars.length
              ? `Bringing in car ${loaded + 1} of ${cars.length}`
              : "Opening the showroom"}
          </p>
        </div>
      </div>
    </div>
  );
}
