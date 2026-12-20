"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { buildCar, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { dpr, weak } from "@/lib/perf";
import { cars, paintStore } from "@/lib/cars";
import { standIn } from "@/lib/scene";
import Button from "@/components/ui/Button";

// Check every figure against the maker's own numbers before publishing.
// "gt2" is the Maserati GT3 and "911" the 911 GT3: their figures below are carried over from other versions of those cars.
const shown = [
  { id: "gt2", big: "500", label: "Downforce at 280 km/h", value: "500 kg" },
  { id: "sf90", big: "390", label: "Downforce at 250 km/h", value: "390 kg" },
  { id: "911", big: "0.33", label: "Drag, Cd", value: "0.33" },
  { id: "i8", big: "0.26", label: "Drag, Cd", value: "0.26" },
];

// Hand-shaped air, not a simulation: lines lift over a car-sized bump and ripple behind it.
// Indexed lines (each point stored once) keep the geometry small.
function smoke(lines: number, steps: number) {
  const pos = new Float32Array(lines * (steps + 1) * 3);
  const data = new Float32Array(lines * (steps + 1) * 2);
  const index = new Uint32Array(lines * steps * 2);
  let p = 0,
    d = 0,
    n = 0;
  for (let i = 0; i < lines; i++) {
    const y0 = 0.1 + Math.random() ** 1.5 * 3.4;
    const z = (Math.random() - 0.5) * 5;
    const seed = Math.random();
    const near = Math.exp(-((z / 1.4) ** 4));
    const base = i * (steps + 1);
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const x = -11 + u * 22;
      const lift =
        1.45 *
        Math.exp(-(((x - 0.2) / 2.3) ** 4)) *
        Math.exp(-y0 * 0.55) *
        near;
      const wake =
        x > 2.2
          ? Math.sin(x * 3 + seed * 9) *
            0.12 *
            near *
            Math.min(x - 2.2, 2) *
            Math.exp(-y0)
          : 0;
      pos[p++] = x;
      pos[p++] = y0 + lift + wake;
      pos[p++] = z;
      data[d++] = u;
      data[d++] = seed;
      if (s < steps) {
        index[n++] = base + s;
        index[n++] = base + s + 1;
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("data", new THREE.BufferAttribute(data, 2));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { time: { value: 0 } },
    vertexShader: `attribute vec2 data; varying vec2 d;
      void main() { d = data; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float time; varying vec2 d;
      void main() {
        float puff = pow(fract(d.x * 2.0 - time * 0.55 + d.y), 3.0);
        float ends = smoothstep(0.0, 0.1, d.x) * smoothstep(1.0, 0.85, d.x);
        gl_FragColor = vec4(mix(vec3(0.25, 0.55, 1.0), vec3(0.85, 0.92, 1.0), puff), (0.06 + puff * 0.45) * ends);
      }`,
  });
  return new THREE.LineSegments(geo, mat);
}

