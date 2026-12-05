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

// Run all 3 Bun builds and tsgo declaration emit concurrently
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

  // 4. Emit strict TypeScript declarations for index & react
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

// Rewrite relative core specifier to ./index.mjs so core and react share the same singleton
const reactMjsPath = path.join(distDir, "react.mjs");
const reactMjsRaw = await fs.readFile(reactMjsPath, "utf8");
const reactMjsFixed = reactMjsRaw.replaceAll('"./index.js"', '"./index.mjs"');
if (!reactMjsFixed.includes('"./index.mjs"') || !reactMjsFixed.includes('"react"')) {
  throw new Error(
    "dist/react.mjs must externalize both react and ./index.mjs",
  );
}
await fs.writeFile(reactMjsPath, reactMjsFixed, "utf8");

// Remove CDN entry declaration (IIFE side-effect bundle has no module exports)
await fs.rm(path.join(distDir, "cdn.d.ts"), { force: true });

const iifeBuf = await fs.readFile(path.join(distDir, "tono.min.js"));
const iifeGz = gzipSync(iifeBuf, { level: 9 });
const esmBuf = await fs.readFile(path.join(distDir, "index.mjs"));
const esmGz = gzipSync(esmBuf, { level: 9 });
const reactBuf = await fs.readFile(reactMjsPath);
const reactGz = gzipSync(reactBuf, { level: 9 });

console.log(
  `[tono] dist/tono.min.js : ${iifeBuf.byteLength} B raw / ${iifeGz.byteLength} B gzip (${(iifeGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/index.mjs   : ${esmBuf.byteLength} B raw / ${esmGz.byteLength} B gzip (${(esmGz.byteLength / 1024).toFixed(2)} KB gz)`,
);
console.log(
  `[tono] dist/react.mjs   : ${reactBuf.byteLength} B raw / ${reactGz.byteLength} B gzip (${(reactGz.byteLength / 1024).toFixed(2)} KB gz)`,
);

if (iifeGz.byteLength > 2560) {
  throw new Error(
    `dist/tono.min.js exceeded 2.5 KB gzipped budget (${iifeGz.byteLength} B)`,
  );
}
