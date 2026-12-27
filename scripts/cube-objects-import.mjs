/**
 * Brings the designer's package (cube-object-site.zip, unpacked) into the site:
 *
 *   node scripts/cube-objects-import.mjs <folder with objects.json>
 *
 * Studio photos are copied as they are; smaller sizes are added beside them for smaller screens.
 * Run scripts/cube-objects-pictures.mjs afterwards for the share pictures.
 */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import sharp from "sharp";

const [from] = process.argv.slice(2);
if (!from) throw Error("Which folder? node scripts/cube-objects-import.mjs <folder>");
const ROOT = "public/sites/cube-objects";
const WIDTHS = [640, 1600];

const objects = JSON.parse(await readFile(join(from, "objects.json"), "utf8"));
for (const folder of ["glass", "steel", "cut", "shots"]) {
  await rm(join(ROOT, folder), { recursive: true, force: true });
  await cp(join(from, folder), join(ROOT, folder), { recursive: true });
}
await cp(join(from, "models.json"), join(ROOT, "models.json"));

// Shadows, height maps and thumbnails arrive packed as data addresses. As files, each page loads only its own.
for (const [name, data] of Object.entries(JSON.parse(await readFile(join(from, "small.json"), "utf8")))) {
  await mkdir(dirname(join(ROOT, name)), { recursive: true });
  await writeFile(join(ROOT, name), Buffer.from(data.split(",")[1], "base64"));
}

const jobs = objects.flatMap((o) => {
  o.sizes = [];
  return Array.from({ length: o.shots }, (_, n) => async () => {
    const file = join(ROOT, "shots", `${o.id}-${n}`);
    const { width, height } = await sharp(`${file}.webp`).metadata();
    o.sizes[n] = [width, height];
    for (const w of WIDTHS)
      if (w < width) await sharp(`${file}.webp`).resize(w).webp({ quality: 88 }).toFile(`${file}-${w}.webp`);
  });
});
const worker = async () => {
  for (let job = jobs.pop(); job; job = jobs.pop()) await job();
};
await Promise.all(Array.from({ length: Math.max(1, Math.floor(availableParallelism() / 4)) }, worker));

// Left over from older versions of the package.
for (const o of objects) for (const key of ["approx", "side"]) delete o[key];
await writeFile(
  "src/components/sites/cube-objects/data/objects.json",
  `[\n${objects.map((o) => JSON.stringify(o)).join(",\n")}\n]\n`,
);
