"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyButton({ content }: { content: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  async function copy() {
    setFailed(false);
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFailed(true);
    }
  }

  return (
    <span className="memo-copy-action">
      <button className="button button-secondary button-small" type="button" onClick={copy}>
        {copied ? <Check size={14} /> : <Copy size={14} />}
        {copied ? "Copié" : "Copier"}
      </button>
      {failed && <span role="alert" className="memo-copy-error">Copie impossible dans ce navigateur.</span>}
    </span>
  );
}
