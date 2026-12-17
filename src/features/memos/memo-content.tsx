"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import remarkGfm from "remark-gfm";

import { useUserPreferences } from "@/features/settings/preferences-provider";
import type { MemoType } from "@/features/memos/types";

const CodePreview = dynamic(() => import("@/features/memos/code-preview"), {
  ssr: false,
  loading: () => <div className="memo-code-preview">Préparation de l’aperçu…</div>,
});
const CodeEditor = dynamic(
  () => import("@/features/memos/code-editor").then((module) => module.CodeEditor),
  {
    ssr: false,
    loading: () => <div className="memo-code-editor-loading">Chargement de l’éditeur…</div>,
  },
);

const codeTypes: MemoType[] = ["COMMAND", "CODE", "CONFIGURATION", "SQL"];

export function MemoContentField({
  memoType,
  value,
  codeLanguage,
  onChange,
  error,
}: {
  memoType: MemoType;
  value: string;
  codeLanguage: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const [preview, setPreview] = useState(false);
  const { preferences } = useUserPreferences();
  const showPreview = preferences.editorPreview && preview;
  const isCode = codeTypes.includes(memoType);
  const labels: Record<MemoType, string> = {
    COMMAND: "Commande",
    CODE: "Code",
    CONFIGURATION: "Configuration",
    PROCEDURE: "Procédure (Markdown)",
    NOTE: "Note (Markdown)",
    SQL: "Requête SQL",
    SHORTCUT: "Combinaison de touches",
  };

  return (
    <div className="memo-content-field">
      <div className="memo-field-heading">
        <label id="content-label" htmlFor={isCode ? undefined : "content"}>{labels[memoType]}</label>
        <div className="memo-editor-tabs" role="tablist" aria-label="Mode d’édition">
          <button type="button" className={!showPreview ? "active" : ""} onClick={() => setPreview(false)}>Écrire</button>
          {preferences.editorPreview && (
            <button type="button" className={showPreview ? "active" : ""} onClick={() => setPreview(true)}>Aperçu</button>
          )}
        </div>
      </div>
      {!showPreview ? (
        isCode ? (
          <CodeEditor
            memoType={memoType}
            language={codeLanguage}
            value={value}
            onChange={onChange}
            label={labels[memoType]}
            invalid={Boolean(error)}
          />
        ) : memoType === "SHORTCUT" ? (
          <input
            id="content"
            name="content"
            type="text"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            required
            placeholder="Ctrl + Shift + P"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "content-error" : undefined}
          />
        ) : (
          <textarea
            id="content"
            name="content"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            required
            rows={12}
            spellCheck
            className="memo-markdown-input"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "content-error" : undefined}
          />
        )
      ) : isCode ? (
        <CodePreview code={value} language={codeLanguage} />
      ) : (
        <div className="memo-markdown-preview">
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
            {value || "Aucun contenu à prévisualiser."}
          </ReactMarkdown>
        </div>
      )}
      {error && <p id="content-error" className="memo-form-error">{error}</p>}
      {memoType === "SHORTCUT" && (
        <p className="memo-field-hint">Saisissez la combinaison de touches; indiquez l’application et son usage dans la description.</p>
      )}
    </div>
  );
}

export function MemoContentDisplay({
  memoType,
  content,
  codeLanguage,
}: {
  memoType: MemoType;
  content: string;
  codeLanguage: string | null;
}) {
  if (codeTypes.includes(memoType)) {
    return <CodePreview code={content} language={codeLanguage ?? ""} />;
  }
  if (memoType === "SHORTCUT") {
    return <div className="memo-shortcut-display"><kbd>{content}</kbd></div>;
  }
  return (
    <div className="memo-markdown-preview memo-detail-markdown">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {content}
      </ReactMarkdown>
    </div>
  );
}
