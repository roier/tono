import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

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

// Remove CDN entry declaration (IIFE side-effect bundle has no module exports)
await fs.rm(path.join(distDir, "cdn.d.ts"), { force: true });

const [iifeBuf, esmBuf, reactBuf, elementBuf, vueBuf, svelteBuf] =
  await Promise.all([
    fs.readFile(path.join(distDir, "tono.min.js")),
    fs.readFile(path.join(distDir, "index.mjs")),
    fs.readFile(reactMjsPath),
    fs.readFile(elementMjsPath),
    fs.readFile(vueMjsPath),
    fs.readFile(svelteMjsPath),
  ]);

const iifeGz = gzipSync(iifeBuf, { level: 9 });
const esmGz = gzipSync(esmBuf, { level: 9 });
const reactGz = gzipSync(reactBuf, { level: 9 });
const elementGz = gzipSync(elementBuf, { level: 9 });
const vueGz = gzipSync(vueBuf, { level: 9 });
const svelteGz = gzipSync(svelteBuf, { level: 9 });

console.log(
  `[tono] dist/tono.min.js : ${iifeBuf.byteLength} B raw / ${iifeGz.byteLength} B gzip (${(iifeGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/index.mjs   : ${esmBuf.byteLength} B raw / ${esmGz.byteLength} B gzip (${(esmGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/react.mjs   : ${reactBuf.byteLength} B raw / ${reactGz.byteLength} B gzip (${(reactGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/element.mjs : ${elementBuf.byteLength} B raw / ${elementGz.byteLength} B gzip (${(elementGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/vue.mjs     : ${vueBuf.byteLength} B raw / ${vueGz.byteLength} B gzip (${(vueGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/svelte.mjs  : ${svelteBuf.byteLength} B raw / ${svelteGz.byteLength} B gzip (${(svelteGz.byteLength / 1024).toFixed(2)} KB gz)`,
);

if (iifeGz.byteLength > 2560) {
  throw new Error(
    `dist/tono.min.js exceeded 2.5 KB gzipped budget (${iifeGz.byteLength} B)`,
  );
}
