"use client";

import Hall from "@/components/Hall";
import Race from "@/components/Race";
import Tunnel from "@/components/Tunnel";
import Stunts from "@/components/Stunts";
import Films from "@/components/Films";
import AllSeven from "@/components/AllSeven";
import Lazy from "@/components/Lazy";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import Book from "@/components/Book";

export default function Home() {
  return (
    <>
      <Header />
      <main>
        <Hall />
        <Lazy id="race" height="100svh" keep>
          <Race />
        </Lazy>
        <Lazy id="tunnel" height="400vh" keep>
          <Tunnel />
        </Lazy>
        <Stunts />
        <Films />
        <Lazy id="all" height="300vh" keep>
          <AllSeven />
        </Lazy>
        <Lazy id="book" height="100svh" keep>
          <Book />
        </Lazy>
      </main>
      <Footer />
    </>
  );
}
