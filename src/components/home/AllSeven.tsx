"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { carLoader, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { weak } from "@/lib/perf";
import { ratio, changes } from "@/lib/frames";
import { cars, paintStore } from "@/lib/cars";
import { standIn } from "@/lib/scene";

// World units: 1 unit = 100px of the 1920x1080 design, seen from above.
type Paint = (g: CanvasRenderingContext2D, w: number, h: number) => void;

function decal(w: number, h: number, paint: Paint, glow = false, res = 1024) {
  const c = document.createElement("canvas");
  c.width = res;
  c.height = Math.round((res * h) / w);
  paint(c.getContext("2d")!, c.width, c.height);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

// Soft round light
const halo =
  (color: string): Paint =>
  (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.scale(1, h / w);
    const fade = g.createRadialGradient(0, 0, 0, 0, 0, w / 2);
    fade.addColorStop(0, color);
    fade.addColorStop(1, "transparent");
    g.fillStyle = fade;
    g.fillRect(-w / 2, -w / 2, w, w);
  };

const shade: Paint = (g, w, h) => {
  g.shadowColor = "#000a";
  g.shadowBlur = w * 0.14;
  g.shadowOffsetX = w;
  g.beginPath();
  g.roundRect(-w * 0.78, h * 0.12, w * 0.56, h * 0.76, w * 0.2);
  g.fill();
};

// V-shaped pair, drawn for a plane BEAM_W wide with the lamps LAMP_X from its centre
const BEAM_W = 4.4,
  BEAM_L = 4.2,
  LAMP_X = 0.58,
  SPREAD = 0.55, // how far each beam leans outward: raise for a wider V
  END_HALF = 0.62; // half-width of each beam at its far end

const beams: Paint = (g, w, h) => {
  const px = w / BEAM_W;
  const fade = g.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, "rgba(255,248,232,0.5)");
  fade.addColorStop(0.55, "rgba(255,248,232,0.16)");
  fade.addColorStop(1, "rgba(255,248,232,0)");
  g.fillStyle = fade;
  g.filter = "blur(5px)";
  for (const side of [-1, 1]) {
    const start = w / 2 + side * LAMP_X * px;
    const end = start + side * SPREAD * px;
    g.beginPath();
    g.moveTo(start - 0.07 * px, 0);
    g.lineTo(start + 0.07 * px, 0);
    g.lineTo(end + END_HALF * px, h);
    g.lineTo(end - END_HALF * px, h);
    g.fill();
  }
};

// Text whose capitals are `cap` of the plane's height, squeezed or stretched to `fill` its width
const words = (
  text: string,
  w: number,
  h: number,
  family: string,
  cap: number,
  fill?: number,
) =>
  decal(
    w,
    h,
    (g, cw, ch) => {
      g.font = `900 ${(ch * cap) / 0.72}px ${family}`;
      if ("fontStretch" in g) g.fontStretch = "expanded";
      g.fillStyle = "#fff";
      g.textAlign = "center";
      const sx = fill ? (cw * fill) / g.measureText(text).width : 1;
      g.translate(cw / 2, (ch * (1 + cap)) / 2);
      g.scale(sx, 1);
      g.fillText(text, 0, 0);
    },
    false,
    w > 10 ? 2048 : 512,
  );

const flat = (w: number, h: number, x: number, z: number) => {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.01, z);
  return mesh;
};

// Same length for every model, centred, wheels on the floor
const fit = (model: THREE.Object3D) => {
  const size = new THREE.Box3()
    .setFromObject(model)
    .getSize(new THREE.Vector3());
  model.scale.multiplyScalar(3.9 / Math.max(size.x, size.z));
  const box = new THREE.Box3().setFromObject(model);
  const mid = box.getCenter(new THREE.Vector3());
  model.position.x -= mid.x;
  model.position.z -= mid.z;
  model.position.y -= box.min.y;
};

// Same picture, own opacity: the texture is painted and uploaded only once
const copy = (mesh: ReturnType<typeof decal>) =>
  new THREE.Mesh(mesh.geometry, mesh.material.clone());

