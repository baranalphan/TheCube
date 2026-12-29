/* eslint-disable @next/next/no-img-element */
import { ASSETS, SITE } from "./site";

/** The designer's file, untouched. The smaller ones are made by scripts/cube-objects-pictures.mjs. */
export const LOGO = `${ASSETS}/logo/logo.webp`;

const file = (width: number) => `${ASSETS}/logo/logo-${width}.webp ${width}w`;

/** A clear picture: its white letters are read against its own dark cube, so it stands on any light ground. */
export function Logo() {
  return (
    <img
      src={LOGO}
      srcSet={`${file(200)}, ${file(400)}, ${LOGO} 800w`}
      sizes="(max-width: 760px) 120px, 200px"
      width={800}
      height={800}
      alt={SITE.name}
      fetchPriority="high"
      draggable={false}
    />
  );
}
