import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/settings/avatar-validation.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const validationModule = new Module(sourcePath);
validationModule.filename = sourcePath;
validationModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
validationModule._compile(compiled, sourcePath);
const { MAX_AVATAR_BYTES, validateAvatarFile } = validationModule.exports;

test("accepts JPEG, PNG and WebP files with matching signatures", () => {
  assert.equal(validateAvatarFile("image/jpeg", 3, new Uint8Array([0xff, 0xd8, 0xff])), null);
  assert.equal(
    validateAvatarFile("image/png", 8, new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    null,
  );
  assert.equal(
    validateAvatarFile("image/webp", 12, new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])),
    null,
  );
});

test("rejects unsupported MIME types, mismatched signatures and oversized files", () => {
  assert.equal(validateAvatarFile("image/svg+xml", 10, new Uint8Array(10)), "type");
  assert.equal(validateAvatarFile("image/png", 8, new Uint8Array(8)), "content");
  assert.equal(validateAvatarFile("image/jpeg", MAX_AVATAR_BYTES + 1, new Uint8Array(3)), "size");
});
