"use client";

import Hall from "@/components/home/Hall";
import Splash from "@/components/home/Splash";
import Footer from "@/components/layout/Footer";
import Header from "@/components/layout/Header";

export default function Home() {
  return (
    <>
      <Splash />
      <Header />
      <main>
        <Hall />
      </main>
      <Footer />
    </>
  );
}
