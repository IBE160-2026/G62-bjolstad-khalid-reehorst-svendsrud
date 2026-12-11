"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";

import { ApiError } from "@/modules/identity/api";
import {
  INPUT_CLASS,
  LINK_CLASS,
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/modules/identity/styles";

import { useLookupBarcode, type FoodItem } from "./api";
import {
  CAMERA_MESSAGES,
  CameraScanner,
  canScanWithCamera,
  type CameraError,
} from "./camera-scanner";
import { OWN_FOOD_MESSAGES, isValidEan, normalizeBarcode } from "./meals";

export const BARCODE_INPUT_ID = "barcode-input";
const BARCODE_ERROR_ID = "barcode-input-error";

/** Errors after which the user is offered to register the item with the barcode. */
const REGISTER_CODES = new Set(["barcode_not_found", "off_unavailable"]);

const noSubscribe = () => () => {};

/**
 * "Skriv strekkode" (story 3.3): the code is checked (EAN-8/13) and looked up only when the
 * form is submitted, never while typing. A found item goes to the amount picker; not
 * found, no kcal or Open Food Facts unreachable offers "Registrer selv" with the code.
 * "Skann med kamera" (story 3.8) reads the code with the camera and runs the same lookup.
 */
export function BarcodePanel({
  labelledBy,
  panelId,
  text,
  setText,
  onFound,
  onRegister,
}: {
  labelledBy: string;
  panelId: string;
  text: string;
  setText: (text: string) => void;
  onFound: (item: FoodItem) => void;
  onRegister: (barcode: string) => void;
}) {
  const lookup = useLookupBarcode();
  const [fieldError, setFieldError] = useState<string>();
  // Not found / unavailable: the message plus "Registrer selv" for this code.
  const [missing, setMissing] = useState<{
    code: string;
    message: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanButtonRef = useRef<HTMLButtonElement>(null);
  // Server render and first paint: no button; the browser decides after hydration.
  const canScan = useSyncExternalStore(
    noSubscribe,
    canScanWithCamera,
    () => false,
  );
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  // Set by Avbryt: focus goes back to the scan button once it is shown again.
  const focusScanButton = useRef(false);

  useEffect(() => {
    if (!scanning && focusScanButton.current) {
      focusScanButton.current = false;
      scanButtonRef.current?.focus();
    }
  }, [scanning]);

  function showFieldError(message: string) {
    setFieldError(message);
    inputRef.current?.focus();
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (lookup.isPending) return;
    lookupCode(normalizeBarcode(text));
  }

  /** The 3.3 lookup, shared by "Finn varen" and the camera. */
  function lookupCode(code: string) {
    setMissing(null);
    setFormError(null);
    setCameraError(null);
    if (!isValidEan(code)) {
      showFieldError(OWN_FOOD_MESSAGES.barcode);
      return;
    }
    lookup.mutate(code, {
      onSuccess: onFound,
      onError: (error) => {
        const apiCode = error instanceof ApiError ? error.code : "";
        if (apiCode === "invalid_barcode") showFieldError(error.message);
        else if (REGISTER_CODES.has(apiCode))
          setMissing({ code, message: error.message });
        else setFormError(error.message);
      },
    });
  }

  function handleScanned(code: string) {
    setScanning(false);
    setText(code);
    setFieldError(undefined);
    lookupCode(code);
  }

  function handleCameraError(error: CameraError) {
    setScanning(false);
    setCameraError(CAMERA_MESSAGES[error]);
    inputRef.current?.focus();
  }

  function handleCancel() {
    focusScanButton.current = true;
    setScanning(false);
  }

  return (
    <div
      id={panelId}
      role="tabpanel"
      aria-labelledby={labelledBy}
      className="flex flex-col gap-4"
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        aria-label="Finn vare med strekkode"
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <label
            htmlFor={BARCODE_INPUT_ID}
            className="text-small font-medium text-foreground"
          >
            Strekkode
          </label>
          <input
            id={BARCODE_INPUT_ID}
            ref={inputRef}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={20}
            autoFocus
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setFieldError(undefined);
              setMissing(null);
              setFormError(null);
              setCameraError(null);
            }}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? BARCODE_ERROR_ID : undefined}
            className={`${INPUT_CLASS} tabular-nums`}
          />
          {fieldError ? (
            <p id={BARCODE_ERROR_ID} className="text-small text-destructive">
              {fieldError}
            </p>
          ) : (
            <p className="text-small text-muted-foreground">
              Tallene under strekene på pakken, 8 eller 13 siffer.
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={lookup.isPending}
          className={PRIMARY_BUTTON_CLASS}
        >
          {lookup.isPending ? "Leter …" : "Finn varen"}
        </button>
      </form>

      {canScan &&
        (scanning ? (
          <CameraScanner
            onCode={handleScanned}
            onError={handleCameraError}
            onCancel={handleCancel}
          />
        ) : (
          <button
            ref={scanButtonRef}
            type="button"
            disabled={lookup.isPending}
            onClick={() => {
              setCameraError(null);
              setMissing(null);
              setFormError(null);
              setScanning(true);
            }}
            className={SECONDARY_BUTTON_CLASS}
          >
            Skann med kamera
          </button>
        ))}
      {cameraError && (
        <p role="alert" className="text-small text-foreground">
          {cameraError}
        </p>
      )}

      {missing && (
        <div role="status" className="flex flex-col gap-1">
          <p className="text-body text-foreground">{missing.message}</p>
          <p>
            <button
              type="button"
              onClick={() => onRegister(missing.code)}
              className={`${LINK_CLASS} text-small`}
            >
              Registrer selv
            </button>
          </p>
        </div>
      )}
      {formError && (
        <p role="alert" className="text-small text-destructive">
          {formError}
        </p>
      )}
    </div>
  );
}
