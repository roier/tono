import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");

await fs.mkdir(distDir, { recursive: true });

// Build minified IIFE for CDN drop-in
execFileSync(
  "bun",
  [
    "build",
    path.join(rootDir, "src/cdn.ts"),
    "--target=browser",
    "--format=iife",
    "--minify",
    "--outfile",
    path.join(distDir, "tono.min.js"),
  ],
  { stdio: "inherit" },
);

// Build ESM module for npm / bundlers
execFileSync(
  "bun",
  [
    "build",
    path.join(rootDir, "src/index.ts"),
    "--target=browser",
    "--format=esm",
    "--outfile",
    path.join(distDir, "index.mjs"),
  ],
  { stdio: "inherit" },
);

// Copy TypeScript declarations
await fs.copyFile(
  path.join(rootDir, "src/index.d.ts"),
  path.join(distDir, "index.d.ts"),
);

const iifeBuf = await fs.readFile(path.join(distDir, "tono.min.js"));
const iifeGz = gzipSync(iifeBuf, { level: 9 });
const esmBuf = await fs.readFile(path.join(distDir, "index.mjs"));
const esmGz = gzipSync(esmBuf, { level: 9 });

console.log(
  `[tono] dist/tono.min.js : ${iifeBuf.byteLength} B raw / ${iifeGz.byteLength} B gzip (${(iifeGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/index.mjs   : ${esmBuf.byteLength} B raw / ${esmGz.byteLength} B gzip (${(esmGz.byteLength / 1024).toFixed(2)} KB gz)`,
);

if (iifeGz.byteLength > 2560) {
  throw new Error(
    `dist/tono.min.js exceeded 2.5 KB gzipped budget (${iifeGz.byteLength} B)`,
  );
}
