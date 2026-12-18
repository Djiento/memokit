import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/lib/site-url.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const siteUrlModule = new Module(sourcePath);
siteUrlModule.filename = sourcePath;
siteUrlModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
siteUrlModule._compile(compiled, sourcePath);
const { getSiteOrigin } = siteUrlModule.exports;

test("resolves configured, production, preview, and local site origins", () => {
  assert.equal(getSiteOrigin({
    NEXT_PUBLIC_SITE_URL: "https://memokit.example/path?from=test",
    SITE_URL: "https://legacy.example",
    NODE_ENV: "production",
  }), "https://memokit.example");
  assert.equal(getSiteOrigin({ NODE_ENV: "production" }), "https://memokit.vercel.app");
  assert.equal(getSiteOrigin({ NODE_ENV: "production", VERCEL_ENV: "preview", VERCEL_URL: "preview.example" }), "https://preview.example");
  assert.equal(getSiteOrigin({ NODE_ENV: "development" }), "http://localhost:3000");
});

test("rejects unsafe or invalid production origins", () => {
  for (const origin of ["http://localhost:3000", "http://127.0.0.1:3000", "https://user:pass@example.com", "not-an-origin"]) {
    assert.throws(() => getSiteOrigin({ NEXT_PUBLIC_SITE_URL: origin, NODE_ENV: "production" }));
  }
});
