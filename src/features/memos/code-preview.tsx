"use client";

import hljs from "highlight.js/lib/common";
import "highlight.js/styles/github-dark.css";

const languageAliases: Record<string, string> = {
  sh: "bash",
  shell: "bash",
  ts: "typescript",
  js: "javascript",
  yml: "yaml",
  env: "bash",
};

export default function CodePreview({
  code,
  language,
}: {
  code: string;
  language: string;
}) {
  const normalizedLanguage = languageAliases[language.toLowerCase()] ?? language.toLowerCase();
  const highlighted = normalizedLanguage && hljs.getLanguage(normalizedLanguage)
    ? hljs.highlight(code, { language: normalizedLanguage, ignoreIllegals: true }).value
    : undefined;
  const lines = code.split("\n");

  return (
    <div className="memo-code-preview" aria-label="Aperçu du code">
      <div className="memo-code-gutter" aria-hidden="true">
        {lines.map((_, index) => <span key={index}>{index + 1}</span>)}
      </div>
      <pre><code className={normalizedLanguage ? `language-${normalizedLanguage}` : undefined}>
        {highlighted ? (
          <span dangerouslySetInnerHTML={{ __html: highlighted }} />
        ) : code}
      </code></pre>
    </div>
  );
}
