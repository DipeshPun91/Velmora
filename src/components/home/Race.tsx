"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { carLoader, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { weak } from "@/lib/perf";
import { ratio, changes } from "@/lib/frames";
import { cars, paintStore, usePaints } from "@/lib/cars";
import { standIn } from "@/lib/scene";
import Button from "../ui/Button";

const END = Math.max(...cars.map((c) => c.sec)) + 0.3;
const LANE = 3; // metres between cars
const DASH = 6; // metres from one road dash to the next

// One speed curve (0 to 1), stretched to each car's time, and the distance it covers.
const speed = (x: number) => 1 - (1 - Math.min(x, 1)) ** 2;
const distance = (t: number, sec: number) => {
  const x = t / sec;
  return 27.8 * sec * (x < 1 ? x * x - x ** 3 / 3 : 2 / 3 + x - 1);
};
const place = (sec: number) => {
  const n = 1 + cars.filter((c) => c.sec < sec).length;
  return n === 1 ? "First" : `${n}${n === 2 ? "nd" : n === 3 ? "rd" : "th"}`;
};

function label(text: string, color: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.font = "900 64px Arial";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 68, 240);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, transparent: true });
}

// All the lane dashes on ONE texture, scrolled by changing its offset: one draw call, not 168.
function dashTexture() {
  const width = 22; // metres across
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  for (let x = -10.5; x <= 10.5; x += LANE) {
    const px = ((x + width / 2) / width) * c.width;
    g.fillRect(px - 3, 0, 6, (2.6 / DASH) * c.height);
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.repeat.set(1, 260 / DASH);
  return map;
}

export default function Race() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef(() => {});
  const [t, setT] = useState(-3); // below 0 the lamps are counting
  const paints = usePaints();

  useEffect(() => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let time = -3,
      running = false,
      visible = false,
      started = false;
    let last = performance.now(),
      shown = 0,
      frame = 0,
      road = 0,
      warm = true;
    const warmAt = performance.now() + 1500;
    start.current = () => {
      time = calm ? END : -3;
      running = !calm;
      started = true;
      setT(time);
    };

    // Start once most of what is on screen is the race. Short screens can never show 60% of the section.
    const seen = new IntersectionObserver(
      ([e]) => {
        visible = e.isIntersecting;
        const enough =
          e.intersectionRatio > 0.6 ||
          e.intersectionRect.height > innerHeight * 0.6;
        if (e.isIntersecting && enough && !started) start.current();
      },
      { threshold: [0, 0.3, 0.6, 0.9] },
    );
    seen.observe(root.current!);

    let renderer: View;
    try {
      renderer = new View({ canvas: canvas.current!, antialias: !weak() });
    } catch {
      queueMicrotask(() => {
        start.current = () => setT(END);
        setT(END);
      });
      return () => seen.disconnect();
    }
    renderer.setPixelRatio(ratio());

    const own: { dispose(): void }[] = []; // only what this section made; the cars' geometry is shared
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#eceef2");
    scene.fog = new THREE.Fog("#eceef2", 40, 110);
    const camera = new THREE.PerspectiveCamera(32, 1, 1, 300);
    scene.add(new THREE.HemisphereLight("#ffffff", "#8a8f99", 2));
    const sun = new THREE.DirectionalLight("#ffffff", 2);
    sun.position.set(6, 14, 8);
    scene.add(sun);

    const flat = (
      w: number,
      h: number,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
    ) => {
      const geo = new THREE.PlaneGeometry(w, h);
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      scene.add(m);
      own.push(geo, mat);
      return m;
    };
    flat(
      22,
      260,
      new THREE.MeshStandardMaterial({ color: "#d3d6dc" }),
      0,
      0,
      -60,
    );
    const dashes = dashTexture();
    own.push(dashes);
    flat(
      22,
      260,
      new THREE.MeshBasicMaterial({
        map: dashes,
        transparent: true,
        depthWrite: false,
      }),
      0,
      0.01,
      -60,
    );

    const startLine = new THREE.Group();
    scene.add(startLine);
    startLine.add(
      flat(
        21,
        0.15,
        new THREE.MeshBasicMaterial({ color: "#14151a" }),
        0,
        0.02,
        -3,
      ),
    );

    const changed = changes();
    let loaded = 0; // redraw when another car arrives
    const loader = carLoader();
    const racers = cars.map((c, i) => {
      const x = (i - 3) * LANE;
      startLine.add(flat(2.6, 1.3, label(c.name, "#14151a"), x, 0.05, -4));
      const paint = new THREE.MeshPhysicalMaterial({
        metalness: 0.4,
        roughness: 0.3,
        clearcoat: 1,
      });
      own.push(paint);
      const car = new THREE.Group();
      car.position.x = x;
      car.visible = false; // drawn only once the real model is in, so nothing swaps
      scene.add(car);
      loader.load(
        `/cars/${c.id}.glb`,
        (gltf) => {
          gltf.scene.traverse((o) => {
            if (o instanceof THREE.Mesh && isPaint(o)) o.material = paint;
          });
          car.add(gltf.scene);
          car.visible = true;
          loaded++;
        },
        undefined,
        () => {
          car.add(standIn(paint)); // only if the model could not be loaded
          car.visible = true;
          loaded++;
        },
      );
      const trail = flat(2.3, 1, new THREE.MeshBasicMaterial(), x, 0.04, 0);
      const tag = flat(
        2.2,
        1.1,
        label(c.sec.toFixed(1), "#ffffff"),
        x,
        0.08,
        0,
      );
      return { ...c, car, paint, trail, tag, color: new THREE.Color() };
    });

    function resize() {
      const { clientWidth: w, clientHeight: h } = canvas.current!;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const d = Math.max(22, 12 / (0.287 * camera.aspect) + 6);
      camera.position.set(0, d * 0.4, d);
      camera.lookAt(0, 0, -3);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera); // setSize clears the canvas, so redraw at once
    }
    const sizer = new ResizeObserver(resize);
    sizer.observe(canvas.current!);

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      // One hidden frame a moment after start-up prepares the shaders, so the first view is smooth.
      if (!visible) {
        if (!warm || now < warmAt) return;
        warm = false;
      }
      if (running) {
        time = Math.min(time + dt, END);
        if (time === END) running = false;
        if (now - shown > 60 || !running) {
          shown = now;
          setT(time);
        }
      }
      // A finished or waiting race is a still picture: draw it only when something changed
      const colors = racers.map((r) => paintStore.get()[r.id].color);
      if (!changed(`${time} ${loaded} ${colors}`)) return;

      const s = Math.max(time, 0);
      const far = racers.map((r) => distance(s, r.sec));
      const mean = far.reduce((a, b) => a + b, 0) / far.length;
      if (running) road += dt * 27.8 * speed(s / 3.5);
      dashes.offset.y = (road / DASH) % 1; // the road slides toward you, the cars stay put
      startLine.position.z = -mean;
      racers.forEach((r, i) => {
        const z = (far[i] - mean) * 0.5;
        r.car.position.z = z;
        r.color.set(paintStore.get()[r.id].color);
        r.paint.color.copy(r.color);
        const done = s >= r.sec;
        r.trail.visible = r.tag.visible = done;
        if (done) {
          const length = 3 + (s - r.sec) * 3;
          r.trail.scale.y = length;
          r.trail.position.z = z - 2 - length / 2;
          r.tag.position.z = z - 3;
          (r.trail.material as THREE.MeshBasicMaterial).color.copy(r.color);
        }
      });
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      sizer.disconnect();
      own.forEach((o) => o.dispose());
      renderer.dispose();
    };
  }, []);

  const s = Math.max(t, 0);
  const lamps = t < 0 ? Math.min(5, Math.floor((t + 3) / 0.5) + 1) : 0;
  return (
    <section
      id="race"
      ref={root}
      className="relative grid h-svh min-h-155 grid-rows-[auto_minmax(0,1fr)_auto] bg-[#eceef2] pt-20 text-[#0b0d11]"
    >
      <div className="flex justify-between gap-4 px-(--edge)">
        <div>
          <h2 className="m-0 text-right font-black leading-none font-stretch-125% text-[clamp(3rem,10vw,11rem)]">
            0 to 100
          </h2>
          <p className="max-w-[36ch]">
            Seven cars leave together. Each one reaches 100 km/h in the time its
            maker gives for it.
          </p>
        </div>
        <div>
          <div className="flex justify-end gap-2" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((n) => (
              <i
                key={n}
                className={`size-4.5 rounded-full ${
                  n <= lamps
                    ? "bg-[#d5121b] shadow-[0_0_12px_#d5121b]"
                    : "bg-[#c9ccd3]"
                }`}
              />
            ))}
          </div>
          <p className="m-0 text-right font-black leading-none font-stretch-125% text-[clamp(3rem,10vw,11rem)]">
            {Math.min(s, END - 0.3).toFixed(1)}
            <small> s</small>
          </p>
        </div>
      </div>

      <canvas
        ref={canvas}
        aria-label="Seven cars racing from 0 to 100 km/h"
        className="block size-full min-h-0 overflow-hidden"
      />

      <div className="grid grid-cols-[repeat(7,minmax(92px,1fr))] gap-4 overflow-x-auto px-(--edge) pb-4">
        {cars.map((c) => (
          <div
            key={c.id}
            style={{ borderColor: paints[c.id].color }}
            className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap border-t-[7px] border-solid pt-2.5 text-[0.85rem]"
          >
            <strong className="block whitespace-nowrap text-[clamp(1.5rem,2.6vw,3rem)] leading-[1.3] font-stretch-125%">
              {s >= c.sec
                ? `${c.sec} s`
                : `${Math.round(100 * speed(s / c.sec))} km/h`}
            </strong>
            <b>{c.name}</b> {c.maker}
            <div className="border-0 p-0">
              {s >= c.sec ? place(c.sec) : "\u00a0"}
            </div>
          </div>
        ))}
      </div>

      <Button
        variant="primary"
        size="md"
        className="absolute right-(--edge) bottom-35 m-0"
        onClick={() => start.current()}
      >
        Race again
      </Button>
    </section>
  );
}
