const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const ts = require("typescript");
const AdmZip = require("adm-zip");

const mediaSource = path.join(__dirname, "../../src/lib/minisite-media.ts");
const transpiled = ts.transpileModule(fs.readFileSync(mediaSource, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText;
const mediaModule = { exports: {} };
new Function("require", "module", "exports", transpiled)(require, mediaModule, mediaModule.exports);

const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB9sAAAAASUVORK5CYII=", "base64");
const frameName = (index) => "ezgif-frame-" + String(index).padStart(3, "0") + ".png";

async function withMediaStorage(run) {
  const originalDir = process.cwd();
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "psi-test-media-"));
  try {
    process.chdir(tempDir);
    await run(mediaModule.exports);
  } finally {
    process.chdir(originalDir);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function writeLegacyFrames(folder, count) {
  const dir = path.join("storage", "minisite", folder);
  fs.mkdirSync(dir, { recursive: true });
  for (let index = count; index > 0; index--) {
    fs.writeFileSync(path.join(dir, frameName(index)), pixel);
  }
}

function generateFrameZip(count) {
  const zip = new AdmZip();
  for (let index = count; index > 0; index--) {
    zip.addFile("colecao/frame-" + index + ".png", Buffer.concat([pixel, Buffer.from([index])]));
  }
  return zip.toBuffer();
}

module.exports = { withMediaStorage, writeLegacyFrames, generateFrameZip };
