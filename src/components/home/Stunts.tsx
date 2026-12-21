"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";

// Credits match the 8 photos in order.
const items = [
  {
    title: "Drift",
    line: "Tail out, front wheels pointing the other way.",
    car: "BMW M4",
    by: "",
    tone: "#8a4a12",
    light: "#ffb36b",
    image: "/images/drift.jpg",
  },
  {
    title: "Burnout",
    line: "Front brakes held, rear tyres let go.",
    car: "BMW M4",
    by: "",
    tone: "#3d2f8f",
    light: "#b39cff",
    image: "/images/burnout.jpg",
  },
  {
    title: "Tandem",
    line: "Two cars in one slide, a door apart.",
    car: "BMW M4 and Nissan 350Z",
    by: "",
    tone: "#14507a",
    light: "#58b7ee",
    image: "/images/tandem.jpg",
  },
  {
    title: "Donut",
    line: "Round and round on one spot.",
    car: "Mercedes-AMG GT",
    by: "",
    tone: "#7a1f2b",
    light: "#ff6b7d",
    image: "/images/donut.jpg",
  },
  {
    title: "Mountain road",
    line: "Smoke all the way round the bend.",
    car: "BMW Z4",
    by: "",
    tone: "#1d4f6b",
    light: "#8ad8f2",
    image: "/images/mountain-road.jpg",
  },
  {
    title: "Handbrake turn",
    line: "Pull the lever and swap ends.",
    car: "BMW M4",
    by: "",
    tone: "#2a2f78",
    light: "#8f9cff",
    image: "/images/handbrake-turn.jpg",
  },
  {
    title: "Launch",
    line: "All the grip, all at once.",
    car: "Ford Mustang",
    by: "",
    tone: "#7a5a14",
    light: "#ffd66b",
    image: "/images/launch.jpg",
  },
  {
    title: "Countersteer",
    line: "Front wheels look where the car wants to go.",
    car: "BMW M3",
    by: "",
    tone: "#1f5c3a",
    light: "#78e0a2",
    image: "/images/countersteer.jpg",
  },
].map((c, i) => ({
  ...c,
  n: i + 1,
  credit: c.by ? `${c.car}. Photo by ${c.by}` : `${c.car}. Photo: add credit`,
}));

const N = items.length;
const wrap = (d: number) => ((((d + N / 2) % N) + N) % N) - N / 2;
const SWOOSH = "M4 22C6 12 18 12 30 10 45 0 62 0 76 10c12 2 20 5 20 12";
const PHRASE = "STAY ON THE THROTTLE ››› TURN IN ››› KICK THE TAIL OUT ››› ";

// The road is one gentle wave. Cards ride it, so they use the same function.
const roadY = (x: number, W: number, H: number) =>
  H * 0.8 + H * 0.06 * Math.sin((x / W) * Math.PI * 2.2 + 0.6);
const roadSlope = (x: number, W: number, H: number) =>
  H * 0.06 * Math.cos((x / W) * Math.PI * 2.2 + 0.6) * ((Math.PI * 2.2) / W);

const Arrow = ({ flip }: { flip?: boolean }) => (
  <svg
    viewBox="0 0 20 20"
    aria-hidden="true"
    className={`size-5 fill-none stroke-current stroke-2 ${
      flip ? "scale-x-[-1]" : ""
    }`}
  >
    <path d="M3 10h14M11 4l6 6-6 6" />
  </svg>
);

function Face({
  item,
  priority = false,
}: {
  item: (typeof items)[number];
  priority?: boolean;
}) {
  return (
    <div
      className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_75%_18%,var(--tone-light),var(--tone)_55%,#0b0d14)] shadow-[0_24px_40px_#0008] after:pointer-events-none after:absolute after:inset-0 after:z-10 after:bg-[linear-gradient(#0000_38%,#000d)]"
      style={
        {
          "--tone": item.tone,
          "--tone-light": item.light,
        } as React.CSSProperties
      }
    >
      <svg
        viewBox="0 0 100 24"
        aria-hidden="true"
        className="pointer-events-none absolute left-[8%] top-[22%] z-10 w-[84%] fill-none stroke-white stroke-[1.6] stroke-linecap-round opacity-35"
      >
        <path d={SWOOSH} />
      </svg>
      <Image
        src={item.image}
        alt=""
        fill
        priority={priority}
        sizes="(max-width: 800px) 70vw, 340px"
        draggable={false}
        className="pointer-events-none object-cover"
      />
    </div>
  );
}

