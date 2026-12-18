import Link from "next/link";
import { ArrowLeft, MailCheck } from "lucide-react";

export default async function WaitingConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; confirmed?: string; emailRedirectSetup?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="auth-card">
      <div className="auth-icon"><MailCheck size={20} /></div>
      <div className="eyebrow">DERNIÈRE ÉTAPE</div>
      <h1>Confirmez votre adresse email</h1>
      <p className="auth-intro">
        {params.emailRedirectSetup === "1"
          ? "L’URL de redirection des emails est mal configurée sur le serveur. Vérifiez NEXT_PUBLIC_SITE_URL et les URLs autorisées dans Supabase Auth."
          : params.confirmed === "0"
          ? "Votre adresse doit être confirmée avant de vous connecter."
          : "Un email de confirmation a été envoyé."}
      </p>
      {params.email && <div className="auth-status">{params.email}</div>}
      <p className="auth-detail">Consultez votre boîte de réception et vos courriers indésirables.</p>
      <form action="/api/auth/resend" method="post" className="auth-form">
        <input type="hidden" name="email" value={params.email ?? ""} />
        <button className="button button-primary auth-submit" type="submit">Renvoyer l’email</button>
      </form>
      <p className="auth-switch"><Link href="/connexion"><ArrowLeft size={12} /> Retour à la connexion</Link></p>
    </div>
  );
}
