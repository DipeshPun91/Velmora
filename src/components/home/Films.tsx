"use client";
import { useEffect, useRef, useState } from "react";

const mixkit = {
  by: "Mixkit",
  url: "https://mixkit.co/free-stock-video/",
  licence: "Free licence",
  licenceUrl: "https://mixkit.co/license/#videoFree",
};
const films = [
  {
    title: "Cold start",
    line: "A hand on the wheel before the engine wakes.",
    tone: "#1c1d22",
    ...mixkit,
  },
  {
    title: "Wheels",
    line: "Rubber and alloy, up close.",
    tone: "#22252b",
    ...mixkit,
  },
  {
    title: "Tunnel",
    line: "Out of the dark and into daylight, a few lengths behind the car in front.",
    tone: "#0e1815",
    ...mixkit,
  },
  {
    title: "Rolling",
    line: "The road seen from beside the tyre.",
    tone: "#221e10",
    ...mixkit,
  },
  {
    title: "Night road",
    line: "Tail lights into the dusk.",
    tone: "#10162e",
    ...mixkit,
  },
  {
    title: "Behind the wheel",
    line: "Hands busy, eyes ahead.",
    tone: "#2b2b2f",
    ...mixkit,
  },
  {
    title: "Redline",
    line: "Everything the engine has.",
    tone: "#3a0f0b",
    ...mixkit,
  },
];

const N = films.length;
const R = 100;
const HUB = 33;

const rad = (deg: number) => (deg * Math.PI) / 180;
const round = (n: number) => Number(n.toFixed(3));
const pt = (a: number, r: number): [number, number] => [
  round(100 + r * Math.cos(a)),
  round(100 - r * Math.sin(a)),
];
const pct = (a: number, r: number): [number, number] => [
  round(50 + 50 * (r / R) * Math.cos(a)),
  round(100 - 100 * (r / R) * Math.sin(a)),
];
const arc = (from: number, to: number, r: number, sweep: 0 | 1) =>
  `A ${r} ${r} 0 0 ${sweep} ${pt(to, r).join(" ")}`;

const ticks = Array.from({ length: 61 }, (_, i) => {
  const deg = 180 - i * 3;
  const big = i % 5 === 0;
  const a = rad(deg);
  const [x1, y1] = pt(a, R + 2.4);
  const [x2, y2] = pt(a, R + (big ? 6.4 : 4.4));
  return { x1, y1, x2, y2, big, red: deg <= 36 };
});