export default function Stunts() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const road = useRef<SVGSVGElement>(null);
  const phrase = useRef<SVGTextPathElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const live = useRef({
    pos: 0,
    target: 0,
    drag: false,
    x: 0,
    from: 0,
    lastX: 0,
    lastT: 0,
    fling: 0,
    visible: false,
  });
  const [middle, setMiddle] = useState(0);
  const [view, setView] = useState<number | null>(null);
  const [size, setSize] = useState({ W: 0, H: 0 });

  const gapOf = () => Math.min(440, innerWidth * 0.78);
  const step = (n: number) => {
    live.current.target = Math.round(live.current.target) + n;
  };

  useEffect(() => {
    const watch = new ResizeObserver(() =>
      setSize({
        W: track.current!.clientWidth,
        H: track.current!.clientHeight,
      }),
    );
    watch.observe(track.current!);
    const seen = new IntersectionObserver(([e]) => {
      live.current.visible = e.isIntersecting;
    });
    seen.observe(root.current!);
    const key = (e: KeyboardEvent) => {
      if (!live.current.visible || dialog.current?.open) return;
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    addEventListener("keydown", key);
    return () => {
      watch.disconnect();
      seen.disconnect();
      removeEventListener("keydown", key);
    };
  }, []);

  // The road as one path, rebuilt only when the size changes.
  const { W, H } = size;
  const roadPath = W
    ? Array.from(
        { length: Math.ceil(W / 12) + 3 },
        (_, k) =>
          `${k ? "L" : "M"}${(k - 1) * 12} ${roadY((k - 1) * 12, W, H).toFixed(1)}`,
      ).join(" ")
    : "";

  useEffect(() => {
    if (!W) return;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tails = items.map(() => ({ a: 0, v: 0 }));
    const period = (phrase.current?.getComputedTextLength() ?? 0) / 2 || 900; // the phrase is written twice
    let frame = 0,
      last = performance.now(),
      was = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - last) / 1000, 0.033);
      last = now;
      const m = live.current;
      if (!m.visible) return;
      const before = m.pos;
      if (!m.drag)
        m.pos = calm
          ? m.target
          : m.pos + (m.target - m.pos) * Math.min(1, dt * 5);
      const vel = dt ? (m.pos - before) / dt : 0;
      const gap = gapOf();
      const cw = cards.current[0]?.offsetWidth ?? 300,
        ch = cards.current[0]?.offsetHeight ?? 400;
      tails.forEach((t, i) => {
        const card = cards.current[i];
        if (!card) return;
        const stiff = 60 + (i % 4) * 18; // each tail swings a little differently
        const goal = calm ? 0 : Math.max(-16, Math.min(16, vel * 4));
        t.v += ((goal - t.a) * stiff - t.v * 9) * dt;
        t.a += t.v * dt;
        const d = wrap(i - m.pos);
        const x = W / 2 + d * gap;
        const tilt = Math.atan(roadSlope(x, W, H)) * (180 / Math.PI);
        card.style.transform = `translate(${x - cw / 2}px, ${roadY(x, W, H) - ch * 0.88}px) rotate(${tilt * 1.3 + t.a}deg)`;
        card.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
        card.style.visibility =
          Math.abs(d) > N / 2 - 0.5 ? "hidden" : "visible";
        card.style.setProperty(
          "--smoke",
          Math.min(1, Math.abs(t.a) / 9).toFixed(2),
        );
      });
      const run = m.pos * gap;
      road.current?.style.setProperty("--run", String(run));
      phrase.current?.setAttribute(
        "startOffset",
        String(-(((run % period) + period) % period)),
      );
      const mid = ((Math.round(m.pos) % N) + N) % N;
      if (mid !== was) {
        was = mid;
        setMiddle(mid);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [W, H]);

  const down = (e: React.PointerEvent) => {
    Object.assign(live.current, {
      drag: true,
      x: e.clientX,
      lastX: e.clientX,
      lastT: e.timeStamp,
      from: live.current.pos,
      fling: 0,
    });
  };
  const move = (e: React.PointerEvent) => {
    const m = live.current;
    if (!m.drag) return;
    const gap = gapOf();
    if (Math.abs(e.clientX - m.x) > 6)
      e.currentTarget.setPointerCapture(e.pointerId);
    m.fling =
      (-(e.clientX - m.lastX) / gap / Math.max(e.timeStamp - m.lastT, 1)) *
      1000;
    m.lastX = e.clientX;
    m.lastT = e.timeStamp;
    m.pos = m.from - (e.clientX - m.x) / gap;
  };
  const up = () => {
    const m = live.current;
    if (!m.drag) return;
    m.drag = false;
    m.target = Math.round(m.pos + Math.max(-3, Math.min(3, m.fling * 0.3)));
  };
  const wheel = (e: React.WheelEvent) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      // a sideways trackpad swipe throws the cards too
      const m = live.current;
      m.target =
        Math.round(m.target) +
        Math.sign(e.deltaX) * (Math.abs(e.deltaX) > 40 ? 1 : 0);
    }
  };

  useEffect(() => {
    const d = dialog.current!;
    if (view !== null && !d.open) d.showModal();
    if (view === null && d.open) d.close();
  }, [view]);

  const shown = view ?? 0;
  const go = (n: number) => setView((v) => ((((v ?? 0) + n) % N) + N) % N);
  const roadWidth = Math.max(84, H * 0.26);

  return (
    <section
      id="stunts"
      className="relative h-svh min-h-170 overflow-hidden text-white transition-colors duration-700 before:pointer-events-none before:absolute before:inset-0 before:bg-[radial-gradient(ellipse_70%_60%_at_50%_100%,#ffffff1f,transparent_70%),linear-gradient(#0000,#0006)] motion-reduce:transition-none"
      ref={root}
      style={{ backgroundColor: items[middle].tone }}
      aria-label="Sideways: drift photos"
    >
      <div className="relative z-3 grid grid-cols-[1fr_auto] items-start gap-x-12 gap-y-4 px-(--edge) pt-23 max-[800px]:grid-cols-1 max-[800px]:pt-21">
        <h2 className="m-0 text-[clamp(3.4rem,11vw,10.5rem)] leading-[0.95] font-extrabold tracking-[-0.02em] font-stretch-125%">
          Sideways
        </h2>
        <div className="max-w-[30ch] pt-[0.6rem] max-[800px]:max-w-none">
          <p className="m-0 text-[1.05rem] leading-[1.45] max-[800px]:text-[0.95rem]">
            {N} photos on a bend that never ends. Throw them and they slide like
            the cars on them.
          </p>
          <div className="mt-4.5 flex items-center justify-between gap-4 max-[800px]:mt-3">
            <span className="flex items-center gap-2.5 text-[0.9rem] font-semibold">
              <svg
                viewBox="0 0 40 40"
                aria-hidden="true"
                className="size-9.5 fill-none stroke-current stroke-[1.8]"
              >
                <circle cx="20" cy="20" r="16" />
                <circle cx="20" cy="20" r="4" />
                <path d="M4 20h12M24 20h12M20 24v12" />
              </svg>
              Drag to drive
            </span>
            <span className="flex gap-0.5">
              <button
                aria-label="Previous photo"
                onClick={() => step(-1)}
                className="grid size-12.5 cursor-pointer place-items-center border-0 bg-white/15 text-white transition-colors hover:bg-white/35"
              >
                <Arrow flip />
              </button>
              <button
                aria-label="Next photo"
                onClick={() => step(1)}
                className="grid size-12.5 cursor-pointer place-items-center border-0 bg-white/15 text-white transition-colors hover:bg-white/35"
              >
                <Arrow />
              </button>
            </span>
          </div>
        </div>
      </div>

      <div
        ref={track}
        className="absolute inset-x-0 top-[31%] bottom-0 z-2 cursor-grab touch-pan-y select-none active:cursor-grabbing max-[800px]:top-[40%]"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={up}
        onWheel={wheel}
      >
        {W > 0 && (
          <svg
            ref={road}
            className="pointer-events-none absolute inset-0 size-full overflow-visible"
            viewBox={`0 0 ${W} ${H}`}
            aria-hidden="true"
          >
            <path id="stunts-way" d={roadPath} style={{ display: "none" }} />
            <g fill="none" strokeLinejoin="round">
              <path d={roadPath} stroke="#fff" strokeWidth={roadWidth + 20} />
              <path
                d={roadPath}
                stroke="#d5121b"
                strokeWidth={roadWidth + 20}
                strokeDasharray="46 46"
                style={{ strokeDashoffset: "var(--run)" }}
              />
              <path d={roadPath} stroke="#2c2f38" strokeWidth={roadWidth} />
              <path
                d={roadPath}
                stroke="#ffffff55"
                strokeWidth="3"
                strokeDasharray="26 30"
                style={{ strokeDashoffset: "var(--run)" }}
              />
            </g>
            <text
              dominantBaseline="central"
              className="fill-white text-[40px] font-black italic tracking-[0.02em] opacity-92 font-stretch-125%"
            >
              <textPath ref={phrase} href="#stunts-way" startOffset="0">
                {PHRASE + PHRASE}
              </textPath>
            </text>
          </svg>
        )}

        {items.map((c, i) => (
          <article
            key={c.title}
            className="absolute left-0 top-0 flex h-[clamp(300px,50svh,450px)] w-[min(340px,70vw)] flex-col items-start justify-end overflow-visible p-5.5 origin-[50%_88%] will-change-transform before:pointer-events-none before:absolute before:z-[-1] before:left-[-38%] before:bottom-[-6%] before:h-[46%] before:w-[90%] before:rounded-full before:bg-[radial-gradient(closest-side,#ffffffd0,#ffffff00)] before:opacity-(--smoke,0) before:blur-[14px] before:transform-[scale(calc(0.6+var(--smoke,0)))] max-[800px]:h-[clamp(260px,42svh,420px)]"
            ref={(el) => {
              cards.current[i] = el;
            }}
          >
            <Face item={c} priority={i < 2} />
            <span className="absolute left-5 top-4.5 text-base font-bold tracking-[0.06em]">
              {String(c.n).padStart(2, "0")}
            </span>
            <h3 className="relative m-0 text-[clamp(2rem,3.2vw,3rem)] leading-none font-extrabold font-stretch-125%">
              {c.title}
            </h3>
            <p className="relative m-0 mt-2 max-w-[24ch] text-[0.92rem] leading-[1.35]">
              {c.line}
            </p>
            <small className="relative m-0 mt-2 block text-[0.74rem] opacity-85">
              {c.credit}
            </small>
            <button
              className="absolute bottom-4.5 right-4.5 cursor-pointer border-0 bg-white px-5.5 py-2.5 text-[0.9rem] font-bold text-[#0b0d11] hover:bg-[#e8e4ff]"
              aria-label={`Open ${c.title}`}
              onClick={() => setView(i)}
            >
              Open
            </button>
          </article>
        ))}
      </div>

      <dialog
        ref={dialog}
        className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-hidden border-0 bg-[#0b0d14] p-0 text-white backdrop:bg-black open:block"
        data-lenis-prevent
        onClose={() => setView(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") go(1);
          if (e.key === "ArrowLeft") go(-1);
        }}
      >
        <div className="absolute inset-0 overflow-hidden">
          <Face item={items[shown]} priority />
        </div>

        <div className="absolute bottom-(--edge) left-(--edge) right-85 max-[800px]:bottom-22.5 max-[800px]:right-(--edge)">
          <h3 className="m-0 text-[clamp(3rem,9vw,9rem)] leading-[0.95] font-extrabold font-stretch-125%">
            {items[shown].title}
          </h3>
          <p className="mb-1 mt-3 text-[1.1rem]">{items[shown].line}</p>
          <small className="text-[0.85rem] opacity-85">
            {items[shown].credit}
          </small>
        </div>

        <div className="absolute bottom-(--edge) right-(--edge) flex gap-0.5">
          <button
            aria-label="Previous photo"
            onClick={() => go(-1)}
            className="grid h-12.5 min-w-12.5 cursor-pointer place-items-center border-0 bg-white/20 px-5.5 text-white hover:brightness-125"
          >
            <Arrow flip />
          </button>
          <button
            aria-label="Next photo"
            onClick={() => go(1)}
            className="grid h-12.5 min-w-12.5 cursor-pointer place-items-center border-0 bg-white/20 px-5.5 text-white hover:brightness-125"
          >
            <Arrow />
          </button>
          <button
            className="ml-3.5 grid h-12.5 min-w-12.5 cursor-pointer place-items-center border-0 bg-white px-5.5 text-[0.9rem] font-bold text-[#0b0d11] hover:brightness-125"
            onClick={() => setView(null)}
          >
            Back to the road
          </button>
        </div>
      </dialog>
    </section>
  );
}
