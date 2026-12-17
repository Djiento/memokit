"use client";

import { AlertTriangle, RotateCw } from "lucide-react";

export function ResourceError({ reset }: { reset: () => void }) {
  return (
    <section className="panel resource-empty" role="alert">
      <div className="resource-empty-icon"><AlertTriangle size={20} /></div>
      <h2>Cette section n’a pas pu être chargée</h2>
      <p>Une erreur a empêché le chargement des ressources. Réessayez; aucune information sensible n’est affichée ici.</p>
      <button className="button button-secondary" onClick={reset} type="button"><RotateCw size={14} /> Réessayer</button>
    </section>
  );
}
