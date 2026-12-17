import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(currentDirectory, "../../src/features/organization/validation.ts");
const source = readFileSync(sourcePath, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const validationModule = new Module(sourcePath);
validationModule.filename = sourcePath;
validationModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
validationModule._compile(compiled, sourcePath);
const { categorySchema, collectionSchema, slugify, technologySchema } = validationModule.exports;

const validCategory = {
  id: "",
  name: "Frontend",
  description: "",
  iconKey: "Layers3",
  color: "#6674DC",
  position: "10",
};

test("validates organization fields and normalizes catalog slugs", () => {
  assert.equal(categorySchema.safeParse(validCategory).success, true);
  assert.equal(slugify("Bases de données"), "bases-de-donnees");
  assert.equal(
    technologySchema.safeParse({
      ...validCategory,
      categoryId: "550e8400-e29b-41d4-a716-446655440000",
    }).success,
    true,
  );
  assert.equal(
    collectionSchema.safeParse({
      ...validCategory,
      technologyId: "550e8400-e29b-41d4-a716-446655440001",
    }).success,
    true,
  );
});

test("rejects invalid colors, icon keys, names, and relationship identifiers", () => {
  assert.equal(categorySchema.safeParse({ ...validCategory, name: " " }).success, false);
  assert.equal(categorySchema.safeParse({ ...validCategory, color: "red" }).success, false);
  assert.equal(categorySchema.safeParse({ ...validCategory, iconKey: "NotAnIcon" }).success, false);
  assert.equal(
    technologySchema.safeParse({
      ...validCategory,
      categoryId: "not-a-uuid",
    }).success,
    false,
  );
  assert.equal(
    collectionSchema.safeParse({
      ...validCategory,
      technologyId: "not-a-uuid",
    }).success,
    false,
  );
});
