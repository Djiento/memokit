import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/settings/preferences.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const preferencesModule = new Module(sourcePath);
preferencesModule.filename = sourcePath;
preferencesModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
preferencesModule._compile(compiled, sourcePath);
const {
  decodeUserPreferences,
  defaultUserPreferences,
  preferencesForStorage,
  userPreferencesSchema,
} = preferencesModule.exports;

test("defaults editor font size to 16px and language to French", () => {
  assert.equal(defaultUserPreferences.editorFontSize, 16);
  assert.equal(defaultUserPreferences.language, "fr");
});

test("validates supported editor settings and rejects unsupported values", () => {
  assert.equal(userPreferencesSchema.safeParse(defaultUserPreferences).success, true);
  assert.equal(
    userPreferencesSchema.safeParse({ ...defaultUserPreferences, editorFontSize: 17 }).success,
    false,
  );
  assert.equal(
    userPreferencesSchema.safeParse({ ...defaultUserPreferences, editorIndentSize: 3 }).success,
    false,
  );
});

test("decodes saved settings while keeping theme and language in dedicated columns", () => {
  const decoded = decodeUserPreferences("DARK", "fr", { ...defaultUserPreferences, density: "compact" });
  assert.equal(decoded.valid, true);
  assert.equal(decoded.preferences.theme, "DARK");
  assert.equal(decoded.preferences.density, "compact");
  assert.equal(preferencesForStorage(decoded.preferences).theme, undefined);
  assert.equal(preferencesForStorage(decoded.preferences).density, "compact");
});

test("falls back to defaults and marks invalid stored preferences", () => {
  const decoded = decodeUserPreferences("INVALID", "fr", { editorFontSize: 17 });
  assert.equal(decoded.valid, false);
  assert.deepEqual(decoded.preferences, defaultUserPreferences);
});
