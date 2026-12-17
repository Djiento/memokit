"use client";

import { useFormStatus } from "react-dom";
import type { ReactNode } from "react";

export function ResourceSubmitButton({
  label,
  pendingLabel = "Enregistrement…",
  className = "button button-primary",
  children,
}: {
  label: string;
  pendingLabel?: string;
  className?: string;
  children?: ReactNode;
}) {
  const { pending } = useFormStatus();
  return <button className={className} type="submit" disabled={pending}>{pending ? pendingLabel : children ?? label}</button>;
}

export function ConfirmResourceActionForm({
  action,
  fieldName,
  value,
  label,
  confirmMessage,
}: {
  action: (formData: FormData) => void | Promise<void>;
  fieldName: string;
  value: string;
  label: string;
  confirmMessage: string;
}) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <input type="hidden" name={fieldName} value={value} />
      <ResourceSubmitButton
        label={label}
        pendingLabel="Suppression…"
        className="resource-action-link resource-remove-link"
      />
    </form>
  );
}
