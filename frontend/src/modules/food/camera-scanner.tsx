"use client";

import { useEffect, useRef, useState } from "react";

import { SECONDARY_BUTTON_CLASS } from "@/modules/identity/styles";

import { isValidEan } from "./meals";

type Quagga = (typeof import("@ericblade/quagga2"))["default"];
type DetectedHandler = Parameters<Quagga["onDetected"]>[0];

/** Messages shown in "Skriv strekkode" when the camera cannot be used (story 3.8). */
export const CAMERA_MESSAGES = {
  denied:
    "Du har ikke gitt tilgang til kameraet. Skriv inn tallene under strekene i stedet.",
  failed:
    "Kameraet virker ikke akkurat nå. Skriv inn tallene under strekene i stedet.",
} as const;

export type CameraError = keyof typeof CAMERA_MESSAGES;

/** The camera needs a secure context (HTTPS or localhost) and getUserMedia. */
export function canScanWithCamera(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext === true &&
    typeof navigator.mediaDevices?.getUserMedia === "function"
  );
}

/**
 * Live camera view that reads EAN-8/EAN-13 with Quagga2 (story 3.8). Quagga2 is loaded
 * only when this mounts. A code is accepted only when it is a valid EAN and the same
 * code is read twice in a row; then the camera stops and `onCode` gets the code. The
 * camera is always stopped when this unmounts (Avbryt, tab change, sheet close).
 */
export function CameraScanner({
  onCode,
  onError,
  onCancel,
}: {
  onCode: (code: string) => void;
  onError: (error: CameraError) => void;
  onCancel: () => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const callbacks = useRef({ onCode, onError });
  const [started, setStarted] = useState(false);

  useEffect(() => {
    callbacks.current = { onCode, onError };
  });

  // The scan button unmounts when scanning starts; keep keyboard focus in the panel.
  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    let active = true;
    let quagga: Quagga | null = null;
    let lastCode: string | null = null;

    function stop() {
      if (!quagga) return;
      quagga.offDetected(handleDetected);
      Promise.resolve(quagga.stop()).catch(() => undefined);
    }

    function fail(error: unknown) {
      if (!active) return;
      active = false;
      stop();
      const name =
        error && typeof error === "object" && "name" in error
          ? String(error.name)
          : "";
      callbacks.current.onError(name === "NotAllowedError" ? "denied" : "failed");
    }

    const handleDetected: DetectedHandler = (result) => {
      if (!active) return;
      const code = result?.codeResult?.code ?? "";
      // Misreads (wrong length or check digit) are ignored; keep scanning.
      if (!isValidEan(code)) return;
      if (code !== lastCode) {
        lastCode = code;
        return;
      }
      active = false;
      stop();
      callbacks.current.onCode(code);
    };

    import("@ericblade/quagga2")
      .then(({ default: loaded }) => {
        if (!active) return;
        quagga = loaded;
        const done = (error: unknown) => {
          if (error) {
            fail(error);
            return;
          }
          if (!active) {
            // Unmounted while the camera was starting.
            Promise.resolve(loaded.stop()).catch(() => undefined);
            return;
          }
          loaded.onDetected(handleDetected);
          loaded.start();
          setStarted(true);
        };
        return loaded.init(
          {
            inputStream: {
              type: "LiveStream",
              target: viewportRef.current ?? undefined,
              constraints: { facingMode: "environment" },
            },
            decoder: { readers: ["ean_reader", "ean_8_reader"] },
            locate: true,
            // At most 10 decodes per second, to spare the battery on phones.
            frequency: 10,
          },
          done,
        );
      })
      .catch(fail);

    return () => {
      active = false;
      stop();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={viewportRef}
        data-testid="camera-viewport"
        className="relative aspect-[4/3] w-full overflow-hidden rounded-sm bg-muted [&_canvas]:hidden [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
      />
      <p aria-live="polite" className="text-small text-muted-foreground">
        {started
          ? "Hold strekkoden foran kameraet."
          : "Starter kameraet …"}
      </p>
      <button
        ref={cancelRef}
        type="button"
        onClick={onCancel}
        className={SECONDARY_BUTTON_CLASS}
      >
        Avbryt
      </button>
    </div>
  );
}
