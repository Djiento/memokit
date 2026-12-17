"use client";

import CodeMirror from "@uiw/react-codemirror";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { python } from "@codemirror/lang-python";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { StreamLanguage } from "@codemirror/language";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { EditorView, type Extension } from "@uiw/react-codemirror";
import { useMemo } from "react";

import { useUserPreferences } from "@/features/settings/preferences-provider";
import type { MemoType } from "@/features/memos/types";

function getLanguageExtension(memoType: MemoType, language: string): Extension[] {
  const normalized = language.trim().toLowerCase();
  const fileLanguage = normalized.split(".").pop() ?? normalized;
  const aliases: Record<string, string> = {
    bash: "shell",
    js: "javascript",
    jsx: "javascript",
    mysql: "sql",
    pgsql: "sql",
    postgres: "sql",
    postgresql: "sql",
    ps1: "powershell",
    py: "python",
    sh: "shell",
    sqlite: "sql",
    ts: "typescript",
    tsx: "typescript",
    yml: "yaml",
    zsh: "shell",
  };
  const selectedLanguage = aliases[fileLanguage] ?? aliases[normalized] ?? fileLanguage;

  if (memoType === "COMMAND") {
    return [StreamLanguage.define(/powershell|pwsh|ps1/.test(normalized) ? powerShell : shell)];
  }
  if (memoType === "SQL" || selectedLanguage === "sql") {
    return [sql()];
  }
  if (selectedLanguage === "json" || selectedLanguage === "jsonc") return [json()];
  if (selectedLanguage === "yaml") return [yaml()];
  if (["css", "scss", "less"].includes(selectedLanguage)) return [css()];
  if (["html", "xml"].includes(selectedLanguage)) return [html()];
  if (["markdown", "md"].includes(selectedLanguage)) return [markdown()];
  if (selectedLanguage === "python") return [python()];
  if (["javascript", "typescript"].includes(selectedLanguage)) {
    return [
      javascript({
        jsx: /^(jsx|tsx)$/.test(normalized),
        typescript: selectedLanguage === "typescript",
      }),
    ];
  }
  if (selectedLanguage === "shell") return [StreamLanguage.define(shell)];
  if (selectedLanguage === "powershell") return [StreamLanguage.define(powerShell)];
  return [];
}

export function CodeEditor({
  memoType,
  language,
  value,
  onChange,
  label,
  invalid,
}: {
  memoType: MemoType;
  language: string;
  value: string;
  onChange: (value: string) => void;
  label: string;
  invalid: boolean;
}) {
  const { preferences } = useUserPreferences();
  const editorTheme = useMemo(
    () => EditorView.theme({
      "&": {
        border: "1px solid var(--line)",
        borderRadius: "8px",
        backgroundColor: "var(--memo-editor-background)",
        color: "var(--memo-editor-foreground)",
        fontSize: `${preferences.editorFontSize}px`,
      },
      ".cm-scroller": {
        fontFamily: 'Consolas, "Cascadia Code", monospace',
        lineHeight: "1.65",
      },
      ".cm-gutters": {
        borderRight: "1px solid var(--line)",
        backgroundColor: "var(--memo-editor-gutter)",
        color: "var(--memo-editor-muted)",
      },
      ".cm-activeLineGutter, .cm-activeLine": {
        backgroundColor: "var(--primary-soft)",
      },
      ".cm-content": {
        padding: "12px 0",
      },
    }),
    [preferences.editorFontSize],
  );
  const extensions = useMemo(
    () => [
      ...getLanguageExtension(memoType, language),
      editorTheme,
      ...(preferences.editorWordWrap ? [EditorView.lineWrapping] : []),
      EditorView.contentAttributes.of({
        id: "content",
        "aria-label": label,
        "aria-invalid": String(invalid),
        "aria-describedby": invalid ? "content-error" : "",
      }),
    ],
    [editorTheme, invalid, label, language, memoType, preferences.editorWordWrap],
  );

  return (
    <>
      <CodeMirror
        className={`memo-code-editor editor-theme-${preferences.editorTheme}`}
        value={value}
        onChange={onChange}
        extensions={extensions}
        basicSetup={{
          lineNumbers: preferences.editorLineNumbers,
          foldGutter: true,
          highlightActiveLine: true,
          highlightActiveLineGutter: preferences.editorLineNumbers,
          tabSize: preferences.editorIndentSize,
        }}
        indentWithTab
        minHeight="260px"
        maxHeight="620px"
      />
      <input type="hidden" name="content" value={value} />
    </>
  );
}
