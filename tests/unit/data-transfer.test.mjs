import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { zipSync } from "fflate";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

function loadTypeScriptModule(relativePath, dependencies = {}) {
  const sourcePath = path.resolve(currentDirectory, relativePath);
  const source = readFileSync(sourcePath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const loadedModule = new Module(sourcePath);
  loadedModule.filename = sourcePath;
  loadedModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  const originalRequire = loadedModule.require.bind(loadedModule);
  loadedModule.require = (specifier) =>
    Object.hasOwn(dependencies, specifier) ? dependencies[specifier] : originalRequire(specifier);
  loadedModule._compile(compiled, sourcePath);
  return loadedModule.exports;
}

const format = loadTypeScriptModule("../../src/features/data-transfer/format.ts");
const zip = loadTypeScriptModule(
  "../../src/features/data-transfer/zip.ts",
  { "@/features/data-transfer/format": format },
);

const timestamp = "2026-12-18T12:00:00.000Z";
const category = {
  id: "550e8400-e29b-41d4-a716-446655440000",
  name: "Development",
  slug: "development",
  description: null,
  iconKey: null,
  color: null,
  isActive: true,
  position: 0,
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: null,
};
const technology = {
  id: "550e8400-e29b-41d4-a716-446655440001",
  name: "TypeScript",
  slug: "typescript",
  description: null,
  iconKey: null,
  color: null,
  websiteUrl: null,
  documentationUrl: null,
  isSystem: true,
  isActive: true,
  position: 0,
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: null,
  category: { id: category.id, name: category.name, slug: category.slug, isSystem: true },
};
const memo = {
  id: "550e8400-e29b-41d4-a716-446655440002",
  title: "Typed example",
  description: null,
  memoType: "CODE",
  content: "const value: number = 1;",
  codeLanguage: "typescript",
  technologyId: technology.id,
  collectionId: null,
  visibility: "PRIVATE",
  revision: 1,
  createdAt: timestamp,
  updatedAt: timestamp,
  deletedAt: null,
  archivedAt: null,
  publishedAt: null,
  favorite: false,
  tags: [],
  technology,
  collection: null,
};
const document = {
  manifest: {
    product: "MemoKit",
    formatVersion: 1,
    backupType: "memos",
    generatedAt: timestamp,
    counts: { memos: 1, categories: 0, technologies: 1, collections: 0, tags: 0, resources: 0, attachments: 0 },
    files: [],
    limitations: [],
  },
  data: {
    categories: [],
    technologies: [technology],
    collections: [],
    tags: [],
    memos: [memo],
    selectedOfficialTechnologies: [],
    library: { personalResources: [], entries: [] },
    preferences: null,
    attachments: [],
  },
};

test("validates the supported versioned backup and rejects unknown versions", () => {
  assert.equal(format.parseBackupDocument(document).document.manifest.formatVersion, 1);
  const unsupported = format.parseBackupDocument({
    ...document,
    manifest: { ...document.manifest, formatVersion: 2 },
  });
  assert.equal(unsupported.document, null);
});

test("round-trips MemoKit Markdown metadata and preserves code language/content", () => {
  const markdown = format.serializeMemoMarkdown(memo);
  const parsed = format.parseMarkdownMemo("typed-example.md", markdown, technology.id);
  assert.equal(parsed.issue, null);
  assert.equal(parsed.memo.title, memo.title);
  assert.equal(parsed.memo.content, memo.content);
  assert.equal(parsed.memo.codeLanguage, memo.codeLanguage);
  assert.equal(parsed.memo.sourceId, memo.id);
});

test("derives private notes from ordinary Markdown without MemoKit metadata", () => {
  const parsed = format.parseMarkdownMemo("quick-note.md", "# Quick note\n\nSome text.", technology.id);
  assert.equal(parsed.issue, null);
  assert.equal(parsed.memo.title, "Quick note");
  assert.equal(parsed.memo.memoType, "NOTE");
  assert.equal(parsed.memo.visibility, "PRIVATE");
});

test("reads a valid ZIP and rejects traversal paths", () => {
  const validArchive = zipSync({ "markdown/index.md": new TextEncoder().encode("# Index") });
  assert.equal(zip.readSafeZipEntries(validArchive)[0].name, "markdown/index.md");

  const unsafeArchive = zipSync({ "../outside.md": new TextEncoder().encode("unsafe") });
  assert.throws(() => zip.readSafeZipEntries(unsafeArchive), /chemin dangereux/);
});
