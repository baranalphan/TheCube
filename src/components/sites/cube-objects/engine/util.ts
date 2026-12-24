export type Point = [number, number];

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
