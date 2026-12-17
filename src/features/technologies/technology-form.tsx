"use client";

import { useActionState } from "react";

import { createTechnologyAction } from "@/app/actions/technologies";

export function TechnologyForm({ categories }: { categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createTechnologyAction, {});
  return (
    <form action={action} className="technology-create-form">
      {state.message && <p className="memo-form-error" role="alert">{state.message}</p>}
      <label htmlFor="technologyName">Nom de la technologie</label>
      <input id="technologyName" name="name" maxLength={100} placeholder="Ex. Next.js" required />
      <label htmlFor="technologyCategory">Catégorie</label>
      <select id="technologyCategory" name="categoryId" defaultValue="" required>
        <option value="" disabled>Choisir une catégorie</option>
        {categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
      </select>
      <button className="button button-primary" type="submit" disabled={pending || categories.length === 0}>
        {pending ? "Création…" : "Ajouter la technologie"}
      </button>
    </form>
  );
}
