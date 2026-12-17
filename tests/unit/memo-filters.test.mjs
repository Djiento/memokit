import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/memos/filters.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const filtersModule = new Module(sourcePath);
filtersModule.filename = sourcePath;
filtersModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
filtersModule._compile(compiled, sourcePath);
const { parseMemoFilters } = filtersModule.exports;

const firstTag = "550e8400-e29b-41d4-a716-446655440000";
const secondTag = "550e8400-e29b-41d4-a716-446655440001";

test("parses and deduplicates repeated tag filters while preserving search syntax", () => {
  const filters = parseMemoFilters({
    q: `C++ (test) ${"x".repeat(110)}`,
    tag: [firstTag, secondTag, firstTag, "not-a-uuid"],
    type: "SQL",
    favorite: "true",
    createdFrom: "2026-02-01",
    updatedTo: "2026-02-28",
    sort: "favorited",
    direction: "asc",
    page: "4",
  });

  assert.deepEqual(filters.tags, [firstTag, secondTag]);
  assert.equal(filters.q, `C++ (test) ${"x".repeat(89)}`);
  assert.equal(filters.type, "SQL");
  assert.equal(filters.favoritesOnly, true);
  assert.equal(filters.createdFrom, "2026-02-01");
  assert.equal(filters.updatedTo, "2026-02-28");
  assert.equal(filters.sort, "favorited");
  assert.equal(filters.direction, "asc");
  assert.equal(filters.page, 4);
});

test("accepts legacy single-tag URLs and rejects invalid date, sort, and page values", () => {
  const filters = parseMemoFilters({
    tag: firstTag,
    createdFrom: "2026-02-30",
    updatedTo: "yesterday",
    sort: "unknown",
    page: "-2",
  });

  assert.deepEqual(filters.tags, [firstTag]);
  assert.equal(filters.createdFrom, undefined);
  assert.equal(filters.updatedTo, undefined);
  assert.equal(filters.sort, "updated");
  assert.equal(filters.page, 1);
});
