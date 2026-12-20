"use client";

import Header from "@/components/layout/Header";
import Splash from "@/components/home/Splash";
import Hall from "@/components/home/Hall";
import Lazy from "@/components/home/Lazy";
import Race from "@/components/home/Race";
import Tunnel from "@/components/home/Tunnel";
import Footer from "@/components/layout/Footer";

export default function Home() {
  return (
    <>
      <Splash />
      <Header />
      <main>
        <Hall />
        <Lazy id="race" height="100svh" after={1200}>
          <Race />
        </Lazy>
      </main>
      <Footer />
    </>
  );
}
