import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/memos/validation.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const validationModule = new Module(sourcePath);
validationModule.filename = sourcePath;
validationModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
validationModule._compile(compiled, sourcePath);
const { memoSchema, normalizeMemoTags } = validationModule.exports;

const validMemo = {
  title: "Mémo de test",
  description: "",
  memoType: "NOTE",
  content: "Contenu",
  codeLanguage: "",
  categoryId: "550e8400-e29b-41d4-a716-446655440000",
  technologyId: "550e8400-e29b-41d4-a716-446655440001",
  collectionId: "",
  visibility: "PRIVATE",
  tags: "",
};

test("accepts every memo type and defaults private visibility", () => {
  for (const memoType of ["COMMAND", "CODE", "CONFIGURATION", "PROCEDURE", "NOTE", "SQL", "SHORTCUT"]) {
    const result = memoSchema.safeParse({ ...validMemo, memoType });
    assert.equal(result.success, true, `expected ${memoType} to be accepted`);
  }
  assert.equal(memoSchema.parse(validMemo).visibility, "PRIVATE");
});

test("rejects empty titles, empty content, invalid relations and unsupported visibility", () => {
  assert.equal(memoSchema.safeParse({ ...validMemo, title: "  " }).success, false);
  assert.equal(memoSchema.safeParse({ ...validMemo, content: "" }).success, false);
  assert.equal(memoSchema.safeParse({ ...validMemo, technologyId: "not-a-uuid" }).success, false);
  assert.equal(memoSchema.safeParse({ ...validMemo, visibility: "SECRET" }).success, false);
});

test("normalizes offline memo tags with the same slug deduplication rules as server writes", () => {
  const result = normalizeMemoTags("Été, ete,  , Node.js");
  assert.deepEqual(result.tags, [
    { name: "ete", slug: "ete" },
    { name: "Node.js", slug: "node-js" },
  ]);
  assert.match(normalizeMemoTags("!!!").error, /lettre ou un chiffre/);
  assert.match(normalizeMemoTags("x".repeat(51)).error, /50 caractères/);
});
