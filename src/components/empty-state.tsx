import type { ReactNode } from "react";
import { FilePlus2 } from "lucide-react";

export function EmptyState({ title, description, icon }: { title: string; description: string; icon?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon ?? <FilePlus2 size={23} />}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="empty-note">Cette fonctionnalité sera disponible dans une prochaine étape.</span>
    </div>
  );
}
