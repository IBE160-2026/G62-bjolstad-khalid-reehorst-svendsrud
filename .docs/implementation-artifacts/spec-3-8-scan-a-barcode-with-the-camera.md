---
title: 'Story 3.8: Scan a barcode with the camera'
type: 'feature'
created: '2026-12-01'
status: 'done'
baseline_commit: '14fd78ceee30e0de561b6ef2726c6934aa62338e'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/.docs/implementation-artifacts/epic-3-context.md'
  - '{project-root}/.docs/implementation-artifacts/spec-3-3-type-a-barcode.md'
  - '{project-root}/frontend/VOICE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Logging a packaged product means typing 8 or 13 digits by hand, which is slow and error-prone on a phone.

**Approach:** Add a "Skann med kamera" button inside "Skriv strekkode" that opens a live camera view in the same panel and reads EAN-8/EAN-13 with Quagga2. A read code is put in the number field and sent through exactly the same lookup as story 3.3 (found → amount picker, not found / unavailable → "Registrer selv" with the code). Frontend only; no backend change.

## Boundaries & Constraints

**Always:** Show the button only when `window.isSecureContext` and `navigator.mediaDevices?.getUserMedia` exist; otherwise hide it and typing stays the only path. Dependency `@ericblade/quagga2` pinned at `1.13.0` (architecture spine), loaded with dynamic `import()` only when the user presses the button (no SSR, no extra weight on first load). Readers: `ean_reader` and `ean_8_reader`, rear camera (`facingMode: "environment"`). Accept a code only when it passes `isValidEan()` and the same code is read twice in a row (filters misreads). On accept: stop the camera, fill the field, run the 3.3 submit path. The camera view sits inline in the panel (a sheet never opens another sheet) with an "Avbryt" button that stops the camera and returns focus to the scan button. The camera is always stopped on Avbryt, on a successful read, when the tab changes and when the sheet closes (unmount). Camera denied (`NotAllowedError`) shows "Du har ikke gitt tilgang til kameraet. Skriv inn tallene under strekene i stedet."; any other start failure shows "Kameraet virker ikke akkurat nå. Skriv inn tallene under strekene i stedet."; both hide the camera view and focus the number field. Tokens only, VOICE.md tone, `aria-live` for the scanning status.

**Never:** No backend or API change, no BarcodeDetector-only path, no photo upload, no storing images, no new sheet or modal, no auto-logging without the amount picker.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Unsupported | no `getUserMedia` or not secure context | no "Skann med kamera" button | typing works as in 3.3 |
| Found | scan 7038010000980 twice | camera stops, field shows code, lookup → amount picker | N/A |
| Not found | scan 7000000000003 twice | "Vi fant ikke denne varen …" + "Registrer selv" with code | same as 3.3 |
| Misread | one read, or invalid check digit | ignored, keeps scanning | N/A |
| Denied | `NotAllowedError` on start | denied message, camera view hidden, field focused | N/A |
| Other failure | any other start error | generic camera message, field focused | N/A |
| Cancel / close | Avbryt, tab change or sheet close | `Quagga.stop()` called, no camera left running | N/A |

</frozen-after-approval>

## Code Map

- `frontend/src/modules/food/barcode-panel.tsx` -- owns the field and the 3.3 lookup in `handleSubmit`; extract the lookup into `lookupCode(code)` so both submit and scan use it; render the scan button (when supported) and `CameraScanner`; handle scanner errors by setting a message and focusing `inputRef`.
- `frontend/src/modules/food/camera-scanner.tsx` (new) -- `"use client"`; `canScanWithCamera()` support check; `CameraScanner({ onCode, onError, onCancel })` dynamically imports Quagga2, `init` into a viewport `div`, `onDetected` with the two-in-a-row + `isValidEan` rule, `stop()` + `offDetected` in effect cleanup. Messages exported as constants.
- `frontend/src/modules/food/meals.ts` -- reuse `isValidEan`, `normalizeBarcode`; do not change.
- `frontend/src/modules/food/add-food-sheet.tsx` -- no change expected (panel unmounts on tab change / close, which triggers cleanup).
- `frontend/src/modules/food/food-day.test.tsx` -- existing 3.3 barcode tests and `barcodeAnswer` mock to extend.
- `frontend/package.json` / `package-lock.json` -- add `@ericblade/quagga2@1.13.0`.

## Tasks & Acceptance

