"use client";
import { useEffect, useState } from "react";
import { cars } from "@/lib/cars";
import { fetchCar } from "@/lib/loadCar";
import { boot } from "@/lib/boot";

const MIN_MS = 2600; // long enough for the logo to draw
const MAX_MS = 12000; // never trap a slow connection behind the splash
let started = false;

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

    urls.forEach((u) => fetch(u).catch(() => {})); // downloads run side by side, decoding does not

    const all = (async () => {
      for (const u of urls) {
        await fetchCar(u).then(each, each);
        await wait(80);
      }
      await wait(500); // lets the hall build and draw its first hidden frame
    })();

    Promise.race([all, wait(MAX_MS)])
      .then(() => wait(Math.max(0, MIN_MS - (performance.now() - begin))))
      .then(() => {
        setOut(true);
        setTimeout(() => boot.reveal(), 250); // the first car starts rolling in as the cover lifts
        setTimeout(() => {
          setGone(true);
          document.documentElement.style.overflow = "";
        }, 900);
      });
  }, []);

  if (gone) return null;

  const progress = Math.max(0.08, loaded / cars.length);

  return (
    <div
      role="status"
      aria-label="Loading Velmora"
      className={`fixed inset-0 z-100 grid place-items-center overflow-hidden bg-[#05070d] text-white transition-transform duration-850 ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity motion-reduce:duration-300 ${
        out
          ? "-translate-y-full motion-reduce:translate-y-0 motion-reduce:opacity-0"
          : ""
      }`}
    >
      <div
        className={`grid justify-items-center gap-6.5 transition-[transform,opacity] duration-850 ease-[cubic-bezier(0.76,0,0.24,1)] will-change-transform motion-reduce:transition-opacity motion-reduce:duration-300 ${
          out ? "translate-y-[40vh] opacity-0 motion-reduce:translate-y-0" : ""
        }`}
      >
        {/* Logo mark — one clean wipe from the left, clipped to its own box */}
        <div className="w-[min(300px,64vw)] overflow-hidden">
          <div
            className="will-change-transform motion-reduce:animate-none"
            style={{
              animation:
                "splash-wipe 1.3s cubic-bezier(0.65,0,0.35,1) 0.2s both",
            }}
          >
            <svg
              viewBox="0 0 100 24"
              aria-hidden="true"
              className="block w-full fill-none stroke-white stroke-[2.4] [stroke-linecap:round] [stroke-linejoin:round]"
            >
              <path d="M4 22C6 12 18 12 30 10 45 0 62 0 76 10c12 2 20 5 20 12" />
            </svg>
          </div>
        </div>

        {/* Wordmark — letters rise in sequence */}
        <div
          aria-hidden="true"
          className="mr-[-0.14em] flex text-[clamp(2rem,9vw,3.4rem)] font-extrabold italic tracking-[0.14em] font-stretch-125%"
        >
          {"VELMORA".split("").map((ch, i) => (
            <span
              key={i}
              className="inline-block opacity-0 will-change-transform motion-reduce:animate-none motion-reduce:transform-none motion-reduce:opacity-100"
              style={
                {
                  "--i": i,
                  animation: `splash-rise 0.8s cubic-bezier(0.22,1,0.36,1) ${
                    1 + i * 0.07
                  }s forwards`,
                } as React.CSSProperties
              }
            >
              {ch}
            </span>
          ))}
        </div>
      </div>

      {/* Progress bar */}
      <div className="absolute bottom-[max(48px,9vh)] left-1/2 h-0.5 w-[min(220px,50vw)] -translate-x-1/2 overflow-hidden bg-white/13">
        <i
          className="block h-full origin-left bg-[#4d8dff] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </div>
  );
}
