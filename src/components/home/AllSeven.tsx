"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

import { carLoader, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { dpr, weak } from "@/lib/perf";
import { cars, paintStore } from "@/lib/cars";
import { standIn } from "@/lib/scene";

// Text or a headlight beam drawn once onto a flat plane.
function decal(
  w: number,
  h: number,
  paint: (g: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");

  c.width = 1024;
  c.height = Math.round((1024 * h) / w);

  const ctx = c.getContext("2d");

  if (!ctx) {
    throw new Error("Unable to create decal canvas context.");
  }

  paint(ctx);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;

  const material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);

  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;

  return mesh;
}

const words = (text: string, w: number, h: number) =>
  decal(w, h, (g) => {
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";

    g.font = `900 ${
      g.canvas.height * 0.8
    }px ${getComputedStyle(document.body).fontFamily}`;

    g.fillText(text, 512, g.canvas.height / 2, 1000);
  });

function goTo(i: number) {
  const hall = document.getElementById("all");

  if (!hall) return;

  const top = hall.getBoundingClientRect().top + window.scrollY;

  const p = Math.max(0.02, Math.min(1, i / Math.max(1, cars.length - 1)));

  window.scrollTo({
    top: top + p * (hall.offsetHeight - window.innerHeight),
    behavior: "smooth",
  });
}

export default function AllSeven() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const section = root.current;

    if (!el || !section) return;

    let renderer: View;

    try {
      renderer = new View({
        canvas: el,
        antialias: !weak(),
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(dpr(), 1));

    // --------------------------------
    // SCENE
    // --------------------------------

    const scene = new THREE.Scene();

    const sky = new THREE.Color("#e9edf2");
    scene.background = sky;

    // Environment colors
    const day = new THREE.Color("#e9edf2");
    const dusk = new THREE.Color("#c58b72");
    const night = new THREE.Color("#080d18");

    // Typography colors
    const ink = new THREE.Color("#0b0d11");
    const pale = new THREE.Color("#e5efff");

    // Light colors
    const dayLight = new THREE.Color("#ffffff");
    const sunsetLight = new THREE.Color("#ffc49a");
    const nightLight = new THREE.Color("#9bbcff");

    // --------------------------------
    // CAMERA
    // --------------------------------

    const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);

    camera.rotation.x = -Math.PI / 2;

    // --------------------------------
    // LIGHTING
    // --------------------------------

    const ambient = new THREE.HemisphereLight("#eaf2ff", "#737987", 1.8);

    const sun = new THREE.DirectionalLight("#ffffff", 2.2);

    sun.position.set(4, 12, 6);

    const nightFill = new THREE.DirectionalLight("#8eafff", 0);

    nightFill.position.set(-8, 7, -6);

    const nightRim = new THREE.DirectionalLight("#b8caff", 0);

    nightRim.position.set(5, 4, -10);

    scene.add(ambient, sun, nightFill, nightRim);

    // --------------------------------
    // TITLE
    // --------------------------------

    const title = words("All seven", 20, 4);

    scene.add(title);

    // --------------------------------
    // CAR LOADING
    // --------------------------------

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

      // Headlight beams
      const beam = decal(2.4, 4, (g) => {
        const h = g.canvas.height;

        const fade = g.createLinearGradient(0, 0, 0, h);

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

      return {
        id: c.id,
        car,
        paint,
        beam,
        name,
        stand,
        loaded: false,
      };
    });

    // Load models sequentially
    let loadIdx = 0;
    let disposed = false;

    const loadNext = () => {
      if (disposed || loadIdx >= bays.length) return;

      const b = bays[loadIdx++];

      loader.load(
        `/cars/${b.id}.glb`,

        (g) => {
          if (disposed) {
            g.scene.traverse((o) => {
              if (o instanceof THREE.Mesh) {
                o.geometry.dispose();

                const materials = Array.isArray(o.material)
                  ? o.material
                  : [o.material];

                materials.forEach((m) => m.dispose());
              }
            });

            return;
          }

          g.scene.traverse((o) => {
            if (o instanceof THREE.Mesh && isPaint(o)) {
              o.material = b.paint;
            }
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

    // --------------------------------
    // RESPONSIVE LAYOUT
    // --------------------------------

    let width = 0;
    let height = 0;
    let tall = false;

    const layout = () => {
      tall = width < height;

      bays.forEach((b, i) => {
        const n = i - 3;

        b.car.position.set(tall ? -1.6 : n * 3, 0, tall ? n * 2.7 : -2.5);

        b.car.rotation.y = tall ? Math.PI / 2 : 0;

        b.name.position.set(0, 0.02, tall ? 0 : 3.6);
      });

      title.position.z = tall ? -11.5 : 4.5;

      title.scale.setScalar(tall ? 0.45 : 1);
    };

    // --------------------------------
    // VISIBILITY
    // --------------------------------

    let visible = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0 },
    );

    observer.observe(section);

    // --------------------------------
    // CAR INTERACTION
    // --------------------------------

    const ray = new THREE.Raycaster();

    const pointer = new THREE.Vector2();

    const pick = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();

      pointer.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );

      ray.setFromCamera(pointer, camera);

      let closest = -1;
      let minDist = Infinity;

      bays.forEach((b, i) => {
        const d = ray.ray.distanceToPoint(b.car.position);

        if (d < minDist) {
          minDist = d;
          closest = i;
        }
      });

      if (closest >= 0 && minDist < 5) {
        goTo(closest);
      }
    };

    el.addEventListener("click", pick);

    // --------------------------------
    // ANIMATION
    // --------------------------------

    let frame = 0;

    const draw = () => {
      frame = requestAnimationFrame(draw);

      if (!visible) return;

      // Resize canvas
      if (el.clientWidth !== width || el.clientHeight !== height) {
        width = el.clientWidth;
        height = el.clientHeight;

        renderer.setSize(width, height, false);

        camera.aspect = width / height;

        camera.updateProjectionMatrix();

        layout();
      }

      // Scroll progress
      const rect = section.getBoundingClientRect();

      const maxScroll = Math.max(1, rect.height - window.innerHeight);

      const k = THREE.MathUtils.clamp(-rect.top / maxScroll, 0, 1);

      // --------------------------------
      // DAY -> SUNSET -> NIGHT
      // --------------------------------

      const dayToSunset = THREE.MathUtils.smoothstep(k, 0.15, 0.48);

      const sunsetToNight = THREE.MathUtils.smoothstep(k, 0.52, 0.85);

      // Background transition
      sky.copy(day).lerp(dusk, dayToSunset);

      sky.lerp(night, sunsetToNight);

      // Light color transition
      sun.color.copy(dayLight).lerp(sunsetLight, dayToSunset);

      sun.color.lerp(nightLight, sunsetToNight);

      // Main light intensity
      sun.intensity = THREE.MathUtils.lerp(2.2, 1.15, sunsetToNight);

      // Ambient lighting
      ambient.intensity = THREE.MathUtils.lerp(1.8, 0.85, sunsetToNight);

      // Blue night illumination
      nightFill.intensity = sunsetToNight * 1.1;

      nightRim.intensity = sunsetToNight * 0.75;

      // Light positioning
      sun.position.set(4, 12 - sunsetToNight * 3, 6);

      // Title transition
      title.material.color.lerpColors(ink, pale, sunsetToNight);

      // --------------------------------
      // CARS
      // --------------------------------

      bays.forEach((b, i) => {
        const on = k > 0.45 + i * 0.065;

        b.beam.visible = on;

        b.name.material.color.lerpColors(ink, pale, sunsetToNight);

        b.name.material.opacity = on || k < 0.3 ? 1 : 0.35;

        const storedPaint = paintStore.get()[b.id];

        if (storedPaint) {
          b.paint.color.set(storedPaint.color);
        }

        b.car.visible = b.loaded && Math.abs(b.car.position.x) < 14;
      });

      // --------------------------------
      // CAMERA POSITION
      // --------------------------------

      const distance = tall
        ? Math.max(27 / 0.536, 10 / (0.536 * camera.aspect))
        : Math.max(14 / 0.536, 22 / (0.536 * camera.aspect));

      // Fixed centered camera.
      // No mouse-based horizontal shifting.
      camera.position.set(0, distance, tall ? 0 : 0.6);

      camera.clearViewOffset();

      renderer.render(scene, camera);
    };

    frame = requestAnimationFrame(draw);

    // --------------------------------
    // CLEANUP
    // --------------------------------

    return () => {
      disposed = true;

      cancelAnimationFrame(frame);

      observer.disconnect();

      el.removeEventListener("click", pick);

      renderer.dispose();

      // Dispose resources owned by this scene.
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();

          const materials = Array.isArray(o.material)
            ? o.material
            : [o.material];

          materials.forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });

      if (!el.isConnected) {
        renderer.forceContextLoss();
      }
    };
  }, []);

  return (
    <section id="all" ref={root} className="relative h-[300vh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <canvas
          ref={canvas}
          aria-label="All seven cars seen from above"
          className="block size-full cursor-pointer"
        />

        {/* Car navigation */}
        <div className="absolute inset-x-0 bottom-3 flex flex-wrap justify-center gap-1.5 px-2">
          {cars.map((c, i) => (
            <button
              key={c.id}
              onClick={() => goTo(i)}
              className="
                cursor-pointer
                border border-white/10
                bg-[#0b0d11cc]
                px-3 py-1.5
                text-[0.8rem]
                text-white
                backdrop-blur-md
                transition-colors
                hover:border-white/40
                hover:bg-white/15
              "
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