export default function Films() {
  const root = useRef<HTMLElement>(null);
  const dial = useRef<HTMLDivElement>(null);
  const wedges = useRef<(HTMLDivElement | null)[]>([]);
  const outlines = useRef<(SVGPathElement | null)[]>([]);
  const needle = useRef<SVGGElement>(null);
  const rpm = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  const jump = (i: number) => {
    const el = root.current!;
    const top = el.getBoundingClientRect().top + scrollY;
    scrollTo({
      top:
        top +
        (Math.max(0, Math.min(N - 1, i)) / (N - 1)) *
          (el.offsetHeight - innerHeight),
      behavior: "smooth",
    });
  };

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (calm) queueMicrotask(() => setPaused(true));

    let frame = 0,
      last = performance.now(),
      n = 0,
      v = 0,
      was = 0;

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const box = root.current!.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      const goal =
        Math.max(0, Math.min(1, -box.top / (box.height - innerHeight))) *
        (N - 1);
      if (calm) n = goal;
      else {
        v += ((goal - n) * 140 - v * 15) * dt;
        n += v * dt;
      }

      const weight = films.map(
        (_, i) => 1 + 2.5 * Math.max(0, 1 - Math.abs(i - n)),
      );
      const total = weight.reduce((a, b) => a + b, 0);
      const mids: number[] = [];
      let angle = Math.PI;
      weight.forEach((w, i) => {
        const size = (w / total) * Math.PI;
        const next = angle - size;
        const mid = angle - size / 2;
        mids.push(mid);
        const near = Math.max(0, 1 - Math.abs(i - n));
        const edge = size - 0.012;
        const el = wedges.current[i];
        if (el) {
          const outer = Array.from({ length: 10 }, (_, k) =>
            pct(angle - edge * (k / 9), R),
          );
          const inner = Array.from({ length: 10 }, (_, k) =>
            pct(angle - edge * (k / 9), HUB + 1),
          ).reverse();
          el.style.clipPath = `polygon(${[...outer, ...inner]
            .map(([x, y]) => `${x.toFixed(2)}% ${y.toFixed(2)}%`)
            .join(",")})`;
          const [, video, shade, label] =
            el.children as unknown as HTMLElement[];
          const [vx, vy] = pct(mid, 0.66 * R);
          const [lx, ly] = pct(mid, 0.935 * R);
          video.style.left = `${vx}%`;
          video.style.top = `${vy}%`;
          label.style.left = `${lx}%`;
          label.style.top = `${ly}%`;
          label.style.setProperty("--s", (1 + 0.95 * near).toFixed(2));
          shade.style.opacity = (0.62 * (1 - near)).toFixed(2);
        }
        outlines.current[i]?.setAttribute(
          "d",
          `M ${pt(angle, R).join(" ")} ${arc(angle, angle - size, R, 1)} L ${pt(angle - size, HUB).join(" ")} ${arc(angle - size, angle, HUB, 0)} Z`,
        );
        angle = next;
      });

      const c = Math.max(0, Math.min(N - 1, n));
      const a = Math.floor(c);
      const b = Math.min(a + 1, N - 1);
      const f = c - a;
      const pointer = mids[a] * (1 - f) + mids[b] * f;
      needle.current?.setAttribute(
        "transform",
        `rotate(${90 - (pointer * 180) / Math.PI} 100 100)`,
      );
      if (rpm.current)
        rpm.current.textContent = (
          Math.round(((c + 1) * 1000) / 50) * 50
        ).toLocaleString("en-US");

      if (dial.current) {
        const narrow = innerWidth <= 700;
        dial.current.style.translate = narrow
          ? `${-50 - Math.cos(pointer) * 33}% 0`
          : "";
      }

      const now_ = Math.max(0, Math.min(N - 1, Math.round(n)));
      if (now_ !== was) {
        was = now_;
        setActive(now_);
      }
    };

    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let visible = false;
    const sync = () =>
      root.current!.querySelectorAll("video").forEach((video, i) => {
        if (i === active && visible && !paused) video.play().catch(() => {});
        else video.pause();
      });
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      sync();
    });
    seen.observe(root.current!);
    sync();
    const key = (e: KeyboardEvent) => {
      if (!visible) return;
      if (e.key === "ArrowRight") jump(active + 1);
      if (e.key === "ArrowLeft") jump(active - 1);
    };
    addEventListener("keydown", key);
    return () => {
      seen.disconnect();
      removeEventListener("keydown", key);
    };
  }, [active, paused]);

  const large = () => {
    const video = wedges.current[active]?.querySelector("video") as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (!video) return;
    if (video.requestFullscreen) video.requestFullscreen().catch(() => {});
    else video.webkitEnterFullscreen?.();
  };

  const swipe = useRef(0);
  const film = films[active];

  return (
    <section
      id="films"
      ref={root}
      aria-label="Idle to redline: seven short films"
      className="h-[500vh] bg-[#07080b] text-white"
    >
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="absolute left-(--edge) top-22 z-3 max-w-[28ch] max-[700px]:top-21 max-[700px]:max-w-[24ch]">
          <h3 className="m-0 text-[clamp(3rem,6.6vw,7rem)] leading-[0.95] font-extrabold tracking-[-0.02em] font-stretch-125% max-[700px]:text-[3rem]">
            {film.title}
          </h3>
          <p className="mt-5.5 text-[1.08rem] leading-[1.45] max-[700px]:mt-2.5 max-[700px]:text-[0.9rem]">
            {film.line}
          </p>
        </div>

        <p className="absolute right-(--edge) top-25 z-3 m-0 text-right text-[0.85rem] leading-normal max-[700px]:bottom-2 max-[700px]:left-(--edge) max-[700px]:right-auto max-[700px]:top-auto max-[700px]:text-left max-[700px]:text-[0.72rem] max-[700px]:opacity-70">
          Film from{" "}
          <a
            href={film.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-inherit underline-offset-3"
          >
            {film.by}
          </a>
          <br />
          <a
            href={film.licenceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-inherit underline-offset-3"
          >
            {film.licence}
          </a>
        </p>

        <div
          ref={dial}
          className="absolute bottom-[-0.6%] left-1/2 aspect-2/1 w-[min(96vw,168svh)] -translate-x-1/2 touch-pan-y @container max-[700px]:bottom-[-1%] max-[700px]:w-[215vw]"
          onPointerDown={(e) => {
            swipe.current = e.clientX;
          }}
          onPointerUp={(e) => {
            const dx = e.clientX - swipe.current;
            if (e.pointerType === "touch" && Math.abs(dx) > 50)
              jump(active + (dx < 0 ? 1 : -1));
          }}
        >
          {films.map((f, i) => (
            <div
              key={f.title}
              role="button"
              tabIndex={0}
              aria-label={`Film ${i + 1}: ${f.title}`}
              className="absolute inset-0 cursor-pointer focus-visible:outline-none"
              style={{ "--tone": f.tone } as React.CSSProperties}
              ref={(el) => {
                wedges.current[i] = el;
              }}
              onClick={() => jump(i)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  jump(i);
                }
              }}
            >
              <span className="absolute inset-0 bg-(--tone)" />
              <video
                src={`/films/${i + 1}.mp4`}
                muted
                loop
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  e.currentTarget.currentTime = 0.1;
                }}
                className="absolute h-[86%] w-[64%] -translate-x-1/2 -translate-y-1/2 object-cover"
              />
              <span className="pointer-events-none absolute inset-0 bg-[#07080b] opacity-0" />
              <b
                className={`absolute -translate-x-1/2 -translate-y-1/2 font-extrabold text-[#a4abbb] text-[calc(2.1cqw*var(--s,1))] [text-shadow:0_0_10px_#000a] max-[700px]:text-[calc(2.6cqw*var(--s,1))] font-stretch-125% ${
                  i === active ? "text-white" : ""
                } ${i === N - 1 ? "text-[#e4482b]" : ""}`}
              >
                {i + 1}
              </b>
            </div>
          ))}

          <svg
            className="pointer-events-none absolute left-[-6%] top-[-12%] h-[112%] w-[112%] overflow-visible"
            viewBox="-12 -12 224 112"
            aria-hidden="true"
          >
            {ticks.map((t, i) => (
              <line
                key={i}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke={t.red ? "#e4482b" : t.big ? "#ffffff" : "#ffffff80"}
                strokeWidth={t.big ? 0.4 : 0.28}
              />
            ))}
            <path
              d={`M 0 100 A ${R} ${R} 0 0 1 200 100`}
              className="fill-none stroke-[#ffffff26] stroke-[0.28] [stroke-linejoin:round]"
            />
            {films.map((_, i) => (
              <path
                key={i}
                ref={(el) => {
                  outlines.current[i] = el;
                }}
                className="fill-none stroke-[#ffffff30] stroke-[0.28] [stroke-linejoin:round]"
              />
            ))}
            <path
              d={`M ${100 - HUB} 100 A ${HUB} ${HUB} 0 0 1 ${100 + HUB} 100`}
              className="fill-none stroke-[#ffffff26] stroke-[0.28] [stroke-linejoin:round]"
            />
            <g
              ref={needle}
              className="[&_line]:stroke-[#ff6a3d] [&_line]:stroke-1 [&_line]:[stroke-linecap:round]"
            >
              <line x1="100" y1={100 - R - 0.5} x2="100" y2={100 - R - 7} />
              <line x1="100" y1={100 - HUB - 0.5} x2="100" y2={100 - HUB - 7} />
            </g>
          </svg>

          <div
            className="absolute bottom-0 left-[32.5%] right-[32.5%] flex h-[35%] flex-col items-center justify-end gap-[0.4cqw] border-t border-[#ffffff2e] bg-[#07080b] pb-[2.6cqw] whitespace-nowrap max-[700px]:left-[29%] max-[700px]:right-[29%] max-[700px]:h-[40%]"
            style={{ borderRadius: "50% 50% 0 0 / 100% 100% 0 0" }}
          >
            <strong
              ref={rpm}
              className="text-[5.6cqw] leading-none font-extrabold [font-variant-numeric:tabular-nums] font-stretch-125% max-[700px]:text-[6.4cqw]"
            >
              1,000
            </strong>
            <span className="text-[1.15cqw] text-[#c9cedb] max-[700px]:text-[1.6cqw]">
              r/min
            </span>
            <div className="mt-[1.4cqw] flex items-center gap-[1.4cqw] max-[700px]:gap-3">
              <button
                onClick={large}
                className="cursor-pointer border-0 bg-white px-[2.2cqw] py-[0.9cqw] text-[max(0.78rem,1.05cqw)] font-semibold text-[#07080b] max-[700px]:px-3.5 max-[700px]:py-2 max-[700px]:text-[0.78rem]"
              >
                Watch it large
              </button>
              <button
                onClick={() => setPaused(!paused)}
                className="cursor-pointer border-0 bg-transparent text-[max(0.78rem,1.05cqw)] font-semibold text-white max-[700px]:text-[0.78rem]"
              >
                {paused ? "Play" : "Pause"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
