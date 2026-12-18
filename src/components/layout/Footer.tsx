"use client";
import { useState } from "react";
import { cars } from "@/lib/cars";
import { credits } from "@/lib/credits";

export default function Footer() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <footer
      id="end"
      className="relative flex min-h-svh flex-col overflow-hidden bg-[#05070d] px-(--edge) pb-10 pt-[clamp(40px,7vw,96px)] text-white"
    >
      {/* Top: Velmora watermark */}
      <p
        aria-label="Velmora"
        className="pointer-events-none select-none whitespace-nowrap font-black leading-[0.82] tracking-[-0.02em] text-white/6 font-stretch:125% text-[clamp(3rem,18.5vw,22rem)]"
      >
        VELMORA
      </p>

      {/* Spacer so the headline + buttons settle just above the bottom */}
      <div className="flex-1" />

      {/* Headline + actions, just above the bottom strip */}
      <div className="flex flex-wrap items-end justify-between gap-6">
        <h2 className="max-w-none text-[clamp(2.25rem,5vw,4.5rem)] font-bold leading-[0.95] tracking-tight font-stretch:125%">
          {selected
            ? `${cars.findIndex((c) => c.id === selected) + 1} of 7 down`
            : "All seven down"}
        </h2>

        <div className="flex gap-2">
          <button
            onClick={() => setSelected(null)}
            className="cursor-pointer border border-white/25 bg-transparent px-5 py-2.5 text-sm font-medium text-white transition-colors hover:border-white/60 hover:bg-white hover:text-[#05070d]"
          >
            Stand them up
          </button>
          <button
            onClick={() => scrollTo({ top: 0, behavior: "smooth" })}
            className="cursor-pointer border border-white bg-white px-5 py-2.5 text-sm font-medium text-[#05070d] transition-colors hover:bg-white/85"
          >
            Back to the top
          </button>
        </div>
      </div>

      {/* Bottom: car strip + disclaimer */}
      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_280px] lg:gap-16">
        <div>
          <p className="text-sm font-medium text-white/80">
            Pick a car to drive
          </p>

          <ul className="mt-4 grid list-none grid-cols-2 gap-x-4 gap-y-8 p-0 sm:grid-cols-4 lg:grid-cols-7">
            {cars.map((car) => {
              const isActive = selected === car.id;
              const credit = credits.find((c) => c.id === car.id);
              return (
                <li key={car.id}>
                  <button
                    onClick={() => setSelected(car.id)}
                    className="group block w-full cursor-pointer text-left"
                    aria-pressed={isActive}
                  >
                    <span
                      className={`block h-0.5 w-full transition-colors ${
                        isActive
                          ? "bg-[#a8d61c]"
                          : "bg-white/20 group-hover:bg-white/40"
                      }`}
                    />

                    <span className="mt-3 block text-lg font-bold leading-none tracking-tight font-stretch:125%">
                      {car.name}
                    </span>

                    <span className="mt-2 block text-[11px] leading-snug text-white/45">
                      Model by
                      <br />
                      <a
                        href={credit?.authorUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-white/75 underline decoration-white/20 underline-offset-[3px] transition-colors hover:text-white hover:decoration-white/70"
                      >
                        {credit?.author ?? car.maker}
                      </a>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="text-[13px] leading-relaxed text-white/55">
          <p>
            The i8 and the M2 were shared on Sketchfab under CC BY 4.0. The
            other five were generated with Tripo. All seven were simplified,
            rescaled and given new paint for this site.
          </p>
          <p className="mt-4">
            Velmora is an unofficial design concept made for a portfolio. It is
            not connected to or approved by any car maker. The names and badges
            belong to the companies that make the cars. Figures are those
            published for each car when new; check with the maker before relying
            on them.
          </p>
        </div>
      </div>
    </footer>
  );
}
