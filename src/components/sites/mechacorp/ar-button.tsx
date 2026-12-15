"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { asset, type ProductConfig } from "./engine/config";

type Platform = "ios" | "android" | "desktop" | null;

/** Quick Look only treats rel="ar" links that wrap an image; a transparent pixel will do. */
const PIXEL = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

let detected: Platform = null;

/** Platform from the user agent; constant for the page's life, so it is read once. */
function detect(): Platform {
  if (detected) return detected;
  detected = sniff();
  return detected;
}

const noSubscribe = () => () => {};

function sniff(): Platform {
  const ua = navigator.userAgent;
  const a = document.createElement("a");
  // iPadOS reports itself as a Mac; touch support tells them apart.
  const touch = navigator.maxTouchPoints > 1;
  // Desktop Safari also supports rel="ar" (a 3D preview); only touch devices place it in a room.
  if (/iPhone|iPad|iPod/.test(ua) || ((a.relList?.supports?.("ar") || /Macintosh/.test(ua)) && touch)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "desktop";
}

/** Scene Viewer intent: opens the GLB in AR on Android, falling back to this page. */
function sceneViewerUrl(product: ProductConfig): string {
  const file = new URL(asset(product.model), window.location.href).href;
  const fallback = window.location.href;
  const params = new URLSearchParams({ file, mode: "ar_preferred", title: product.name, resizable: "false" });
  return (
    `intent://arvr.google.com/scene-viewer/1.0?${params.toString()}` +
    `#Intent;scheme=https;package=com.google.android.googlequicksearchbox;action=android.intent.action.VIEW;` +
    `S.browser_fallback_url=${encodeURIComponent(fallback)};end;`
  );
}

interface ArButtonProps {
  product: ProductConfig;
  tabIndex: number;
}

/**
 * "View in your space": AR Quick Look on iPhone and iPad, Scene Viewer on Android, and on a
 * desktop a QR code that opens this page on a phone.
 */
export function ArButton({ product, tabIndex }: ArButtonProps) {
  const platform = useSyncExternalStore(noSubscribe, detect, () => null);
  const [qr, setQr] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    if (!showQr || qr) return;
    let live = true;
    import("qrcode").then(({ toString }) =>
      toString(window.location.href, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }).then(
        (svg) => {
          if (live) setQr(svg);
        },
      ),
    );
    return () => {
      live = false;
    };
  }, [showQr, qr]);

  if (platform === "ios") {
    // Quick Look needs the anchor to wrap an image to treat it as an AR link.
    return (
      <a className="hs-ar" rel="ar" href={asset(product.usdz)} tabIndex={tabIndex}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={product.photos[0] ? asset(product.photos[0].thumb) : PIXEL} alt="" width={1} height={1} className="hs-ar-img" />
        <ArIcon />
        View in AR
      </a>
    );
  }
  if (platform === "android") {
    return (
      <a className="hs-ar" href={sceneViewerUrl(product)} tabIndex={tabIndex}>
        <ArIcon />
        View in AR
      </a>
    );
  }
  return (
    <div className="hs-ar-wrap">
      <button
        type="button"
        className="hs-ar"
        aria-expanded={showQr}
        aria-controls="hs-ar-qr"
        tabIndex={tabIndex}
        onClick={() => setShowQr((v) => !v)}
      >
        <ArIcon />
        View in AR
      </button>
      <div id="hs-ar-qr" className="hs-ar-qr" data-open={showQr} hidden={!showQr}>
        <div className="hs-ar-code" aria-hidden dangerouslySetInnerHTML={qr ? { __html: qr } : undefined} />
        <p>Scan with your phone to place the {product.name.toLowerCase()} in your room.</p>
      </div>
    </div>
  );
}

function ArIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
      <path d="M7 1.5 12 4.25v5.5L7 12.5 2 9.75v-5.5L7 1.5Z" />
      <path d="M2 4.25 7 7l5-2.75M7 7v5.5" />
    </svg>
  );
}
