// Regenerates responsive, web-optimised copies of the profile photograph.
// Usage: replace public/profile/kabilash-original.jpg, then `npm run optimize:photo -w client`.
// Only resizes/re-encodes: no retouching or generative changes are applied to the face.
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "profile");
const src = path.join(dir, "kabilash-original.jpg");

for (const width of [480, 960]) {
  const base = sharp(src).rotate().resize({ width, withoutEnlargement: true });
  await base.clone().webp({ quality: 86, effort: 6 }).toFile(path.join(dir, `kabilash-${width}.webp`));
  await base.clone().jpeg({ quality: 88, progressive: true, mozjpeg: true }).toFile(path.join(dir, `kabilash-${width}.jpg`));
}
console.log("Profile photo variants written to", dir);