**Execution:**
- [x] `frontend/package.json` -- add `@ericblade/quagga2` 1.13.0 -- FR8, architecture pin.
- [x] `frontend/src/modules/food/camera-scanner.tsx` -- new scanner component and support check -- FR8.
- [x] `frontend/src/modules/food/barcode-panel.tsx` -- shared lookup, scan button, error messages and focus -- reuse 3.3 path.
- [x] `frontend/src/modules/food/food-day.test.tsx` (or a new `camera-scanner.test.tsx`) -- Vitest with Quagga2 mocked: button hidden/shown, two reads → lookup → amount picker, single/invalid read ignored, denied and generic failure messages with field focused, stop called on Avbryt and unmount.

**Acceptance Criteria:**
- Given a phone on HTTPS (or a desktop on localhost) with a camera, when the user presses "Skann med kamera" and holds a known product's barcode in view, then the amount picker opens for that product without typing.
- Given the change, when `npm run test -- --run`, `npm run lint` and `npm run build` run in `frontend`, then all pass with no raw hex in `src/**/*.tsx`.

## Implementation Notes

- `@ericblade/quagga2` is pinned exactly at `1.13.0` in `package.json` and is only reached through `import()` inside `CameraScanner`'s mount effect.
- Support check uses `useSyncExternalStore` with a server snapshot of `false`, so the button never renders on the server or the first client paint (no hydration mismatch).
- "Twice in a row" counts valid EAN reads only: invalid reads (wrong length or check digit) are ignored without resetting, and a different valid code starts the count again.
- Start errors come from Quagga's `init` callback (or a failed dynamic import). `error.name === "NotAllowedError"` gives the denied message; anything else gives the generic one. Messages are `CAMERA_MESSAGES` in `camera-scanner.tsx`, shown as `role="alert"` in ink (not destructive red, because it is not the user's mistake).
- Cleanup calls `offDetected` and `stop()`. If the sheet unmounts while `init` is still starting the camera, the init callback stops it again.
- "Finn varen" stays the one primary button. "Skann med kamera" and "Avbryt" are secondary. The scanning status (`aria-live="polite"`) reads "Starter kameraet …", then "Hold strekkoden foran kameraet.". Quagga's overlay canvas is hidden and the video fills a 4:3 `bg-muted` viewport.
- Test gotcha: never `toMatchObject` a config holding a DOM node inside the rendered app, because the subset check walks React's fiber graph and hangs the worker. The target is compared with `toBe`.

## Spec Change Log

## Review Triage Log

| Layer | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| BH | Focus falls to `<body>` when scanning starts | medium | The scan button unmounts and nothing receives focus | patch (Avbryt focused on mount) |
| BH | Quagga decodes every frame, draining battery | low | No `frequency` in the init config; users meet it on every phone scan and the fix is one option | patch (`frequency: 10`) |
| BH | Avbryt then an immediate rescan can race Quagga's singleton stop | maybe-false | `stop()` is not awaited; needs a real phone to see whether the camera reports busy | defer |
| BH | Lockfile change missing | false | `package-lock.json` has `@ericblade/quagga2` 1.13.0; it was only left out of the review diff | rejected |
| BH | Errors thrown inside Quagga's `done` callback are uncaught | low | Needs `onDetected`/`start` to throw, which they do not in normal use; fix adds a guard | rejected |
| BH | Unmount during init can call `stop()` twice | low | Both calls are harmless no-ops on a stopping stream | rejected |
| BH | First live-region text may not be announced; viewport unlabelled | low | The status changes to "Hold strekkoden …" once started, which is announced; the video is decorative | rejected |
| BH | Older error names (`PermissionDeniedError`) and no-camera devices get the generic message | low | The spec maps every non-`NotAllowedError` failure to the generic message by design | rejected |
| BH | No timeout or "found nothing" hint | low | New behaviour outside the intent | rejected |
| BH | Missing tests (rejected import, late reads, e2e) | low | Core rows are covered; Playwright has no camera | rejected |
| BH | Test mock/cleanup asymmetric; camera error not styled as error | low | jsdom has no `mediaDevices` to restore; message matches the 3.3 not-found style | rejected |

Layers skipped to save the usage limit (light flow): Edge Case Hunter, Verification Gap.

## Verification

**Commands:**
- `cd frontend && npm run test -- --run && npm run lint && npm run build` -- expected: all pass

**Manual checks:**
- `docker compose up -d`, open http://localhost:3000 in Chrome on the Mac, Mat → Logg mat → Skriv strekkode → Skann med kamera; hold a product barcode to the webcam; amount picker opens. Deny camera in site settings → message shown, field focused.
