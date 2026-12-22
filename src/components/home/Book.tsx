"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import * as THREE from "three";
import { carLoader, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { weak } from "@/lib/perf";
import { ratio, changes } from "@/lib/frames";
import { cars, paintStore, usePaints } from "@/lib/cars";
import { standIn } from "@/lib/scene";

// Diagonal paint band, measured from the design
const BAND = "polygon(0 42.4%, 100% 3.7%, 100% 31.4%, 0 56.7%)";
const FLOOR = "polygon(0 57%, 100% 62%, 100% 100%, 0 100%)";

const isLight = (color: string) => {
  const n = parseInt(new THREE.Color(color).getHexString(), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140;
};

// Punches a half-circle notch out of both corners on one edge of a ticket half
const notches = (y: "0" | "100%") => {
  const half = (x: "0" | "100%", side: "left" | "right") =>
    `radial-gradient(circle at ${x} ${y}, #0000 13px, #000 13.5px) ${side} / 51% 100% no-repeat`;
  const mask = `${half("0", "left")}, ${half("100%", "right")}`;
  return { mask, WebkitMask: mask };
};

// Same size for every model: 4.6 units long, centred, wheels on y = 0
const fit = (model: THREE.Object3D) => {
  const size = new THREE.Box3()
    .setFromObject(model)
    .getSize(new THREE.Vector3());
  model.scale.multiplyScalar(4.6 / Math.max(size.x, size.z));
  const box = new THREE.Box3().setFromObject(model);
  const mid = box.getCenter(new THREE.Vector3());
  model.position.x -= mid.x;
  model.position.z -= mid.z;
  model.position.y -= box.min.y;
};

export default function Book() {
  const [id, setId] = useState(cars[0].id);
  const [name, setName] = useState("");
  const [days, setDays] = useState<string[]>([]);
  const [day, setDay] = useState("");
  const [made, setMade] = useState(false);
  const [shots, setShots] = useState<Record<string, string>>({});

  const canvas = useRef<HTMLCanvasElement>(null);
  const want = useRef({ id, gone: made });
  useEffect(() => {
    want.current = { id, gone: made };
  }, [id, made]);

  const paints = usePaints();
  const paint = paints[id];
  const car = cars.find((c) => c.id === id)!;
  const bayNo = cars.findIndex((c) => c.id === id) + 1;

  useEffect(() => {
    const list = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() + i);
      return d
        .toLocaleDateString("en-GB", {
          weekday: "short",
          day: "numeric",
          month: "long",
        })
        .replace(",", "");
    });
    queueMicrotask(() => {
      setDays(list);
      setDay(list.find((d) => d.startsWith("Sat")) ?? list[1]);
    });
  }, []);

  // Runs once. Selection changes are read from `want`, so models load only once.
  useEffect(() => {
    let renderer: View;
    try {
      renderer = new View({
        canvas: canvas.current!,
        antialias: !weak(),
        alpha: true,
      });
    } catch {
      return;
    }
    renderer.setPixelRatio(ratio());

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    const side = new THREE.PerspectiveCamera(12, 2.4, 0.1, 100);
    side.position.set(0, 0.9, 11);
    side.lookAt(0, 0.62, 0);

    scene.add(new THREE.HemisphereLight("#ffffff", "#20222a", 2.2));
    const lights: [number, number, number, number][] = [
      [3, 6, 5, 2.5],
      [-6, 3, 2, 1.5],
      [0, 4, -6, 2],
    ];
    for (const [x, y, z, power] of lights) {
      const light = new THREE.DirectionalLight("#ffffff", power);
      light.position.set(x, y, z);
      scene.add(light);
    }

    let alive = true;
    const loader = carLoader();
    const models = cars.map((c) => {
      const mat = new THREE.MeshPhysicalMaterial({
        metalness: 0.4,
        roughness: 0.25,
        clearcoat: 1,
      });
      const group = new THREE.Group();
      group.visible = false;
      scene.add(group);
      const stand = standIn(mat);
      group.add(stand);
      const model = { id: c.id, group, mat, ready: false, snapped: "" };
      loader.load(
        `/cars/${c.id}.glb`,
        (g) => {
          if (!alive) return;
          g.scene.traverse((o) => {
            if (o instanceof THREE.Mesh && isPaint(o)) o.material = mat;
          });
          fit(g.scene);
          const show = () => {
            if (!alive) return;
            group.remove(stand);
            group.add(g.scene);
            model.ready = true;
          };
          // Prepare shaders in the background before the first draw
          if (renderer instanceof THREE.WebGLRenderer)
            renderer.compileAsync(g.scene, camera, scene).then(show, show);
          else show();
        },
        undefined,
        (err) => console.error(`Could not load /cars/${c.id}.glb`, err),
      );
      return model;
    });

    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let shown = want.current.id,
      x = 0,
      frame = 0,
      resize = true,
      lastW = 0,
      lastH = 0,
      last = performance.now();

    // Work only within one screen of the section, and only when the picture changes
    const changed = changes();
    let near = false,
      dirty = true;
    const seen = new IntersectionObserver(
      ([e]) => {
        near = e.isIntersecting;
      },
      { rootMargin: "100% 0px" },
    );
    seen.observe(canvas.current!.closest("section")!);

    let lastScroll = 0,
      lastShot = 0;
    const onScroll = () => {
      lastScroll = performance.now();
    };
    addEventListener("scroll", onScroll, { passive: true });

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!near) return;

      const el = canvas.current!;
      for (const m of models) m.mat.color.set(paintStore.get()[m.id].color);

      // Snapshots only while the page is still, spaced apart
      const still = now - lastScroll > 200 && now - lastShot > 120;
      const next = still
        ? models.find(
            (m) => m.ready && m.snapped !== paintStore.get()[m.id].color,
          )
        : undefined;
      if (next) {
        lastShot = now;
        for (const m of models) m.group.visible = m === next;
        next.group.position.x = 0;
        next.group.rotation.y = Math.PI / 2;
        renderer.setSize(480, 200, false);
        renderer.render(scene, side);
        next.snapped = paintStore.get()[next.id].color;
        const shotId = next.id;
        // toBlob makes the PNG without blocking the page the way toDataURL does
        el.toBlob((blob) => {
          if (!blob || !alive) return;
          const url = URL.createObjectURL(blob);
          setShots((s) => {
            if (s[shotId]) URL.revokeObjectURL(s[shotId]);
            return { ...s, [shotId]: url };
          });
        });
        resize = true;
      }

      if (!near) return;

      const w = el.clientWidth,
        h = el.clientHeight;
      if (resize || w !== lastW || h !== lastH) {
        resize = false;
        dirty = true;
        lastW = w;
        lastH = h;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        const d = Math.max(4.8, 7.2 / (0.536 * camera.aspect));
        camera.position.set(0, d * 0.17, d);
        camera.lookAt(0, 0.65, 0);
        camera.updateProjectionMatrix();
      }

      const leaving = shown !== want.current.id || want.current.gone;
      if (calm) {
        shown = want.current.id;
        x = want.current.gone ? 16 : 0;
      } else if (leaving) {
        x += dt * (6 + Math.max(x, 0) * 4);
        if (x > 14 && shown !== want.current.id) {
          shown = want.current.id;
          x = -14;
        }
        x = Math.min(x, 16);
      } else x += (0 - x) * Math.min(1, dt * 4);

      for (const m of models) {
        m.group.visible = m.id === shown;
        m.group.position.x = x;
        m.group.rotation.y = Math.PI / 2 - 0.5;
      }

      const ready = models.find((m) => m.id === shown)!.ready;
      const moved = changed(
        `${shown} ${x.toFixed(3)} ${paintStore.get()[shown].color} ${ready}`,
      );
      if (moved || dirty) {
        dirty = false;
        renderer.render(scene, camera);
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      alive = false;
      seen.disconnect();
      removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
      models.forEach((m) => m.mat.dispose());
      renderer.dispose();
    };
  }, []);

  const reset = () => setMade(false);

  const save = async () => {
    // Measurements are taken from the design (482px wide), exported at 2x
    const W = 482,
      H = 785;
    const c = document.createElement("canvas");
    c.width = W * 2;
    c.height = H * 2;
    const g = c.getContext("2d")!;
    g.scale(2, 2);
    const family = getComputedStyle(canvas.current!).fontFamily;
    await document.fonts.ready;

    const rect = (
      color: string | CanvasGradient,
      x: number,
      y: number,
      w: number,
      h: number,
    ) => {
      g.fillStyle = color;
      g.fillRect(x, y, w, h);
    };
    const text = (
      value: string,
      x: number,
      y: number,
      size: number,
      {
        weight = 700,
        color = "#0b0d11",
        align = "left" as CanvasTextAlign,
        wide = false,
      } = {},
    ) => {
      g.font = `${weight} ${size}px ${family}`;
      if ("fontStretch" in g) g.fontStretch = wide ? "expanded" : "normal";
      g.fillStyle = color;
      g.textAlign = align;
      g.fillText(value, x, y, 416);
    };
    const grey = { weight: 400, color: "#555" };

    rect("#eceef2", 0, 0, W, H);
    text("Velmora", 33, 42, 17);
    text(car.maker, W / 2, 42, 17, { ...grey, align: "center" });
    text(`Bay ${bayNo}`, 449, 42, 17, { align: "right" });
    text(car.name, 33, 128, 92, { weight: 900, wide: true });

    // Picture strip with the diagonal paint band
    rect("#dfe2e8", 0, 162, W, 231);
    g.fillStyle = paint.color;
    g.beginPath();
    g.moveTo(0, 258);
    g.lineTo(W, 174);
    g.lineTo(W, 305);
    g.lineTo(0, 380);
    g.fill();
    if (shots[id]) {
      const img = new window.Image();
      img.src = shots[id];
      await img.decode().catch(() => {});
      g.drawImage(img, 12, 182, 458, 191);
    }

    text("Paint", 33, 426, 17, grey);
    text(paint.name, 449, 426, 17, { align: "right" });
    const step = (416 + 8) / car.paints.length;
    car.paints.forEach((p, i) => {
      const x = 33 + i * step;
      const w = step - 8;
      rect(p.color, x, 443, w, 36);
      const gloss = g.createLinearGradient(x, 0, x + w, 0);
      gloss.addColorStop(0.4, "rgba(255,255,255,0.25)");
      gloss.addColorStop(0.41, "rgba(255,255,255,0)");
      gloss.addColorStop(1, "rgba(0,0,0,0.2)");
      rect(gloss, x, 443, w, 36);
      if (p.name === paint.name) {
        g.strokeStyle = "#0b0d11";
        g.lineWidth = 2;
        g.strokeRect(x - 3, 440, w + 6, 42);
      }
    });

    // Dashed tear line (the saved pass stays in one piece)
    g.strokeStyle = "#999";
    g.lineWidth = 3;
    g.setLineDash([7, 6]);
    g.beginPath();
    g.moveTo(33, 512);
    g.lineTo(449, 512);
    g.stroke();
    g.setLineDash([]);

    text("Driver", 33, 556, 17, grey);
    text(name, 33, 596, 36, { wide: true });
    text("Day", 33, 634, 17, grey);
    text(day, 33, 674, 36, { wide: true });

    // Stamp
    g.save();
    g.translate(362, 729);
    g.rotate((-6 * Math.PI) / 180);
    g.strokeStyle = "#c4151c";
    g.lineWidth = 3;
    g.strokeRect(-85, -32, 170, 64);
    const red = { color: "#c4151c" };
    text("Demo pass,", -72, -5, 18, red);
    text("not a booking", -72, 18, 18, red);
    g.restore();

    // Side notches, cut through to transparency
    g.globalCompositeOperation = "destination-out";
    for (const x of [0, W]) {
      g.beginPath();
      g.arc(x, 512, 18, 0, Math.PI * 2);
      g.fill();
    }

    const a = document.createElement("a");
    a.download = "velmora-pass.png";
    a.href = c.toDataURL();
    a.click();
  };

  const word = made ? name : car.name;
  const bigWord = (color: string) => (
    <p
      className="absolute left-[49%] top-[27%] m-0 -translate-x-1/2 -translate-y-1/2 rotate-[-2.5deg] whitespace-nowrap font-black leading-none font-stretch-125%"
      style={{
        color,
        fontSize: `min(13.9vw, ${50 / (Math.max(word.length, 1) * 0.66)}vw)`,
      }}
    >
      {word}
    </p>
  );

  return (
    <section
      id="book"
      className="relative isolate grid min-h-[max(100svh,720px)] grid-cols-[minmax(0,1fr)_clamp(320px,25vw,430px)] gap-6 overflow-hidden bg-[#05070d] px-(--edge) pb-(--edge) pt-22 text-white max-[900px]:grid-cols-1"
    >
      {/* Wall, floor and paint band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
      >
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(90deg, #000a, transparent 30% 70%, #000a),
              repeating-linear-gradient(90deg, #ffffff0d 0 9px, #0004 14px 20px, #ffffff0d 22px),
              color-mix(in srgb, ${paint.color} 32%, #05070d)`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            clipPath: BAND,
            background: `linear-gradient(90deg, #0006, transparent 25% 80%, #0004),
              repeating-linear-gradient(90deg, #ffffff10 0 10px, #0001 16px 22px), ${paint.color}`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            clipPath: FLOOR,
            background: `radial-gradient(55% 22% at 36% 68%, color-mix(in srgb, ${paint.color} 55%, transparent), transparent),
              linear-gradient(color-mix(in srgb, ${paint.color} 35%, #05070d), #05070d 90%)`,
          }}
        />
      </div>

      {/* Big word: white, then a dark copy clipped to the band on light paints */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 max-[900px]:hidden"
      >
        {bigWord("#f2f3f5")}
        {isLight(paint.color) && (
          <div className="absolute inset-0" style={{ clipPath: BAND }}>
            {bigWord("#050a14")}
          </div>
        )}
      </div>

      <canvas
        ref={canvas}
        aria-label={`${car.maker} ${car.name} in ${paint.name}`}
        className="pointer-events-none absolute left-0 top-[33%] h-[48%] w-[72%] max-[900px]:static max-[900px]:order-2 max-[900px]:h-70 max-[900px]:w-full"
      />

      {/* Left column */}
      <div className="relative flex min-w-0 flex-col justify-between gap-6">
        <h2 className="m-0 text-[clamp(2.8rem,5.3vw,7rem)] font-extrabold leading-[0.97] font-stretch-125%">
          Take
          <br />
          one out
        </h2>

        <div>
          <p className="mb-3 text-[0.8rem] font-bold">Which one?</p>
          <div className="grid grid-cols-[repeat(7,minmax(84px,1fr))] gap-0.75 overflow-x-auto">
            {cars.map((c) => {
              const active = c.id === id;
              return (
                <button
                  key={c.id}
                  aria-pressed={active}
                  onClick={() => {
                    setId(c.id);
                    reset();
                  }}
                  className={`flex cursor-pointer flex-col border-0 p-0 text-left transition-colors ${
                    active
                      ? "text-black"
                      : "bg-[#1b1e26]/80 text-white hover:bg-[#252936]"
                  }`}
                  style={
                    active
                      ? {
                          background: `linear-gradient(165deg, #eceef2 18%, ${paints[c.id].color} 18.3% 42%, #eceef2 42.3%)`,
                        }
                      : undefined
                  }
                >
                  <span className="block aspect-12/5 w-full">
                    {shots[c.id] && (
                      <Image
                        src={shots[c.id]}
                        alt=""
                        className="block size-full object-contain"
                        width={480}
                        height={200}
                        unoptimized
                      />
                    )}
                  </span>
                  <span className="px-2.5 pb-2.5 pt-1 text-[0.75rem] font-bold">
                    {c.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ticket */}
      <div className="relative self-end max-[900px]:order-3">
        <div className="text-[#0b0d11]">
          {/* Top half: has its own background, so a real gap opens below it */}
          <div className="bg-[#eceef2] pb-4" style={notches("100%")}>
            <div className="px-6 py-5">
              <div className="flex items-baseline justify-between text-[0.8rem] font-bold">
                <span>Velmora</span>
                <span className="font-medium text-[#555]">{car.maker}</span>
                <span>Bay {bayNo}</span>
              </div>
              <h3 className="m-0 mt-2 text-[4.2rem] font-black leading-none font-stretch-125%">
                {car.name}
              </h3>
            </div>

            <div
              className="h-[clamp(130px,21svh,200px)] w-full"
              style={{
                background: `linear-gradient(168deg, #dfe2e8 30%, ${paint.color} 30.2% 76%, #dfe2e8 76.2%)`,
              }}
            >
              {shots[id] && (
                <Image
                  src={shots[id]}
                  alt={`${car.maker} ${car.name}`}
                  className="block size-full object-contain px-3"
                  width={480}
                  height={200}
                  unoptimized
                />
              )}
            </div>

            <div className="px-6 pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-[0.8rem] text-[#555]">Paint</span>
                <span className="text-[0.8rem] font-bold">{paint.name}</span>
              </div>
              <div className="mt-2 flex gap-1.5">
                {car.paints.map((p) => (
                  <button
                    key={p.name}
                    aria-label={p.name}
                    aria-pressed={p.name === paint.name}
                    onClick={() => {
                      paintStore.set(id, p);
                      reset();
                    }}
                    className="h-8 flex-1 cursor-pointer border-2 border-transparent bg-transparent p-px aria-pressed:border-black"
                  >
                    <span
                      className="block size-full"
                      style={{
                        background: `linear-gradient(105deg, #ffffff40 40%, transparent 40.5%, #0003), ${p.color}`,
                      }}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom half: the stub that tears off */}
          <div
            style={notches("0")}
            className={`relative grid gap-3 bg-[#eceef2] px-6 pb-5 pt-5 origin-[top_left] transition-[translate,rotate] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              made ? "translate-y-2 rotate-[1.2deg]" : ""
            }`}
          >
            {/* Dashed tear line, gone once the stub is torn off */}
            {!made && (
              <span
                aria-hidden="true"
                className="absolute inset-x-6 top-0 border-t-2 border-dashed border-[#999]"
              />
            )}

            {made ? (
              <>
                <div>
                  <p className="m-0 text-[0.8rem] text-[#555]">Driver</p>
                  <p className="m-0 text-[1.7rem] font-bold leading-tight wrap-anywhere font-stretch-125%">
                    {name}
                  </p>
                </div>
                <div>
                  <p className="m-0 text-[0.8rem] text-[#555]">Day</p>
                  <p className="m-0 text-[1.7rem] font-bold leading-tight font-stretch-125%">
                    {day}
                  </p>
                </div>
                <p
                  role="status"
                  className="m-0 -rotate-6 justify-self-end border-[3px] border-[#c4151c] px-3 py-1.5 text-[0.8rem] font-bold leading-tight text-[#c4151c]"
                >
                  Demo pass,
                  <br />
                  not a booking
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={save}
                    className="flex-1 cursor-pointer border-0 bg-(--blue) py-3 text-[0.9rem] font-bold text-white hover:bg-[#2f7ae8]"
                  >
                    Save the pass
                  </button>
                  <button
                    onClick={reset}
                    className="flex-1 cursor-pointer border-2 border-[#0b0d11] bg-transparent py-3 text-[0.9rem] font-bold text-[#0b0d11] hover:bg-[#0b0d11] hover:text-white"
                  >
                    Bring it back
                  </button>
                </div>
              </>
            ) : (
              <>
                <label className="grid gap-1">
                  <span className="text-[0.8rem] text-[#555]">Driver</span>
                  <input
                    value={name}
                    maxLength={20}
                    placeholder="Your name"
                    onChange={(e) => setName(e.target.value)}
                    className="w-full border-0 border-b-2 border-[#8a909c] bg-transparent pb-1 text-[1.5rem] font-bold text-[#0b0d11] font-stretch-125% placeholder:text-[#6b717d] focus:border-[#0b0d11] focus:outline-none"
                  />
                </label>
                <div className="flex items-baseline justify-between">
                  <span className="text-[0.8rem] text-[#555]">Day</span>
                  <span className="text-[0.8rem] font-bold">{day}</span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {days.map((d) => {
                    const [wd, num] = d.split(" ");
                    return (
                      <button
                        key={d}
                        aria-label={d}
                        aria-pressed={d === day}
                        onClick={() => setDay(d)}
                        className="flex cursor-pointer flex-col items-center border-0 bg-[#dfe2e8] py-2 text-[#0b0d11] hover:bg-[#d2d6de] aria-pressed:bg-[#0b0d11] aria-pressed:text-white"
                      >
                        <span className="text-[0.7rem] opacity-70">{wd}</span>
                        <span className="text-[0.95rem] font-bold">{num}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  disabled={!name.trim() || !day}
                  onClick={() => setMade(true)}
                  className="cursor-pointer border-0 bg-(--blue) py-3 text-[0.95rem] font-bold text-white hover:bg-[#2f7ae8] disabled:cursor-default"
                >
                  Make my pass
                </button>
                <small className="text-center text-[0.72rem] text-[#6b717d]">
                  A design demo. Nothing is sent or saved.
                </small>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
