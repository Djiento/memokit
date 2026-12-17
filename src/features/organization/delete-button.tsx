"use client";

import { useActionState } from "react";

import type { OrganizationActionState } from "@/features/organization/types";

type DeleteAction = (
  state: OrganizationActionState,
  formData: FormData,
) => Promise<OrganizationActionState>;

export function DeleteButton({
  action,
  id,
  label = "Archiver",
  confirmMessage,
  disabled = false,
}: {
  action: DeleteAction;
  id: string;
  label?: string;
  confirmMessage: string;
  disabled?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
      className="organization-delete"
    >
      <input type="hidden" name="id" value={id} />
      <button className="button button-danger" type="submit" disabled={disabled || pending}>
        {pending ? "En cours…" : label}
      </button>
      {state.error && <p className="memo-form-error" role="alert">{state.error}</p>}
      {state.success && <p className="memo-success" role="status">{state.success}</p>}
    </form>
  );
}
