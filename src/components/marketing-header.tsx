import Link from "next/link";
import Image from "next/image";
import { ArrowRight } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { PwaInstallButton } from "@/features/offline/pwa-controls";

export function MarketingHeader() {
  return (
    <header className="marketing-header">
      <Link className="brand" href="/">
        <Image src="/logo.png" alt="MemoKit" width={1672} height={941} className="brand-logo" priority />
      </Link>
      <nav className="marketing-nav" aria-label="Navigation principale">
        <Link href="#principes">La méthode</Link>
        <Link href="/connexion">Connexion</Link>
      </nav>
      <div className="header-actions">
        <PwaInstallButton />
        <ThemeToggle />
        <Link className="button button-primary button-small" href="/inscription">
          Commencer <ArrowRight size={15} />
        </Link>
      </div>
    </header>
  );
}
