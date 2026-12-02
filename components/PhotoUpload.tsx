"use client";

import { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import CameraCapture from "./CameraCapture";
import {
  FACE_NOT_VISIBLE_MSG,
  fileToDataUrl,
  preparePhoto,
  type PreparedPhoto
} from "@/lib/photo";
import { objectPosition } from "@/lib/faceGeometry";

const MAX_FILE_MB = 10;

export default function PhotoUpload({ onUpload }: { onUpload: (photo: PreparedPhoto) => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const captureInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<PreparedPhoto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [camera, setCamera] = useState(false);

  const handleSource = async (src: string) => {
    setBusy(true);
    setError("");
    setPreview(null);
    try {
      const res = await preparePhoto(src);
      if (!res.ok) {
        setError(res.reason === "load" ? "Не удалось открыть файл. Попробуйте другое фото." : FACE_NOT_VISIBLE_MSG);
        return;
      }
      setPreview(res.photo);
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Нужен файл изображения (JPG или PNG).");
      return;
    }
    if (file.size > MAX_FILE_MB * 1024 * 1024) {
      setError(`Файл больше ${MAX_FILE_MB} МБ.`);
      return;
    }
    handleSource(await fileToDataUrl(file));
  };

  const openCamera = () => {
    setError("");
    const canStream =
      typeof window !== "undefined" &&
      window.isSecureContext &&
      !!navigator.mediaDevices?.getUserMedia;
    if (canStream) setCamera(true);
    // Запасной вариант (нет HTTPS или старый браузер): системная камера телефона
    else captureInputRef.current?.click();
  };

  const clear = () => {
    setPreview(null);
    setError("");
    if (inputRef.current) inputRef.current.value = "";
    if (captureInputRef.current) captureInputRef.current.value = "";
  };

  const lightHint = preview?.light
    ? preview.light.tooDark
      ? "Фото тёмное — цвета кожи могут исказиться. Лучше переснять лицом к окну."
      : preview.light.tooYellow
        ? "Свет желтоватый (лампа?) — подтон может определиться неточно. Лучше переснять при дневном свете."
        : ""
    : "";

  return (
    <div className="grid grid-cols-12 gap-x-6 py-12">
      <div className="col-span-12 md:col-span-2">
        <p className="label">
          Шаг
          <br />
          <span className="text-ink-900 font-medium tabular">01 / 02</span>
        </p>
      </div>

      <div className="col-span-12 md:col-span-10">
        <h2 className="font-display text-display-md font-light text-ink-900 mb-2">
          Загрузи <span className="italic text-ink-500">портрет</span>
        </h2>
        <p className="text-ink-600 mb-10 max-w-md">
          Дневной свет, без фильтров, лицо в фокусе. Фото нужно только для анализа и не
          сохраняется на сервере.
        </p>

        {camera ? (
          <CameraCapture
            onCapture={(dataUrl) => {
              setCamera(false);
              handleSource(dataUrl);
            }}
            onCancel={() => setCamera(false)}
            onFallback={() => {
              setCamera(false);
              inputRef.current?.click();
            }}
          />
        ) : (
          <>
            <motion.div
              onClick={() => !busy && inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (e.dataTransfer.files[0]) onFile(e.dataTransfer.files[0]);
              }}
              animate={{
                borderColor: dragging ? "#7d3a2c" : "#cabfae"
              }}
              className="cursor-pointer card border-dashed min-h-[320px] flex items-center justify-center p-6 md:p-10 hover:border-ink-400 transition"
              style={{ borderStyle: "dashed" }}
            >
              <AnimatePresence mode="wait">
                {busy ? (
                  <motion.div
                    key="busy"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-center"
                  >
                    <p className="text-ink-700 font-medium">Ищу лицо на фото…</p>
                    <p className="label mt-2">В первый раз загружается модель, ~6 МБ</p>
                  </motion.div>
                ) : preview ? (
                  <motion.img
                    key="p"
                    src={preview.dataUrl}
                    alt="превью"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="max-h-72 aspect-[4/5] object-cover rounded-md"
                    style={{ objectPosition: objectPosition(preview.face) }}
                  />
                ) : (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-center"
                  >
                    <UploadGlyph />
                    <p className="mt-4 text-ink-700 font-medium">
                      {dragging ? "Отпускай" : "Выбери файл или перетащи сюда"}
                    </p>
                    <p className="label mt-2">JPG · PNG · до {MAX_FILE_MB} МБ</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {!preview && !busy && (
              <div className="flex flex-wrap gap-3 mt-4">
                <button onClick={() => inputRef.current?.click()} className="btn btn-ghost">
                  Загрузить фото
                </button>
                <button onClick={openCamera} className="btn btn-primary">
                  <CameraGlyph />
                  Сделать фото
                </button>
              </div>
            )}
          </>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />
        <input
          ref={captureInputRef}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
        />

        <AnimatePresence>
          {error && (
            <motion.p
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              role="alert"
              className="mt-4 text-sm text-red-700"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {preview && !camera && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              {lightHint && <p className="mt-4 text-sm text-ink-600 max-w-md">{lightHint}</p>}
              <div className="flex gap-3 mt-6">
                <button onClick={clear} className="btn btn-ghost">
                  Заменить
                </button>
                <button
                  onClick={() => preview && onUpload(preview)}
                  disabled={busy}
                  className="btn btn-primary flex-1"
                >
                  Дальше
                  <span aria-hidden>→</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function UploadGlyph() {
  return (
    <svg width="36" height="36" viewBox="0 0 24 24" fill="none" className="mx-auto text-ink-400">
      <path
        d="M12 16V4M12 4L7 9M12 4L17 9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4 16V18C4 19.1046 4.89543 20 6 20H18C19.1046 20 20 19.1046 20 18V16"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CameraGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="13.5" r="3.5" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
