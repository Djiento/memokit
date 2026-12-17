import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/memos/pagination-utils.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const utilityModule = new Module(sourcePath);
utilityModule.filename = sourcePath;
utilityModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
utilityModule._compile(compiled, sourcePath);
const { getEffectivePage, getPageWindow, getResultRange } = utilityModule.exports;

test("clamps stale page numbers after the last result is removed", () => {
  assert.equal(getEffectivePage(8, 25, 12), 3);
  assert.equal(getEffectivePage(2, 0, 12), 1);
});

test("keeps the page window bounded and computes the displayed result range", () => {
  assert.deepEqual(getPageWindow(8, 9), { first: 5, last: 9 });
  assert.deepEqual(getPageWindow(1, 2), { first: 1, last: 2 });
  assert.deepEqual(getResultRange(2, 12, 86), { start: 13, end: 24 });
  assert.deepEqual(getResultRange(1, 12, 0), { start: 0, end: 0 });
});
