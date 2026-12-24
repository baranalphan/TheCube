/* eslint-disable @next/next/no-img-element */
"use client";

import { useState, useSyncExternalStore } from "react";
import { dictionary, paths, type Lang } from "./i18n";
import { objectName, type ObjectRecord } from "./objects";
import { ASSETS } from "./site";

/** Pieces with a GLB (Android) and a USDZ (iPhone, iPad) in public/sites/cube-objects/ar. */
const WITH_AR = new Set(["armchair-1", "coffee-table", "wardrobe", "ping-pong-table"]);

type Device = "ios" | "android" | "other";

/** Opens the details, where the button is; see showroom.tsx. */
export const DETAILS_HASH = "#details";

function device(): Device {
  const ua = navigator.userAgent;
  // An iPad reports itself as a Mac; touch tells them apart.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return /Android/.test(ua) ? "android" : "other";
}

const never = () => () => {};

/** Android's Scene Viewer, at true size only; without it the phone stays on this page. */
function sceneViewer(file: string, title: string): string {
  const params = new URLSearchParams({ file, mode: "ar_preferred", title, resizable: "false" });
  return (
    `intent://arvr.google.com/scene-viewer/1.0?${params}` +
    "#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;" +
    `S.browser_fallback_url=${encodeURIComponent(window.location.href)};end;`
  );
}

/**
 * Puts the piece in the visitor's room at its true size: Quick Look on iPhone and iPad, Scene
 * Viewer on Android, and elsewhere a code that opens this page on a phone.
 */
export function ArButton({ lang, object }: { lang: Lang; object: ObjectRecord }) {
  const t = dictionary(lang).ar;
  const on = useSyncExternalStore(never, device, () => null);
  const [code, setCode] = useState<string | null>(null);

  if (!on || !WITH_AR.has(object.id)) return null;
  const model = `${ASSETS}/ar/${object.id}`;

  if (on === "ios") {
    return (
      <a className="co-par" rel="ar" href={`${model}.usdz#allowsContentScaling=0`}>
        {/* Quick Look only opens links whose first child is an image. */}
        <img className="co-sr" src={`${ASSETS}/solid/${object.id}.webp`} alt="" />
        {t.open}
      </a>
    );
  }
  if (on === "android") {
    return (
      <a className="co-par" href={sceneViewer(new URL(`${model}.glb`, window.location.href).href, objectName(object, lang))}>
        {t.open}
      </a>
    );
  }

  const toggle = async () => {
    if (code) {
      setCode(null);
      return;
    }
    const { toString } = await import("qrcode");
    const page = new URL(paths.object(lang, object.id) + DETAILS_HASH, window.location.href).href;
    setCode(await toString(page, { type: "svg", margin: 2, errorCorrectionLevel: "M" }));
  };

  return (
    <>
      <button type="button" className="co-par" aria-expanded={!!code} onClick={toggle}>
        {t.open}
      </button>
      {code && (
        <div className="co-code">
          <div aria-hidden dangerouslySetInnerHTML={{ __html: code }} />
          <p>{t.scan}</p>
        </div>
      )}
    </>
  );
}
