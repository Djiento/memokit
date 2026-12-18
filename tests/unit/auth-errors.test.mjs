import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const sourcePath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../src/lib/supabase/auth-errors.ts",
);
const compiled = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const authErrorsModule = new Module(sourcePath);
authErrorsModule.filename = sourcePath;
authErrorsModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
authErrorsModule._compile(compiled, sourcePath);
const { isRetryableSupabaseAuthError } = authErrorsModule.exports;

test("only treats Supabase transient fetch errors as temporary session outages", () => {
  assert.equal(isRetryableSupabaseAuthError({ name: "AuthRetryableFetchError", status: 0 }), true);
  assert.equal(isRetryableSupabaseAuthError({ name: "AuthApiError", status: 400 }), false);
  assert.equal(isRetryableSupabaseAuthError(null), false);
  assert.equal(isRetryableSupabaseAuthError("network"), false);
});
