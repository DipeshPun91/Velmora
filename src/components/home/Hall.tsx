"use client";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { carLoader, isPaint } from "@/lib/loadCar";
import { View } from "@/lib/renderer";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { dpr, weak } from "@/lib/perf";
import { cars, paintStore, usePaints } from "@/lib/cars";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { standIn, facade, line, glow, mesh } from "@/lib/scene";
import { newView } from "@/lib/view";
import { boot } from "@/lib/boot";
import Studio from "./Studio";
import Button from "../ui/Button";

const GAP = 9;

export default function Hall() {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [stop, setStop] = useState(0);
  const [failed, setFailed] = useState(false);
  const paints = usePaints();
  const [open, setOpen] = useState(false);
  const enter = useRef(() => {});
  const [studio, setStudio] = useState(false);
  const view = useRef(newView());
  const scroller = useRef<Lenis | null>(null);

  // Sync the active car index outside of render.
  useEffect(() => {
    view.current.index = stop;
  }, [stop]);

  // Line the page up with a car's bay.
  const goTo = (i: number) => {
    const el = track.current;
    if (!el) return;
    const p = Math.max(0.02, i / (cars.length - 1));
    const top =
      el.getBoundingClientRect().top +
      scrollY +
      p * (el.offsetHeight - innerHeight);
    if (scroller.current)
      scroller.current.scrollTo(top, { immediate: true, force: true });
    else scrollTo(0, top);
    view.current.index = i;
    setStop(i);
  };

  const show = () => {
    goTo(stop);
    Object.assign(view.current, {
      on: true,
      yaw: 0.7,
      pitch: 0.2,
      zoom: 7,
      touched: performance.now(),
    });
    scroller.current?.stop();
    document.body.style.overflow = "hidden";
    setStudio(true);
  };

  const hide = () => {
    view.current.on = false;
    scroller.current?.start();
    document.body.style.overflow = "";
    setStudio(false);
  };

  const car = cars[stop];

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lenis = calm ? null : new Lenis();
    scroller.current = lenis;
    const smooth = (t: number) => lenis?.raf(t * 1000);
    lenis?.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(smooth);

    let progress = 0;
    const trigger = ScrollTrigger.create({
      trigger: track.current,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (s) => {
        progress = s.progress;
        if (progress > 0.01) enter.current();
        setStop(Math.round(progress * (cars.length - 1)));
      },
    });

    const done = () => {
      trigger.kill();
      gsap.ticker.remove(smooth);
      lenis?.destroy();
    };

    let renderer: View;
    try {
      renderer = new View({ canvas: canvas.current!, antialias: !weak() });
    } catch {
      queueMicrotask(() => setFailed(true));
      return done;
    }
    // Fewer pixels to fill on high-density screens
    renderer.setPixelRatio(Math.min(dpr(), weak() ? 1 : 1.25));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#060a14");
    scene.fog = new THREE.Fog("#060a14", 40, 90);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight("#dfe8ff", "#101014", 1.6));
    const sun = new THREE.DirectionalLight("#ffffff", 2);
    sun.position.set(3, 8, 5);
    scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 160),
      new THREE.MeshStandardMaterial({
        color: "#10131a",
        roughness: 0.2,
        metalness: 0.5,
        transparent: true,
        opacity: 0.72,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -30;
    scene.add(floor);

    const mirror = new Reflector(new THREE.PlaneGeometry(70, 160), {
      textureWidth: 256,
      textureHeight: 256,
      color: 0x777777,
    });
    mirror.visible = false;
    mirror.rotation.x = -Math.PI / 2;
    mirror.position.set(0, -0.02, -20);
    scene.add(mirror);
    floor.scale.x = 2.4;

    const front = facade(14);
    scene.add(front.g);

    const spots = [-11, -7.8, -4.4, 3.4, 6, 8.6, 11.2];
    const court: THREE.Group[] = [];

    // The hall is a plain rectangle: frames, a ceiling and two long light strips.
    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(14.4, 92),
      new THREE.MeshBasicMaterial({ color: "#0b0e16" }),
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 6.4, -30);
    scene.add(ceiling);

    for (const x of [-3.5, 3.5])
      mesh(scene, new THREE.BoxGeometry(0.1, 0.06, 88), glow, x, 6.3, -30);

    for (let i = 0; i < cars.length; i++) {
      const z = -i * GAP + 4.5;
      line(scene, -7, 0, -7, 6.3, z);
      line(scene, -7, 6.3, 7, 6.3, z);
      line(scene, 7, 6.3, 7, 0, z);
    }

    const loader = carLoader();
    const bays = cars.map((c, i) => {
      const side = i % 2 ? -1 : 1;
      const z = -i * GAP;

      const paint = new THREE.MeshPhysicalMaterial({
        metalness: 0.4,
        roughness: 0.3,
        clearcoat: 1,
      });
      const wall = new THREE.MeshBasicMaterial();
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), wall);
      panel.position.set(side * 6, 2, z);
      panel.rotation.y = (-side * Math.PI) / 2;
      scene.add(panel);

      const holder = new THREE.Group();
      holder.position.set(side * 2.5, 0, z);
      holder.rotation.y = -side * 0.6;
      scene.add(holder);

      const out = new THREE.Group();
      out.position.set(spots[i], 0, 20);
      out.scale.setScalar(0.62);
      out.rotation.y = spots[i] < 0 ? 0.6 : -0.6;
      scene.add(out);
      court.push(out);

      const bay = { id: c.id, paint, wall, side, holder, ready: false };

      loader.load(
        `/cars/${c.id}.glb`,
        (gltf) => {
          gltf.scene.traverse((o) => {
            if (o instanceof THREE.Mesh && isPaint(o)) o.material = paint;
          });
          holder.add(gltf.scene);
          out.add(clone(gltf.scene));
          bay.ready = true;
        },
        undefined,
        () => {
          holder.add(standIn(paint));
          out.add(standIn(paint));
          bay.ready = true;
        },
      );

      return bay;
    });

    let sized = "";
    const resize = () => {
      const { clientWidth: w, clientHeight: h } = canvas.current!;
      if (sized === `${w}x${h}`) return; // nothing changed, so keep the canvas
      sized = `${w}x${h}`;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.fov = w < h ? 68 : 45;
      camera.updateProjectionMatrix();
    };
    resize();
    addEventListener("resize", resize);

    let visible = true;
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    seen.observe(track.current!);

    const door = { t: calm ? 1 : 0 };
    if (calm) queueMicrotask(() => setOpen(true));
    let tween: gsap.core.Tween | undefined;
    enter.current = () => {
      if (tween || calm) return;
      setOpen(true);
      tween = gsap.to(door, { t: 1, duration: 3.2, ease: "none" });
    };

    const clamp = THREE.MathUtils.clamp;
    const ease = THREE.MathUtils.smoothstep;
    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();

    const bars = document.createElement("canvas");
    bars.width = 128;
    bars.height = 8;
    const pen = bars.getContext("2d")!;
    pen.fillStyle = "#333";
    pen.fillRect(0, 0, 128, 8);
    pen.fillStyle = "#fff";
    for (let x = 0; x < 128; x += 16) pen.fillRect(x, 0, 8, 8);
    const stripes = new THREE.CanvasTexture(bars);

    const el = canvas.current!;
    let drag: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => {
      if (view.current.on) {
        drag = { x: e.clientX, y: e.clientY };
        el.setPointerCapture(e.pointerId);
      }
    };
    const move = (e: PointerEvent) => {
      const v = view.current;
      if (!drag || !v.on) return;
      v.yaw -= (e.clientX - drag.x) * 0.008;
      v.pitch = THREE.MathUtils.clamp(
        v.pitch + (e.clientY - drag.y) * 0.004,
        0.05,
        1.5,
      );
      v.touched = performance.now();
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      drag = null;
    };
    const wheel = (e: WheelEvent) => {
      if (!view.current.on) return;
      e.preventDefault();
      view.current.zoom = THREE.MathUtils.clamp(
        view.current.zoom + e.deltaY * 0.005,
        5,
        10,
      );
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });

    const orbit = new THREE.Vector3();
    const centre = new THREE.Vector3();
    let near = 0;
    let yaw = 0.7;
    let pitch = 0.2;
    let at = 0;

    // The floor mirror draws the scene a second time, so keep distant cars out of it.
    const mirrorPass = mirror.onBeforeRender.bind(mirror);
    mirror.onBeforeRender = (r, sc, cam, ...rest) => {
      const was = bays.map((b) => b.holder.visible);
      bays.forEach((b, i) => {
        if (Math.abs(i - at) > 0.6) b.holder.visible = false;
      });
      mirrorPass(r, sc, cam, ...rest);
      bays.forEach((b, i) => {
        b.holder.visible = was[i];
      });
    };

    const color = new THREE.Color();
    let warmed = false;
    let lampState = "";

    const draw = () => {
      if (!visible) return;
      // Behind the splash: draw nothing, except one hidden frame once every car is ready,
      // so shaders, models and textures are prepared before the cars roll in.
      const warming = !boot.revealedAt;
      if (warming) {
        if (warmed || !bays.every((b) => b.ready)) return;
        warmed = true;
      }

      // Same speed even when frames are dropped
      const frames = gsap.ticker.deltaRatio(60);
      const follow = 1 - Math.pow(0.92, frames);

      const target = progress * (bays.length - 1);
      at = calm ? Math.round(target) : at + (target - at) * follow;
      const a = Math.floor(at);
      const b = Math.min(a + 1, bays.length - 1);
      const k = THREE.MathUtils.smoothstep(at - a, 0, 1);
      const side = THREE.MathUtils.lerp(bays[a].side, bays[b].side, k);
      const walk = ease(door.t, 0.3, 1);
      const far = 14 + 26 * Math.max(1, 1.6 / camera.aspect);

      camera.position
        .set(0, 3.2, far)
        .lerp(eye.set(-side * 1.5, 1.8, -at * GAP + 7), walk);
      camera.lookAt(
        look.set(0, 3.6, 14).lerp(eye.set(side * 2, 0.8, -at * GAP), walk),
      );

      const v = view.current;
      if (v.on && !calm && !drag && performance.now() - v.touched > 5000)
        v.yaw += 0.003 * frames;
      near += ((v.on ? 1 : 0) - near) * (calm ? 1 : follow);
      yaw += (v.yaw - yaw) * 0.12;
      pitch += (v.pitch - pitch) * 0.12;
      el.style.touchAction = v.on ? "none" : "auto";

      if (near > 0.001) {
        const bay = bays[v.index];
        const a = bay.holder.rotation.y + yaw;
        centre.copy(bay.holder.position).setY(0.7);
        orbit
          .set(
            Math.sin(a) * Math.cos(pitch),
            Math.sin(pitch),
            Math.cos(a) * Math.cos(pitch),
          )
          .multiplyScalar(v.zoom)
          .add(centre);
        camera.position.lerp(orbit, near);
        camera.lookAt(look.lerp(centre, near));
        const { clientWidth: w, clientHeight: h } = el;
        const wide = innerWidth > 800;
        camera.setViewOffset(
          w,
          h,
          wide ? 170 * near : 0,
          wide ? 0 : h * 0.22 * near,
          w,
          h,
        );
      } else {
        camera.clearViewOffset();
      }

      // Search the models for lamps only when the switch or the loaded cars change
      const lamps = `${v.lights}:${bays.filter((bay) => bay.ready).length}`;
      if (lamps !== lampState) {
        lampState = lamps;
        for (const bay of bays)
          bay.holder.traverse((o) => {
            if (
              o instanceof THREE.Mesh &&
              (o.material === glow || o.name.endsWith("__lamp"))
            )
              o.visible = v.lights;
          });
      }

      for (const bay of bays) {
        const map = v.wall === "Stripes" ? stripes : null;
        if (bay.wall.map !== map) {
          bay.wall.map = map;
          bay.wall.needsUpdate = true;
        }
      }

      // Draw only what the camera can use: nearby bays, and the forecourt until you are inside.
      // The hidden first frame draws everything.
      bays.forEach((bay, i) => {
        bay.holder.visible =
          bay.ready && (warming || (i - at < 2.5 && at - i < 1));
      });
      court.forEach((c, i) => {
        c.visible = bays[i].ready && door.t < 0.5;
      });

      const slide = ease(door.t, 0.25, 0.6) * 11;
      for (const blade of front.blades) {
        const x = (blade.userData.x ??= blade.position.x) as number;
        blade.rotation.y =
          (clamp(door.t * 4 - Math.abs(x) * 0.08, 0, 1) * Math.PI) / 2;
        blade.position.x = x + Math.sign(x || 1) * slide;
      }
      front.sign.opacity = 1 - clamp(door.t * 5, 0, 1);

      // Arrival: after the splash the cars roll in from behind you, last car first.
      const since = boot.revealedAt
        ? (performance.now() - boot.revealedAt) / 1000
        : -1;
      court.forEach((c, i) => {
        const arrive =
          calm || since < 0
            ? 1
            : clamp((since - (court.length - 1 - i) * 0.22) / 1.1, 0, 1);
        c.position.z =
          20 +
          (1 - ease(arrive, 0, 1)) * 45 +
          ease(door.t, i * 0.03, 0.4 + i * 0.03) * 40;
      });

      for (const bay of bays) {
        color.set(paintStore.get()[bay.id].color);
        bay.paint.color.lerp(color, 0.1);
        if (v.wall === "White") color.set("#e8eaf0");
        bay.wall.color.lerp(color, 0.1);
      }

      if (warming) scene.traverse((o) => (o.frustumCulled = false));
      renderer.render(scene, camera);
      if (warming) {
        scene.traverse((o) => (o.frustumCulled = true));
        // Tell the splash it can lift
        requestAnimationFrame(() =>
          dispatchEvent(new Event("velmora:hall-ready")),
        );
      }
    };

    gsap.ticker.add(draw);

    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      document.body.style.overflow = "";
      tween?.kill();
      mirror.dispose();
      gsap.ticker.remove(draw);
      removeEventListener("resize", resize);
      seen.disconnect();
      renderer.dispose();
      done();
    };
  }, []);

  return (
    <section
      id="showroom"
      ref={track}
      style={{ height: `${cars.length * 100}vh` }}
    >
      <div className="stage">
        <canvas
          onClick={() => enter.current()}
          ref={canvas}
          aria-label={`${car.maker} ${car.name} in the showroom`}
          className="showroom-canvas"
        />

        {failed && (
          <p className="card">
            3D is not available on this device. Specs are still shown.
          </p>
        )}

        {!open && !failed && (
          <div className="hero">
            <div>
              <h1>
                The car
                <br />
                collection
              </h1>
              <p>Go in, walk around every car and pick its colour.</p>
            </div>
            <Button
              variant="primary"
              size="lg"
              className="pointer-events-auto mt-6 min-w-59"
              onClick={() => enter.current()}
            >
              Open the showroom
            </Button>
          </div>
        )}

        <div className="card" hidden={(!open && !failed) || studio}>
          <h1>
            {car.maker} {car.name}
          </h1>
          <p>
            {car.ps} PS, 0 to 100 in {car.sec} s, {car.top} km/h
          </p>
          <div className="mt-4 flex gap-2">
            {car.paints.map((p) => (
              <button
                key={p.name}
                title={p.name}
                aria-label={p.name}
                style={{ background: p.color }}
                aria-pressed={paints[car.id] === p}
                onClick={() => paintStore.set(car.id, p)}
                className="h-10 w-10 cursor-pointer border-2 border-[#555]"
              />
            ))}
          </div>
          {!failed && (
            <Button variant="primary" size="md" className="mt-6" onClick={show}>
              Walk around it
            </Button>
          )}
          <p>Scroll to walk to the next car.</p>
        </div>

        {studio && (
          <Studio
            view={view}
            update={(patch) => Object.assign(view.current, patch)}
            index={stop}
            onGo={goTo}
            onClose={hide}
          />
        )}
      </div>
    </section>
  );
}
