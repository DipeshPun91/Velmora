"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { queueBuild } from "@/lib/boot";

// Builds a heavy section in the background, one at a time and never while the page is moving,
// or straight away if the visitor gets close. `after` only sets the order (lowest first).
// `near` is how close "close" is, in screen heights.
// The placeholder keeps its height and link id until then.
export default function Lazy({
  id,
  height,
  after,
  near,
  children,
}: {
  id: string;
  height: string;
  after: number;
  near?: number;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const cancel = queueBuild(after, () => setReady(true));
    const margin = near ? Math.round(innerHeight * near) : 700;
    const seen = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setReady(true);
      },
      { rootMargin: `${margin}px 0px` },
    );
    seen.observe(box.current!);
    return () => {
      cancel();
      seen.disconnect();
    };
  }, [after, near]);
  // The page just got taller: tell the smooth-scroll and scroll tools to measure it again.
  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(() => dispatchEvent(new Event("resize")));
    return () => cancelAnimationFrame(id);
  }, [ready]);
  return (
    <div ref={box}>{ready ? children : <div id={id} style={{ height }} />}</div>
  );
}
