"use client";

import { useEffect, useState } from "react";
import Nav from "@/components/Nav";
import PhotoUpload from "@/components/PhotoUpload";
import LipstickTryOn from "@/components/LipstickTryOn";
import Toaster from "@/components/Toaster";
import type { PreparedPhoto } from "@/lib/photo";

// «Примерь помаду перед покупкой»: фото/селфи → оттенки из каталога на губах.
// /lipstick?test=1 — показывает реальный бренд и оттенок для сверки в магазине.

export default function LipstickPage() {
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [testMode, setTestMode] = useState(false);

  useEffect(() => {
    setTestMode(new URLSearchParams(window.location.search).get("test") === "1");
  }, []);

  return (
    <>
      <Toaster />
      <main className="max-w-6xl mx-auto px-6 md:px-10 pb-20">
        <Nav onReset={() => setPhoto(null)} showReset={!!photo} />
        <div className="hairline" />

        <section className="pt-10">
          <p className="label">Try-on · помада</p>
          <h1 className="font-display text-display-md font-light text-ink-900 mt-2">
            Примерь <span className="italic text-ink-500">перед покупкой</span>
          </h1>
          {testMode && (
            <p className="mt-3 text-sm text-accent">
              Тестовый режим: под оттенками — реальная помада для сверки в магазине.
            </p>
          )}
        </section>

        {photo ? (
          <LipstickTryOn photo={photo} testMode={testMode} onRetake={() => setPhoto(null)} />
        ) : (
          <PhotoUpload onUpload={setPhoto} />
        )}
      </main>
    </>
  );
}
