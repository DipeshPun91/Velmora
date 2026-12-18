"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { boot } from "@/lib/boot";

// Builds a heavy section a little after start-up (so scrolling never has to), or sooner if the
// visitor gets close. The placeholder keeps its height and link id until then.
export default function Lazy({
  id,
  height,
  after,
  children,
}: {
  id: string;
  height: string;
  after: number;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let timer = 0;
    const off = boot.onReveal(() => {
      timer = window.setTimeout(() => setReady(true), after);
    });
    const seen = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setReady(true);
      },
      { rootMargin: "700px 0px" },
    );
    seen.observe(box.current!);
    return () => {
      off();
      clearTimeout(timer);
      seen.disconnect();
    };
  }, [after]);
  return (
    <div ref={box}>{ready ? children : <div id={id} style={{ height }} />}</div>
  );
}
