import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/tags/validation.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const validationModule = new Module(sourcePath);
validationModule.filename = sourcePath;
validationModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
validationModule._compile(compiled, sourcePath);
const { slugifyTag, tagSchema } = validationModule.exports;

test("normalizes accent and case variants to the same personal tag slug", () => {
  assert.equal(slugifyTag("État React"), "etat-react");
  assert.equal(slugifyTag("etat-react"), "etat-react");
});

test("validates personal tag names and optional hex colors", () => {
  assert.deepEqual(tagSchema.parse({ name: "  React  ", color: "#6674DC" }), {
    id: "",
    name: "React",
    color: "#6674DC",
  });
  assert.equal(tagSchema.safeParse({ name: "  ", color: "" }).success, false);
  assert.equal(tagSchema.safeParse({ name: "React", color: "red" }).success, false);
});
