import { CheckCircle2, CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

export function StatusMessage({
  kind,
  children,
}: {
  kind: "success" | "error";
  children: ReactNode;
}) {
  const Icon = kind === "success" ? CheckCircle2 : CircleAlert;
  return (
    <div className={`status-message status-${kind}`} role={kind === "error" ? "alert" : "status"}>
      <Icon size={16} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
