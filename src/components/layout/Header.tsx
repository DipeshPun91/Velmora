"use client";
import { useEffect, useState } from "react";

const links = [
  ["showroom", "Showroom"],
  ["race", "0 to 100"],
  ["tunnel", "Wind tunnel"],
  ["stunts", "Stunts"],
  ["films", "Films"],
  ["all", "All seven"],
] as const;

// Leaning parallelogram: top edge shifted right of the bottom edge.
const bar = "[clip-path:polygon(24px_0,100%_0,calc(100%-24px)_100%,0_100%)]";
// Top-left and bottom-right corners cut at an angle.
const cut =
  "[clip-path:polygon(12px_0,100%_0,100%_calc(100%-12px),calc(100%-12px)_100%,0_100%,0_12px)]";

export default function Header() {
  const [active, setActive] = useState("showroom");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let now = "showroom";
      for (const [id] of links) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= innerHeight * 0.4) now = id;
      }
      setActive(now);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("keydown", onKey);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <nav
      aria-label="Main"
      className="fixed left-1/2 top-3 z-20 w-[calc(100%-1.5rem)] max-w-5xl -translate-x-1/2 text-white"
    >
      <div
        className={`flex h-14 items-center gap-6 border-y border-white/10 bg-[#070a12]/75 px-8 shadow-[0_8px_30px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:px-10 ${bar}`}
      >
        <a
          href="#showroom"
          aria-label="Velmora, back to the start"
          className="flex items-center"
        >
          <span className="text-lg font-extrabold italic tracking-[0.14em] text-white sm:text-xl">
            VELMORA
          </span>
        </a>

        <ul className="ml-auto hidden items-center gap-1 lg:flex">
          {links.map(([id, name]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={active === id ? "true" : undefined}
                className="relative block px-3.5 py-2 text-[13px] font-medium tracking-wide text-white/55 transition-colors hover:text-white aria-[current]:text-white
                  after:absolute after:inset-x-3.5 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-white/70 after:transition-transform after:duration-300
                  aria-[current]:after:scale-x-100"
              >
                {name}
              </a>
            </li>
          ))}
        </ul>

        <a
          href="#book"
          className={`ml-auto flex h-9 items-center gap-2 whitespace-nowrap border border-white/15 bg-[#1d68d3]/90 px-5 text-xs font-semibold tracking-wide text-white transition-all duration-300 hover:border-white/40 hover:bg-[#2f7ae8] hover:shadow-[0_0_24px_rgba(77,141,255,0.35)] sm:px-6 sm:text-[13px] lg:ml-2 ${cut}`}
        >
          Book a drive
          <svg
            viewBox="0 0 16 16"
            className="hidden size-3.5 sm:block"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            aria-hidden="true"
          >
            <path d="M3 8h10M9 4l4 4-4 4" />
          </svg>
        </a>

        <button
          className="cursor-pointer border border-white/15 px-3.5 py-1.5 text-[13px] font-medium tracking-wide text-white/80 transition-colors hover:border-white/40 hover:text-white lg:hidden"
          aria-expanded={open}
          aria-controls="menu"
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>

      <div
        id="menu"
        inert={!open}
        data-lenis-prevent
        className={`grid transition-all duration-300 ease-out lg:hidden ${
          open ? "mt-1.5 grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <ul
          className={`min-h-0 overflow-hidden border-y border-white/10 bg-[#070a12]/90 px-8 backdrop-blur-xl sm:px-10 ${bar}`}
        >
          {links.map(([id, name]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                onClick={() => setOpen(false)}
                className="block border-b border-white/5 py-3.5 text-base font-medium tracking-wide text-white/75 transition-colors last:border-b-0 hover:text-white"
              >
                {name}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
