"use client";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { carLoader, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { dpr, weak } from "@/lib/perf";
import { cars, paintStore } from "@/lib/cars";
import { standIn } from "@/lib/scene";

// Text or a headlight beam drawn once onto a flat plane on the ground.
function decal(
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = Math.round((1024 * h) / w);
  paint(c.getContext("2d")!);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.02;
  return m;
}

const words = (text: string, w: number, h: number) =>
  decal(w, h, (g) => {
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `900 ${g.canvas.height * 0.8}px ${getComputedStyle(document.body).fontFamily}`;
    g.fillText(text, 512, g.canvas.height / 2, 1000);
  });

function goTo(i: number) {
  const hall = document.getElementById("showroom")!;
  const top = hall.getBoundingClientRect().top + scrollY;
  const p = Math.max(0.02, i / (cars.length - 1));
  scrollTo({
    top: top + p * (hall.offsetHeight - innerHeight),
    behavior: "smooth",
  });
}

export default function AllSeven() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current!;

    let renderer: View;
    try {
      renderer = new View({ canvas: el, antialias: !weak() });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(dpr(), 1));

    const scene = new THREE.Scene();
    const sky = new THREE.Color();
    scene.background = sky;
    const day = new THREE.Color("#eceef2"),
      dusk = new THREE.Color("#b9785a"),
      night = new THREE.Color("#0b0d12");
    const ink = new THREE.Color("#0b0d11"),
      pale = new THREE.Color("#f4f6ff");

    const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
    camera.rotation.x = -Math.PI / 2;

    const ambient = new THREE.HemisphereLight("#ffffff", "#555a66", 2);
    const sun = new THREE.DirectionalLight("#ffffff", 2);
    scene.add(ambient, sun);

    const title = words("All seven", 20, 4);
    scene.add(title);

    const loader = carLoader();
    const bays = cars.map((c) => {
      const paint = new THREE.MeshStandardMaterial({
        metalness: 0.4,
        roughness: 0.3,
      });
      const car = new THREE.Group();
      scene.add(car);
      const stand = standIn(paint);
      car.add(stand);
      const name = words(c.name, 2.8, 0.7);
      car.add(name);
      const beam = decal(2.4, 4, (g) => {
        const h = g.canvas.height,
          fade = g.createLinearGradient(0, 0, 0, h);
        fade.addColorStop(0, "#fff9");
        fade.addColorStop(1, "#fff0");
        g.fillStyle = fade;
        for (const x of [250, 774]) {
          g.beginPath();
          g.moveTo(x - 40, 0);
          g.lineTo(x + 40, 0);
          g.lineTo(x + 240, h);
          g.lineTo(x - 240, h);
          g.fill();
        }
      });
      beam.position.z = 4.2;
      beam.visible = false;
      car.add(beam);
      return { id: c.id, car, paint, beam, name, stand, loaded: false };
    });

    let loadIdx = 0;
    const loadNext = () => {
      if (loadIdx >= bays.length) return;
      const b = bays[loadIdx++];
      loader.load(
        `/cars/${b.id}.glb`,
        (g) => {
          g.scene.traverse((o) => {
            if (o instanceof THREE.Mesh && isPaint(o)) o.material = b.paint;
          });
          b.car.remove(b.stand);
          b.car.add(g.scene);
          b.loaded = true;
          loadNext();
        },
        undefined,
        () => {
          b.loaded = true;
          loadNext();
        },
      );
    };
    loadNext();

    let width = 0,
      height = 0,
      tall = false,
      mouse = 0,
      eye = 0;

    const layout = () => {
      tall = innerWidth < innerHeight;
      bays.forEach((b, i) => {
        const n = i - 3;
        b.car.position.set(tall ? -1.6 : n * 3, 0, tall ? n * 2.7 : -2.5);
        b.car.rotation.y = tall ? Math.PI / 2 : 0;
        b.name.position.set(0, 0.02, tall ? 0 : 3.6);
      });
      title.position.z = tall ? -11.5 : 4.5;
      title.scale.setScalar(tall ? 0.45 : 1);
    };

    let visible = false;
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    seen.observe(root.current!);

    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const point = (e: PointerEvent) => {
      mouse = calm ? 0 : (e.clientX / innerWidth - 0.5) * 6;
    };
    addEventListener("pointermove", point);

    const ray = new THREE.Raycaster();
    const pick = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - r.left) / r.width) * 2 - 1,
          1 - ((e.clientY - r.top) / r.height) * 2,
        ),
        camera,
      );
      let closest = -1,
        minDist = Infinity;
      bays.forEach((b, i) => {
        const d = ray.ray.distanceToPoint(b.car.position);
        if (d < minDist) {
          minDist = d;
          closest = i;
        }
      });
      if (closest >= 0 && minDist < 5) goTo(closest);
    };
    el.addEventListener("click", pick);

    let frame = 0;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      if (!visible) return;
      if (el.clientWidth !== width || el.clientHeight !== height) {
        width = el.clientWidth;
        height = el.clientHeight;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        layout();
      }
      const r = root.current!.getBoundingClientRect();
      const k = THREE.MathUtils.clamp(-r.top / (r.height - innerHeight), 0, 1);
      if (k < 0.3) sky.lerpColors(day, dusk, k / 0.3);
      else sky.lerpColors(dusk, night, Math.min((k - 0.3) / 0.25, 1));
      const dark = THREE.MathUtils.smoothstep(k, 0.25, 0.5);
      ambient.intensity = 2 - dark * 1.4;
      sun.intensity = 2 - dark * 1.7;
      sun.position.set(2 + k * 12, 10 - k * 8, 3);
      title.material.color.lerpColors(ink, pale, dark);
      bays.forEach((b, i) => {
        const on = k > 0.45 + i * 0.065;
        b.beam.visible = on;
        b.name.material.color.lerpColors(ink, pale, dark);
        b.name.material.opacity = on || k < 0.3 ? 1 : 0.35;
        b.paint.color.set(paintStore.get()[b.id].color);
        b.car.visible = b.loaded && Math.abs(b.car.position.x - eye) < 14;
      });

      const distance = tall
        ? Math.max(27 / 0.536, 10 / (0.536 * camera.aspect))
        : Math.max(14 / 0.536, 22 / (0.536 * camera.aspect));
      eye += (mouse - eye) * 0.05;
      camera.position.set(0, distance, tall ? 0 : 0.6);
      const pixels = height / (0.536 * distance);
      camera.setViewOffset(width, height, -eye * pixels, 0, width, height);
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      removeEventListener("pointermove", point);
      el.removeEventListener("click", pick);
      renderer.dispose();
      // Use the captured `el` — it's the canvas this effect attached to,
      // regardless of what `canvas.current` points to when the timeout fires.
      setTimeout(() => {
        if (!el.isConnected) renderer.forceContextLoss();
      });
    };
  }, []);

  return (
    <section id="all" ref={root} className="h-[300vh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas
          ref={canvas}
          aria-label="All seven cars seen from above"
          className="block size-full cursor-pointer"
        />
        <div className="absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-1.5 px-2">
          {cars.map((c, i) => (
            <button
              key={c.id}
              onClick={() => goTo(i)}
              className="cursor-pointer border-0 bg-[#0b0d11cc] px-3 py-1.5 text-[0.8rem] text-white"
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