const whenIdle = (fn: () => void) => {
  if ("requestIdleCallback" in window)
    requestIdleCallback(fn, { timeout: 600 });
  else setTimeout(fn, 120);
};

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
  const hint = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = canvas.current!;
    const section = root.current!;
    let renderer: View;
    try {
      renderer = new View({ canvas: el, antialias: !weak() });
    } catch {
      return;
    }
    renderer.setPixelRatio(ratio());

    const scene = new THREE.Scene();
    const sky = new THREE.Color();
    scene.background = sky;

    // Reflections make the paint and glass look glossy
    let env: THREE.WebGLRenderTarget | undefined;
    if (renderer instanceof THREE.WebGLRenderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      env = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = env.texture;
      pmrem.dispose();
    }

    const ambient = new THREE.HemisphereLight("#ffffff", "#555a66", 1);
    const sun = new THREE.DirectionalLight("#ffffff", 2);
    sun.position.set(-6, 12, -4);
    const rim = new THREE.DirectionalLight("#9bb8ff", 0);
    rim.position.set(8, 5, 6);
    scene.add(ambient, sun, rim);

    const camera = new THREE.PerspectiveCamera(30, 1, 1, 200);
    camera.rotation.x = -Math.PI / 2;

    // Lighter patch of tarmac at night
    const floor = decal(30, 16, halo("rgba(160,165,175,0.45)"));
    floor.position.set(0, -0.02, 3.5);
    floor.renderOrder = -2;
    scene.add(floor);

    const family = getComputedStyle(el).fontFamily;
    const title = new THREE.Group();
    scene.add(title);
    let titleMesh: ReturnType<typeof words> | undefined;

    const master = {
      shadow: decal(2.9, 4.8, shade, false, 256),
      tail: decal(2.8, 1.9, halo("rgba(255,20,30,0.75)"), true, 256),
      beam: decal(BEAM_W, BEAM_L, beams, true, 512),
      lamp: decal(0.6, 0.45, halo("rgba(255,255,255,0.95)"), true, 128),
    };
    for (const m of Object.values(master)) m.rotation.x = -Math.PI / 2;
    const flatten = (m: THREE.Mesh) => {
      m.rotation.x = -Math.PI / 2;
      return m as ReturnType<typeof decal>;
    };

    const loader = carLoader();
    const bays = cars.map((c, i) => {
      const paint = new THREE.MeshPhysicalMaterial({
        metalness: 0.35,
        roughness: 0.25,
        clearcoat: 1,
      });
      const bay = new THREE.Group();
      const car = new THREE.Group();
      const stand = standIn(paint);
      car.add(stand);

      const shadow = flatten(copy(master.shadow));
      shadow.position.set(0.22, 0.005, 0.18);

      const tail = flatten(copy(master.tail));
      tail.position.set(0, 0.008, -1.85);

      const beam = flatten(copy(master.beam));
      beam.renderOrder = 2;

      const lamps = [-0.62, 0.62].map((x) => {
        const lamp = flatten(copy(master.lamp));
        lamp.position.set(x, 0.55, 1.7);
        lamp.material.depthTest = false;
        lamp.renderOrder = 3;
        return lamp;
      });

      // Parking lines and the faint stripes above each bay
      const lines = (i === cars.length - 1 ? [-1.28, 1.28] : [-1.28]).flatMap(
        (x) => [flat(0.06, 4.42, x, 0.06), flat(0.42, 0.07, x, 2.27)],
      );
      const stripes = [-0.64, 0.64].map((x) => flat(0.14, 2.6, x, -3.5));

      bay.add(shadow, tail, car, beam, ...lamps, ...lines, ...stripes);
      scene.add(bay);

      const label = new THREE.Group();
      scene.add(label);

      return {
        id: c.id,
        name: c.name,
        bay,
        car,
        stand,
        paint,
        shadow,
        tail,
        beam,
        lamps,
        lines,
        stripes,
        label,
        text: undefined as ReturnType<typeof words> | undefined,
        glow: 0,
        // Headlight position, measured from the model once it loads
        head: new THREE.Vector3(LAMP_X, 0.55, 1.7),
      };
    });

    let disposed = false;

    // Draw the lettering once the web font is ready
    document.fonts
      .load(`900 100px ${family}`)
      .catch(() => [])
      .then(() => {
        if (disposed) return;
        titleMesh = words("All seven", 18.2, 3.6, family, 0.69, 0.99);
        title.add(titleMesh);
        for (const b of bays) {
          b.text = words(b.name, 2.5, 0.6, family, 0.52);
          b.label.add(b.text);
        }
        whenIdle(warm);
      });

    let loadIdx = 0;
    const loadNext = () => {
      if (disposed || loadIdx >= bays.length) return;
      const b = bays[loadIdx++];
      loader.load(
        `/cars/${b.id}.glb`,
        (g) => {
          if (disposed) return;
          g.scene.traverse((o) => {
            if (o instanceof THREE.Mesh && isPaint(o)) o.material = b.paint;
          });
          fit(g.scene);
          const size = new THREE.Box3()
            .setFromObject(g.scene)
            .getSize(new THREE.Vector3());
          b.head.set(size.x * 0.3, size.y * 0.45, size.z / 2 - 0.25);
          // Prepare shaders in the background before the car is first drawn
          const show = () => {
            if (disposed) return;
            b.car.remove(b.stand);
            b.car.add(g.scene);
            warm();
            whenIdle(loadNext); // one model at a time, between scroll frames
          };
          if (renderer instanceof THREE.WebGLRenderer)
            renderer.compileAsync(g.scene, camera, scene).then(show, show);
          else show();
        },
        undefined,
        (err) => {
          console.error(`Could not load /cars/${b.id}.glb`, err);
          whenIdle(loadNext);
        },
      );
    };
    whenIdle(loadNext);

    let width = 0,
      height = 0;

    const layout = () => {
      const tall = width < height;
      bays.forEach((b, i) => {
        const n = i - 3;
        b.bay.position.set(
          tall ? -1.6 : n * 2.56,
          0,
          tall ? n * 2.5 + 1.5 : -2.45,
        );
        b.bay.rotation.y = tall ? Math.PI / 2 : 0;
        b.label.position.set(
          tall ? 2.6 : n * 2.56,
          0.02,
          tall ? n * 2.5 + 1.5 : 0.38,
        );
        for (const m of [...b.lines, ...b.stripes]) m.visible = !tall;
      });
      title.position.set(0, 0.015, tall ? -8.8 : 2.76);
      title.scale.setScalar(tall ? 0.48 : 1);

      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      const visible = tall
        ? Math.max(21, 9.4 / camera.aspect)
        : Math.max(10.8, 19.2 / camera.aspect);
      camera.position.set(
        0,
        visible / (2 * Math.tan(THREE.MathUtils.degToRad(15))),
        0,
      );
    };

    const resize = () => {
      if (el.clientWidth === width && el.clientHeight === height) return;
      width = el.clientWidth;
      height = el.clientHeight;
      renderer.setSize(width, height, false);
      layout();
    };

    // Draw once while still off screen, so models and textures reach the graphics card early
    const warm = () => {
      if (disposed || visible || !el.clientWidth || !el.clientHeight) return;
      resize();
      renderer.render(scene, camera);
    };

    let visible = false;
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
    });
    observer.observe(section);

    const ray = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pick = (e: MouseEvent) => {
      const r = el.getBoundingClientRect();
      pointer.set(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
      ray.setFromCamera(pointer, camera);
      const hit = bays.findIndex(
        (b) => ray.ray.distanceToPoint(b.bay.position) < 1.5,
      );
      if (hit >= 0) goTo(hit);
    };
    el.addEventListener("click", pick);

    const color = (day: string, night: string) => {
      const a = new THREE.Color(day),
        b = new THREE.Color(night);
      return (out: THREE.Color, t: number) => out.lerpColors(a, b, t);
    };
    const skyTint = color("#eef0f3", "#16181e");
    const ink = color("#0b0d11", "#f4f5f7");
    const nameInk = color("#5b6472", "#eef1f6");
    const lineInk = color("#bcc1ca", "#4b4f58");
    const sunTint = color("#ffffff", "#aebfe6");

    let frame = 0,
      last = performance.now();
    const changed = changes();

    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!visible) return;

      resize();

      const rect = section.getBoundingClientRect();
      const k = THREE.MathUtils.clamp(
        -rect.top / Math.max(1, rect.height - innerHeight),
        0,
        1,
      );
      const n = THREE.MathUtils.smoothstep(k, 0.2, 0.65);
      const mix = THREE.MathUtils.lerp;

      // Redraw only when scroll, size, lamps, paint or loaded content changed
      const state = bays.map(
        (b) =>
          `${!b.stand.parent} ${b.glow.toFixed(3)} ${paintStore.get()[b.id]?.color}`,
      );
      if (
        !changed(`${k.toFixed(4)} ${width} ${height} ${!!titleMesh} ${state}`)
      )
        return;

      skyTint(sky, n);
      sunTint(sun.color, n);
      sun.intensity = mix(2, 0.8, n);
      ambient.intensity = mix(1, 0.35, n);
      rim.intensity = n * 0.9;
      scene.environmentIntensity = mix(0.8, 0.3, n);
      floor.material.opacity = n;
      if (titleMesh) ink(titleMesh.material.color, n);
      if (hint.current)
        hint.current.style.color = n > 0.5 ? "#f4f5f7" : "#0b0d11";

      const paints = paintStore.get();
      bays.forEach((b, i) => {
        // Headlights come on one after another
        const on = k > 0.38 + i * 0.05 ? 1 : 0;
        b.glow += (on - b.glow) * Math.min(1, dt * 8);
        b.lamps.forEach((l, side) =>
          l.position.set((side ? 1 : -1) * b.head.x, b.head.y, b.head.z),
        );
        // The floor is lower than the lamps, so nudge the beams to line up on screen
        const lift = b.head.y / (camera.position.y - b.head.y);
        const nudge = width < height ? 0 : b.bay.position.x * lift;
        b.beam.position.set(nudge, 0.03, b.head.z + BEAM_L / 2);
        b.beam.scale.x = b.head.x / LAMP_X;
        b.beam.material.opacity = b.glow;
        b.tail.material.opacity = b.glow;
        for (const l of b.lamps) l.material.opacity = b.glow;
        b.shadow.material.opacity = 1 - n * 0.6;
        for (const l of b.lines) lineInk(l.material.color, n);
        for (const s of b.stripes) {
          s.material.color.set("#d9dce2");
          s.material.opacity = (1 - n) * 0.7;
        }
        if (b.text) nameInk(b.text.material.color, n);
        if (paints[b.id]) b.paint.color.set(paints[b.id].color);
      });

      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      el.removeEventListener("click", pick);
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          for (const m of [o.material].flat()) {
            m.map?.dispose();
            m.dispose();
          }
        }
      });
      env?.dispose();
      renderer.dispose();
      if (!el.isConnected) renderer.forceContextLoss();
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

        <p
          ref={hint}
          className="pointer-events-none absolute bottom-[7svh] left-(--edge) m-0 text-base font-medium text-[#0b0d11]"
        >
          Pick a car to walk around it.
        </p>

        {/* Hidden until focused, so keyboard users can still pick a car */}
        <div className="sr-only focus-within:not-sr-only focus-within:absolute focus-within:inset-x-0 focus-within:bottom-2 focus-within:flex focus-within:justify-center focus-within:gap-1.5">
          {cars.map((c, i) => (
            <button
              key={c.id}
              onClick={() => goTo(i)}
              className="cursor-pointer border-0 bg-[#0b0d11] px-3 py-1.5 text-[0.8rem] text-white"
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
