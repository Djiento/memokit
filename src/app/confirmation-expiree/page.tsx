import Link from "next/link";
import { Link2Off } from "lucide-react";

export default function ConfirmationExpiredPage() {
  return (
    <div className="auth-card">
      <div className="auth-icon"><Link2Off size={20} /></div>
      <div className="eyebrow">LIEN NON VALIDE</div>
      <h1>Confirmation impossible</h1>
      <p className="auth-intro">Le lien est expiré ou a déjà été utilisé.</p>
      <Link className="button button-primary auth-submit" href="/connexion">Retour à la connexion</Link>
      <p className="auth-switch"><Link href="/inscription">Créer ou compléter une inscription</Link></p>
    </div>
  );
}