export default function Tunnel() {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(0);
  const [pressure, setPressure] = useState(false);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState<number[]>([]); // which cars have been built so far
  const live = useRef({ index: 0, pressure: false });

  // Mirror the pressure toggle into the ref after commit, so the draw loop sees it
  // without ever writing a ref during render.
  useEffect(() => {
    live.current.pressure = pressure;
  }, [pressure]);
  const wake = useRef(() => {});
  const item = shown[index];
  const car = cars.find((c) => c.id === item.id)!;
  const isReady = ready.includes(index);

  useEffect(() => wake.current(), [index]); // a scroll to a new car re-orders the build queue

  useEffect(() => {
    // The car follows the scroll position at once: no waiting for a frame, or for React.
    const pick = () => {
      if (!root.current) return;
      const box = root.current.getBoundingClientRect();
      const p = THREE.MathUtils.clamp(
        -box.top / (box.height - innerHeight),
        0,
        1,
      );
      const idx = Math.min(shown.length - 1, Math.floor(p * shown.length));
      if (idx === live.current.index) return;
      live.current.index = idx;
      setIndex(idx); // only for the text
      wake.current();
    };
    addEventListener("scroll", pick, { passive: true });
    addEventListener("resize", pick);
    const stop = () => {
      removeEventListener("scroll", pick);
      removeEventListener("resize", pick);
    };

    let renderer: View;
    try {
      renderer = new View({
        canvas: canvas.current!,
        antialias: !weak(),
        alpha: true,
      });
    } catch {
      queueMicrotask(() => setFailed(true));
      return stop;
    }
    renderer.setPixelRatio(dpr());
    renderer.localClippingEnabled = true;

    const own: { dispose(): void }[] = [];
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 100);
    scene.add(new THREE.HemisphereLight("#cfe0ff", "#0a1024", 2));
    const sun = new THREE.DirectionalLight("#ffffff", 2.5);
    sun.position.set(-4, 6, 5);
    scene.add(sun);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.24, 96),
      new THREE.MeshBasicMaterial({ color: "#46689f" }),
    );
    ring.rotation.x = -Math.PI / 2;
    scene.add(ring);
    own.push(ring.geometry, ring.material as THREE.Material);
    const air = smoke(weak() ? 160 : 260, 72);
    scene.add(air);
    own.push(air.geometry, air.material as THREE.Material);

    const front = new THREE.Plane(new THREE.Vector3(-1, 0, 0), -3);
    const heat = new THREE.ShaderMaterial({
      vertexShader: `varying vec3 n; void main() { n = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 n; void main() {
        vec3 c = mix(vec3(0.82), vec3(0.1, 0.35, 1.0), smoothstep(0.3, 1.0, n.y));
        c = mix(c, vec3(1.0, 0.12, 0.15), smoothstep(0.3, 0.9, -n.x));
        gl_FragColor = vec4(c * (0.75 + 0.25 * abs(n.z)), 1.0); }`,
    });
    own.push(heat);

    // Each car gets its own materials so the reveal's clipping never leaks into other sections.
    const prepare = (o: THREE.Object3D, paint: THREE.Material) =>
      o.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return;
        if (m.material !== paint)
          m.material = isPaint(m)
            ? paint
            : (m.material as THREE.Material).clone();
        (m.material as THREE.Material).clippingPlanes = [front];
        m.userData.real = m.material;
        m.userData.own = true;
      });

    const models = shown.map(({ id }) => {
      const paint = new THREE.MeshStandardMaterial({
        metalness: 0.5,
        roughness: 0.35,
      }); // cheaper than clearcoat paint
      own.push(paint);
      const holder = new THREE.Group();
      holder.rotation.y = -Math.PI / 2;
      holder.visible = false;
      scene.add(holder);
      return { id, holder, paint, ready: false, color: "", applied: "" };
    });

    // One car at a time: the one on screen first, then the others in the background, each after a pause.
    let alive = true,
      building = false;
    const pump = async () => {
      if (building) return;
      building = true;
      try {
        while (alive) {
          const k = [live.current.index, ...models.keys()].find(
            (i) => !models[i].ready,
          );
          if (k === undefined) break;
          const m = models[k];
          try {
            const g = await buildCar(m.id);
            prepare(g, m.paint);
            m.holder.add(g);
          } catch (e) {
            console.error("Wind tunnel: could not build", m.id, e);
            const g = standIn(m.paint); // only if the model file is missing or broken
            prepare(g, m.paint);
            m.holder.add(g);
          }
          m.ready = true;
          if (alive) setReady((r) => [...r, k]);
          await new Promise((r) => setTimeout(r, 250)); // breathing room before the next one
        }
      } finally {
        building = false; // so a later scroll can always restart the queue
      }
    };
    wake.current = () => {
      pump();
    };
    pump();

    let visible = false;
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    seen.observe(root.current!);

    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const slow = weak();
    let ratio = Math.min(dpr(), 1); // sharpness steps down by itself if frames come late
    renderer.setPixelRatio(ratio);
    let ema = 16,
      lag = 0,
      lastI = -1,
      lastReady = false;
    let frame = 0,
      last = 0,
      drawn = 0,
      time = 0,
      since = 0,
      width = 0,
      height = 0,
      warm = true;
    const warmAt = performance.now() + 2500;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      const gap = now - last;
      const dt = Math.min(gap / 1000, 0.05);
      last = now;
      if (!visible) {
        if (!warm || now < warmAt || !models[live.current.index].ready) return;
        warm = false; // one hidden frame so the first real view does not stall
      }
      pick(); // backup in case a scroll event was missed
      const i = live.current.index,
        hot = live.current.pressure,
        cur = models[i];
      if (slow && now - drawn < 32) return; // 30 frames a second is plenty on a phone
      drawn = now;

      if (visible) {
        ema = ema * 0.9 + Math.min(gap, 100) * 0.1;
        lag = ema > 26 ? lag + 1 : 0;
        if (lag > 25 && ratio > 0.6) {
          // late frames: draw fewer pixels
          ratio = Math.max(0.6, ratio - 0.2);
          renderer.setPixelRatio(ratio);
          width = 0;
          lag = 0;
          ema = 16;
        }
      }

      const c = canvas.current!;
      if (c.clientWidth !== width || c.clientHeight !== height) {
        width = c.clientWidth;
        height = c.clientHeight;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        const d = Math.max(8.5, 4.9 / (0.315 * camera.aspect));
        camera.position.set(0, d * 0.2, d);
        camera.lookAt(0, 1.5, 0);
        camera.updateProjectionMatrix();
      }

      // Only the current car is drawn. Its materials change only when the view (paint or pressure) changes.
      models.forEach((m, k) => {
        m.holder.visible = k === i && m.ready;
      });
      const view = hot ? "heat" : "paint";
      if (cur.ready && cur.applied !== view) {
        cur.applied = view;
        cur.holder.traverse((o) => {
          if (o instanceof THREE.Mesh && o.userData.own)
            o.material = hot ? heat : o.userData.real;
        });
      }
      if (i !== lastI || cur.ready !== lastReady) {
        lastI = i;
        lastReady = cur.ready;
        since = now;
      }
      const color = paintStore.get()[cur.id].color;
      if (color !== cur.color) {
        cur.color = color;
        cur.paint.color.set(color);
      }

      front.constant = calm ? 3 : Math.min(3, -3 + (now - since) / 330);
      if (!calm) time += dt;
      (air.material as THREE.ShaderMaterial).uniforms.time.value = time;
      renderer.render(scene, camera);
    };
    frame = requestAnimationFrame(draw);
    return () => {
      alive = false;
      stop();
      cancelAnimationFrame(frame);
      seen.disconnect();
      own.forEach((o) => o.dispose());
      renderer.dispose();
    };
  }, []);

  const jump = (i: number) => {
    const top = root.current!.getBoundingClientRect().top + scrollY;
    scrollTo({
      top:
        top +
        ((i + 0.5) / shown.length) * (root.current!.offsetHeight - innerHeight),
      behavior: "smooth",
    });
  };

  const bigNum =
    "pointer-events-none absolute top-[9%] w-full text-center font-black leading-none text-[#5f86c4] opacity-80 font-stretch-125% text-[clamp(6rem,24vw,26rem)] max-[800px]:top-[22%]";

  return (
    <section
      id="tunnel"
      ref={root}
      className="h-[400vh] bg-[#040c1f] text-white"
    >
      <div className="sticky top-0 h-svh overflow-hidden bg-[radial-gradient(ellipse_60%_45%_at_50%_68%,#0d2250_0%,#040c1f_70%)]">
        <p className={bigNum} aria-hidden="true">
          {item.big}
        </p>

        <canvas
          ref={canvas}
          aria-label={`${car.maker} ${car.name} in a wind tunnel`}
          className="relative block size-full"
        />

        <div className="absolute bottom-(--edge) left-(--edge) max-w-[min(440px,90%)]">
          <p className="mb-2 text-[0.85rem] text-[#9db8e6]">
            {item.label}
            <b className="ml-1.5 text-white">{item.value}</b>
          </p>
          <h3 className="text-[clamp(1.8rem,3.4vw,3.6rem)] leading-none font-extrabold font-stretch-125%">
            {car.maker} {car.name}
          </h3>
          <p className="max-w-[44ch]">
            {failed
              ? "3D is not available on this device."
              : !isReady
                ? "Getting the car ready…"
                : "The smoke and pressure colours are illustrations, not test data."}
          </p>
        </div>

        <div className="absolute right-(--edge) bottom-(--edge) flex items-center gap-3 max-[800px]:bottom-auto max-[800px]:top-18 max-[800px]:flex-wrap max-[800px]:justify-end">
          {pressure && (
            <div
              className="grid w-52.5 grid-cols-2 text-[0.72rem] text-[#cfe0ff] max-[800px]:hidden"
              aria-hidden="true"
            >
              <i className="col-span-full mb-1.5 h-1 bg-[linear-gradient(90deg,#1f5cff,#e8ecf5,#ff2a3a)]" />
              <span>Air pulls</span>
              <span className="text-right">Air pushes</span>
            </div>
          )}

          <Button
            variant="outline"
            size="md"
            onClick={() => setPressure(!pressure)}
            className="border-2 px-5 py-3"
          >
            {pressure ? "Show the paint" : "Show the pressure"}
          </Button>

          {shown.map((s, i) => (
            <Button
              key={s.id}
              variant="ghost"
              size="sm"
              aria-pressed={i === index}
              aria-label={`Show the ${s.id.toUpperCase()}`}
              onClick={() => jump(i)}
              className="border-b-2 border-b-transparent px-2 py-2 aria-pressed:border-b-current"
            >
              {s.id.toUpperCase()}
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}
