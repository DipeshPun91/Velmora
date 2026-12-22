"use client";

import Header from "@/components/layout/Header";
import Splash from "@/components/home/Splash";
import Hall from "@/components/home/Hall";
import Lazy from "@/components/home/Lazy";
import Race from "@/components/home/Race";
import Tunnel from "@/components/home/Tunnel";
import Footer from "@/components/layout/Footer";
import Stunts from "@/components/home/Stunts";
import Films from "@/components/home/Films";
import AllSeven from "@/components/home/AllSeven";
import Book from "@/components/home/Book";

export default function Home() {
  return (
    <>
      <Splash />
      <Header />
      <main>
        <Hall />
        <Lazy id="race" height="max(100svh, 620px)" after={1800}>
          <Race />
        </Lazy>
        <Lazy id="tunnel" height="400vh" after={3600}>
          <Tunnel />
        </Lazy>
        <Stunts />
        <Films />
        <AllSeven />
        <Lazy id="book" height="max(100svh, 720px)" after={7200} near={3}>
          <Book />
        </Lazy>
      </main>
      <Footer />
    </>
  );
}
