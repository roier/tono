import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { brotliCompressSync, constants as zlibConstants, gzipSync } from "node:zlib";

const execFileAsync = promisify(execFile);

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(rootDir, "dist");
const tsgoBin = path.join(
  rootDir,
  "node_modules/.bin",
  process.platform === "win32" ? "tsgo.cmd" : "tsgo",
);

async function run(file, args) {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, {
      shell: process.platform === "win32",
    });
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
  } catch (err) {
    if (err.stdout) process.stdout.write(err.stdout);
    if (err.stderr) process.stderr.write(err.stderr);
    throw err;
  }
}

await fs.mkdir(distDir, { recursive: true });

// Run all Bun builds and tsgo declaration emit concurrently
await Promise.all([
  // 1. Build minified IIFE for CDN drop-in
  run("bun", [
    "build",
    path.join(rootDir, "src/cdn.ts"),
    "--target=browser",
    "--format=iife",
    "--minify",
    "--outfile",
    path.join(distDir, "tono.min.js"),
  ]),

  // 2. Build ESM core module for npm / bundlers
  run("bun", [
    "build",
    path.join(rootDir, "src/index.ts"),
    "--target=browser",
    "--format=esm",
    "--outfile",
    path.join(distDir, "index.mjs"),
  ]),

  // 3. Build thin React subpath helper (transpiled without bundling so react & core stay external)
  run("bun", [
    "build",
    path.join(rootDir, "src/react.ts"),
    "--target=browser",
    "--format=esm",
    "--no-bundle",
    "--outfile",
    path.join(distDir, "react.mjs"),
  ]),

  // 4. Build shared element binding helper (transpiled without bundling so core stays external)
  run("bun", [
    "build",
    path.join(rootDir, "src/element.ts"),
    "--target=browser",
    "--format=esm",
    "--no-bundle",
    "--outfile",
    path.join(distDir, "element.mjs"),
  ]),

  // 5. Build thin Vue subpath helper (transpiled without bundling so core & element stay external)
  run("bun", [
    "build",
    path.join(rootDir, "src/vue.ts"),
    "--target=browser",
    "--format=esm",
    "--no-bundle",
    "--outfile",
    path.join(distDir, "vue.mjs"),
  ]),

  // 6. Build thin Svelte subpath helper (transpiled without bundling so core & element stay external)
  run("bun", [
    "build",
    path.join(rootDir, "src/svelte.ts"),
    "--target=browser",
    "--format=esm",
    "--no-bundle",
    "--outfile",
    path.join(distDir, "svelte.mjs"),
  ]),

  // 7. Emit strict TypeScript declarations for index, element, react, vue, and svelte
  run(tsgoBin, [
    "--project",
    path.join(rootDir, "tsconfig.json"),
    "--noEmit",
    "false",
    "--declaration",
    "--emitDeclarationOnly",
    "--declarationDir",
    distDir,
    "--rootDir",
    path.join(rootDir, "src"),
  ]),
]);

async function rewriteRelativeSpecifiers(filePath, expectedSpecifiers) {
  const raw = await fs.readFile(filePath, "utf8");
  const fixed = raw
    .replaceAll('"./index.js"', '"./index.mjs"')
    .replaceAll('"./element.js"', '"./element.mjs"');
  for (const spec of expectedSpecifiers) {
    if (!fixed.includes(spec)) {
      throw new Error(`${path.basename(filePath)} must externalize ${spec}`);
    }
  }
  await fs.writeFile(filePath, fixed, "utf8");
  return fixed;
}

const reactMjsPath = path.join(distDir, "react.mjs");
const elementMjsPath = path.join(distDir, "element.mjs");
const vueMjsPath = path.join(distDir, "vue.mjs");
const svelteMjsPath = path.join(distDir, "svelte.mjs");

