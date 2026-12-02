"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

// Задача 4: селфи прямо на сайте.
// Превью зеркальное (так привычнее), итоговое фото — в нормальной ориентации.

const CONSENT_KEY = "glamai.cameraConsent.v1";

type Status = "consent" | "starting" | "live" | "preview" | "denied" | "error";

export default function CameraCapture({
  onCapture,
  onCancel,
  onFallback
}: {
  onCapture: (dataUrl: string) => void;
  onCancel: () => void;
  /** Перейти к загрузке файла, если камера недоступна */
  onFallback: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<Status>(() =>
    hasConsent() ? "starting" : "consent"
  );
  const [shot, setShot] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [lightTip, setLightTip] = useState("");

  const startingRef = useRef(false);
  const aliveRef = useRef(true);

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (startingRef.current) return; // защита от двойного вызова (StrictMode)
    startingRef.current = true;
    setStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false
      });
      if (!aliveRef.current) {
        // Компонент уже закрыт — сразу гасим камеру
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => {});
      }
      setStatus("live");
    } catch (e: unknown) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setErrorMsg(
          "Доступ к камере запрещён. Разрешите его в настройках браузера или просто загрузите фото."
        );
        setStatus("denied");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setErrorMsg("Камера не найдена. Можно загрузить готовое фото.");
        setStatus("error");
      } else if (name === "NotReadableError") {
        setErrorMsg("Камера занята другим приложением. Закройте его или загрузите фото.");
        setStatus("error");
      } else {
        setErrorMsg("Не удалось включить камеру. Можно загрузить готовое фото.");
        setStatus("error");
      }
    } finally {
      startingRef.current = false;
    }
  }, []);

  // Камеру включаем только после согласия
  useEffect(() => {
    if (status === "starting" && !streamRef.current) start();
  }, [status, start]);

  // Выключаем камеру при уходе с экрана
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      stop();
    };
  }, [stop]);

  // Подсказки про свет в реальном времени
  useEffect(() => {
    if (status !== "live") return;
    const probe = document.createElement("canvas");
    probe.width = 48;
    probe.height = 48;
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!ctx || !v || !v.videoWidth) return;
      // Центральная часть кадра — там лицо
      const s = Math.min(v.videoWidth, v.videoHeight) * 0.6;
      ctx.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, 48, 48);
      const d = ctx.getImageData(0, 0, 48, 48).data;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      const n = d.length / 4;
      r /= n;
      g /= n;
      b /= n;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (luma < 70) setLightTip("Темновато — повернитесь лицом к окну");
      else if (b / Math.max(r, 1) < 0.5) setLightTip("Свет желтоватый — лучше дневной свет у окна");
      else setLightTip("");
    }, 700);
    return () => window.clearInterval(id);
  }, [status]);

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    // Рисуем кадр как есть, без зеркала — фото в нормальной ориентации
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    setShot(canvas.toDataURL("image/jpeg", 0.92));
    setStatus("preview");
  };

  const retake = () => {
    setShot(null);
    if (streamRef.current) setStatus("live");
    else setStatus("starting");
  };

  const use = () => {
    if (!shot) return;
    stop();
    onCapture(shot);
  };

  const cancel = () => {
    stop();
    onCancel();
  };

  if (status === "consent") {
    return (
      <div className="card p-6 md:p-8 max-w-xl">
        <p className="label mb-3">Перед первым снимком</p>
        <p className="text-ink-800 leading-relaxed">
          Фото лица — это персональные данные. Мы используем снимок только для анализа
          цвета: он отправляется на анализ и не хранится дольше, чем нужно, если вы сами
          его не сохраните.
        </p>
        <div className="flex flex-wrap gap-3 mt-6">
          <button onClick={cancel} className="btn btn-ghost">
            Отмена
          </button>
          <button
            onClick={() => {
              saveConsent();
              setStatus("starting");
            }}
            className="btn btn-primary"
          >
            Согласен, включить камеру
          </button>
        </div>
      </div>
    );
  }

  if (status === "denied" || status === "error") {
    return (
      <div className="card p-6 md:p-8 max-w-xl" role="alert">
        <p className="text-ink-800 leading-relaxed">{errorMsg}</p>
        <div className="flex flex-wrap gap-3 mt-6">
          <button onClick={cancel} className="btn btn-ghost">
            Назад
          </button>
          <button onClick={onFallback} className="btn btn-primary">
            Загрузить фото
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-sm">
      <div className="relative w-full aspect-[4/5] rounded-md overflow-hidden bg-ink-900 ring-1 ring-ink-100">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 w-full h-full object-cover ${status === "preview" ? "invisible" : ""}`}
          style={{ transform: "scaleX(-1)" }}
        />

        {status === "preview" && shot && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shot} alt="снимок" className="absolute inset-0 w-full h-full object-cover" />
        )}

        {status !== "preview" && <OvalGuide />}

        {status === "starting" && (
          <div className="absolute inset-0 flex items-center justify-center">
            <p className="label !text-cream-50">Включаю камеру…</p>
          </div>
        )}

        {status === "live" && (
          <div className="absolute left-0 right-0 bottom-0 p-3 text-center bg-gradient-to-t from-black/60 to-transparent">
            <p className="text-sm text-cream-50">Поставьте лицо в рамку</p>
            <motion.p
              key={lightTip}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-xs text-cream-50/80 mt-1"
            >
              {lightTip || "Лицом к окну, без макияжа и фильтров"}
            </motion.p>
          </div>
        )}
      </div>

      <div className="flex gap-3 mt-4">
        {status === "preview" ? (
          <>
            <button onClick={retake} className="btn btn-ghost flex-1">
              Переснять
            </button>
            <button onClick={use} className="btn btn-primary flex-1">
              Использовать
            </button>
          </>
        ) : (
          <>
            <button onClick={cancel} className="btn btn-ghost">
              Отмена
            </button>
            <button
              onClick={capture}
              disabled={status !== "live"}
              className="btn btn-primary flex-1"
            >
              Сделать снимок
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function OvalGuide() {
  // Затемнение вокруг овала: прямоугольник с «дыркой» (evenodd)
  return (
    <svg
      viewBox="0 0 100 125"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        fill="rgba(0,0,0,0.35)"
        d="M0 0H100V125H0Z M50 18 a30 40 0 1 0 0.001 0Z"
      />
      <ellipse
        cx="50"
        cy="58"
        rx="30"
        ry="40"
        fill="none"
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="0.6"
        strokeDasharray="2 1.5"
      />
    </svg>
  );
}

function hasConsent(): boolean {
  try {
    return typeof window !== "undefined" && localStorage.getItem(CONSENT_KEY) === "1";
  } catch {
    return false;
  }
}

function saveConsent() {
  try {
    localStorage.setItem(CONSENT_KEY, "1");
  } catch {
    /* приватный режим — спросим ещё раз в следующий раз */
  }
}
