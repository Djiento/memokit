"use client";

export default function DashboardError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="offline-fallback-page">
      <section className="panel">
        <div className="eyebrow">CONNEXION TEMPORAIREMENT INDISPONIBLE</div>
        <h1>Vos données locales restent sur cet appareil</h1>
        <p>
          MemoKit n’a pas pu vérifier votre session ou joindre le service de données.
          Aucune déconnexion n’a été effectuée. Réessayez lorsque la connexion revient,
          ou ouvrez le mode hors ligne pour consulter les éléments déjà enregistrés localement.
        </p>
        <div className="offline-fallback-actions">
          <button className="button button-primary" type="button" onClick={reset}>Réessayer</button>
          <a className="button button-secondary" href="/pwa/offline.html">Ouvrir les données locales</a>
        </div>
      </section>
    </main>
  );
}
