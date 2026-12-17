import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));
const originalResolveFilename = Module._resolveFilename;
Module._resolveFilename = function resolveFilename(request, parent, ...args) {
  if (request.startsWith("@/features/resources/")) {
    const sourceFile = path.resolve(currentDirectory, "../../src", `${request.slice(2)}.ts`);
    return originalResolveFilename.call(this, sourceFile, parent, ...args);
  }
  return originalResolveFilename.call(this, request, parent, ...args);
};

function loadTypeScriptModule(relativePath) {
  const sourcePath = path.resolve(currentDirectory, "../../src", relativePath);
  const source = readFileSync(sourcePath, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const loaded = new Module(sourcePath);
  loaded.filename = sourcePath;
  loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
  loaded._compile(compiled, sourcePath);
  return loaded.exports;
}

const { parseResourceFilters, parseResourceUpdateFilters } = loadTypeScriptModule("features/resources/filters.ts");
const { getVerifiedUpdateHref } = loadTypeScriptModule("features/resources/verification.ts");
const { personalResourceSchema, resourceUpdateSchema } = loadTypeScriptModule("features/resources/validation.ts");

test("parses combined catalog filters and ignores blank select values", () => {
  const parsed = parseResourceFilters({
    q: "TypeScript",
    publisher: "Microsoft",
    type: "LIBRARY",
    category: "550e8400-e29b-41d4-a716-446655440000",
    status: "",
    source: "all",
    favorites: "true",
    tracking: "followed",
    sort: "name",
    page: "3",
  });

  assert.equal(parsed.error, null);
  assert.equal(parsed.filters.q, "TypeScript");
  assert.equal(parsed.filters.publisher, "Microsoft");
  assert.equal(parsed.filters.type, "LIBRARY");
  assert.equal(parsed.filters.status, undefined);
  assert.equal(parsed.filters.favoritesOnly, true);
  assert.equal(parsed.filters.tracking, "followed");
  assert.equal(parsed.filters.page, 3);
});

test("returns a visible validation warning for malformed filters", () => {
  const parsed = parseResourceFilters({ type: "UNKNOWN", page: "-1" });

  assert.match(parsed.error, /invalides/);
  assert.equal(parsed.filters.page, 1);
  assert.equal(parsed.filters.type, undefined);
});

test("accepts an empty update resource filter and rejects malformed resource IDs", () => {
  assert.deepEqual(parseResourceUpdateFilters({ resource: "", page: "2" }), {
    filters: { resource: undefined, status: "unread", page: 2 },
    error: null,
  });
  assert.equal(parseResourceUpdateFilters({ status: "read" }).filters.status, "read");
  assert.equal(parseResourceUpdateFilters({ status: "other" }).filters.status, "unread");
  assert.match(parseResourceUpdateFilters({ resource: "not-an-id" }).error, /invalide/);
});

test("only exposes update links on the resource's verified HTTPS origins", () => {
  const resource = {
    website_url: "https://example.dev/",
    documentation_url: "https://docs.example.dev/",
    repository_url: "https://github.com/acme/tool",
    marketplace_url: null,
  };

  assert.equal(
    getVerifiedUpdateHref("https://github.com/acme/tool/releases/tag/v2", resource),
    "https://github.com/acme/tool/releases/tag/v2",
  );
  assert.equal(getVerifiedUpdateHref("https://github.com/other/project/releases", resource), null);
  assert.equal(getVerifiedUpdateHref("https://example.dev/releases", resource), "https://example.dev/releases");
  assert.equal(getVerifiedUpdateHref("https://example.dev.attacker.test/releases", resource), null);
  assert.equal(getVerifiedUpdateHref("http://example.dev/releases", resource), null);
  assert.equal(getVerifiedUpdateHref("https://example.dev/releases", resource, false), null);
});

test("validates optional personal-resource fields and rejects non-HTTPS links", () => {
  const personalResource = {
    name: "Mon outil",
    resourceType: "TOOL",
    publisher: "",
    description: "",
    websiteUrl: "",
    documentationUrl: "https://docs.example.dev/",
    repositoryUrl: "",
    marketplaceUrl: "",
    packageName: "",
    externalIdentifier: "",
    latestVersion: "",
    iconKey: "",
    categoryId: "",
  };
  const valid = personalResourceSchema.safeParse(personalResource);

  assert.equal(valid.success, true);
  assert.equal(valid.data.categoryId, null);
  assert.equal(personalResourceSchema.safeParse({ ...personalResource, websiteUrl: "http://example.dev" }).success, false);
  assert.equal(personalResourceSchema.safeParse({ ...personalResource, iconKey: "UnknownIcon" }).success, false);
});

test("validates personal resource updates without accepting non-HTTPS publication links", () => {
  const update = {
    title: "Version 2",
    description: "",
    version: "2.0.0",
    externalId: "",
    releaseUrl: "https://example.dev/releases/2",
    releasedAt: "2026-12-17",
  };
  assert.equal(resourceUpdateSchema.safeParse(update).success, true);
  assert.equal(resourceUpdateSchema.safeParse({ ...update, releaseUrl: "http://example.dev" }).success, false);
  assert.equal(resourceUpdateSchema.safeParse({ ...update, title: "" }).success, false);
});