await Promise.all([
  rewriteRelativeSpecifiers(reactMjsPath, ['"./index.mjs"', '"react"']),
  rewriteRelativeSpecifiers(elementMjsPath, ['"./index.mjs"']),
  rewriteRelativeSpecifiers(vueMjsPath, ['"./element.mjs"']),
  rewriteRelativeSpecifiers(svelteMjsPath, ['"./element.mjs"', '"./index.mjs"']),
]);

// Remove internal/CDN declarations (IIFE side-effect bundle & internal engine have no standalone module exports)
await Promise.all([
  fs.rm(path.join(distDir, "cdn.d.ts"), { force: true }),
  fs.rm(path.join(distDir, "engine.d.ts"), { force: true }),
]);

const artifacts = [
  "dist/tono.min.js",
  "dist/index.mjs",
  "dist/react.mjs",
  "dist/element.mjs",
  "dist/vue.mjs",
  "dist/svelte.mjs",
];

const pkg = JSON.parse(
  await fs.readFile(path.join(rootDir, "package.json"), "utf8"),
);

const buffers = await Promise.all(
  artifacts.map((relPath) => fs.readFile(path.join(rootDir, relPath))),
);

const telemetry = {};
const rows = [];

for (let i = 0; i < artifacts.length; i++) {
  const relPath = artifacts[i];
  const buf = buffers[i];
  const raw = buf.byteLength;
  const gzip = gzipSync(buf, { level: 9 }).byteLength;
  const brotli = brotliCompressSync(buf, {
    params: { [zlibConstants.BROTLI_PARAM_QUALITY]: 11 },
  }).byteLength;
  const integrity = `sha384-${createHash("sha384").update(buf).digest("base64")}`;

  telemetry[relPath] = { raw, gzip, brotli, integrity };
  rows.push({
    file: relPath,
    raw: `${raw} B`,
    gzip: `${gzip} B (${(gzip / 1024).toFixed(2)} KB)`,
    brotli: `${brotli} B (${(brotli / 1024).toFixed(2)} KB)`,
    integrity,
  });
}

const colWidths = {
  file: Math.max(4, ...rows.map((r) => r.file.length)),
  raw: Math.max(3, ...rows.map((r) => r.raw.length)),
  gzip: Math.max(9, ...rows.map((r) => r.gzip.length)),
  brotli: Math.max(11, ...rows.map((r) => r.brotli.length)),
};

const pad = (val, width) => val.padEnd(width);
console.log(`\n[tono] Build size telemetry & SRI hashes (v${pkg.version})`);
console.log(
  `${pad("File", colWidths.file)}  ${pad("Raw", colWidths.raw)}  ${pad("Gzip", colWidths.gzip)}  ${pad("Brotli", colWidths.brotli)}  SRI (sha384)`,
);
for (const r of rows) {
  console.log(
    `${pad(r.file, colWidths.file)}  ${pad(r.raw, colWidths.raw)}  ${pad(r.gzip, colWidths.gzip)}  ${pad(r.brotli, colWidths.brotli)}  ${r.integrity}`,
  );
}

const cdnPath = "dist/tono.min.js";
const cdnUrl = `https://cdn.jsdelivr.net/gh/roier/tono@${pkg.version}/dist/tono.min.js`;
const cdnEntry = telemetry[cdnPath];

console.log(
  `\n[tono] CDN embed with SRI:\n<script defer src="${cdnUrl}" integrity="${cdnEntry.integrity}" crossorigin="anonymous"></script>\n`,
);

await fs.writeFile(
  path.join(distDir, "sri.json"),
  `${JSON.stringify(
    {
      name: pkg.name,
      version: pkg.version,
      cdnUrl,
      files: telemetry,
    },
    null,
    2,
  )}\n`,
  "utf8",
);

if (cdnEntry.gzip > 2560) {
  throw new Error(
    `dist/tono.min.js exceeded 2.5 KB gzipped budget (${cdnEntry.gzip} B)`,
  );
}
