import Link from "next/link";
import Image from "next/image";
import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";

import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth-shell">
      <header className="auth-header">
        <Link className="brand" href="/">
          <Image src="/logo.png" alt="MemoKit" width={1672} height={941} className="brand-logo" priority />
        </Link>
        <ThemeToggle />
      </header>
      <section className="auth-card-wrap">
        <Link href="/" className="auth-back"><ArrowLeft size={14} /> Retour à l’accueil</Link>
        {children}
        <p className="auth-legal">En continuant, vous acceptez nos conditions d’utilisation et notre politique de confidentialité.</p>
      </section>
      <footer className="auth-footer">© 2026 MemoKit <span>•</span> Vos connaissances restent les vôtres.</footer>
    </main>
  );
}
