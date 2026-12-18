"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  BookMarked, BookmarkCheck, BookOpen, Boxes, ChevronDown, Clock3, FolderKanban, Heart, Home,
  Layers3, LogOut, Puzzle, Rss, Search, Settings2, Tags,
} from "lucide-react";
import type { ReactNode } from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { OfflineStatus, PwaInstallButton } from "@/features/offline/pwa-controls";
import { SyncCoordinator } from "@/features/offline/sync-coordinator";
import { cn } from "@/lib/utils";
import { signoutAction } from "@/app/actions/auth";

const navItems = [
  { href: "/dashboard", label: "Vue d’ensemble", icon: Home },
  { href: "/memos", label: "Mes mémos", icon: BookMarked },
  { href: "/categories", label: "Catégories", icon: Layers3 },
  { href: "/technologies", label: "Technologies", icon: Boxes },
  { href: "/bibliotheque", label: "Bibliothèque", icon: BookOpen },
  { href: "/ma-bibliotheque", label: "Ma bibliothèque", icon: BookmarkCheck },
  { href: "/plugins", label: "Plugins et extensions", icon: Puzzle },
  { href: "/nouveautes", label: "Nouveautés", icon: Rss },
  { href: "/collections", label: "Collections", icon: FolderKanban },
  { href: "/favoris", label: "Favoris", icon: Heart },
  { href: "/recents", label: "Mémos récents", icon: Clock3 },
  { href: "/tags", label: "Tags", icon: Tags },
];

export function DashboardShell({
  children,
  displayName = "Développeur",
  ownerId,
}: {
  children: ReactNode;
  displayName?: string;
  ownerId: string | null;
}) {
  const pathname = usePathname();
  const initials = displayName.trim().slice(0, 1).toUpperCase() || "D";

  return (
    <div className="dashboard-frame">
      {ownerId && <SyncCoordinator ownerId={ownerId} />}
      <aside className="sidebar">
        <Link className="brand sidebar-brand" href="/dashboard">
          <Image src="/logo.png" alt="MemoKit" width={1672} height={941} className="brand-logo" priority />
        </Link>
        <button className="workspace-switcher">
          <span className="workspace-avatar">M</span>
          <span><strong>Espace personnel</strong><small>Plan gratuit</small></span>
          <ChevronDown size={15} />
        </button>
        <div className="sidebar-label">ESPACE DE TRAVAIL</div>
        <nav className="sidebar-nav" aria-label="Navigation de l’espace de travail">
          {navItems.map(({ href, label, icon: Icon }) => (
            <Link className={cn("nav-link", (pathname === href || pathname.startsWith(`${href}/`)) && "nav-link-active")} href={href} key={href}>
              <Icon size={17} strokeWidth={1.8} /> {label}
              {href === "/memos" && <span className="nav-count">0</span>}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="storage-card"><div className="storage-heading"><span>Votre espace</span><span>0 / 100</span></div><div className="storage-bar"><span /></div><small>mémos enregistrés</small></div>
          <Link className={cn("nav-link", pathname === "/parametres" && "nav-link-active")} href="/parametres"><Settings2 size={17} strokeWidth={1.8} /> Paramètres</Link>
          <div className="profile-row"><div className="profile-avatar">{initials}</div><span><strong>{displayName}</strong><small>Compte MemoKit</small></span><form action={signoutAction}><button className="profile-logout" type="submit" aria-label="Se déconnecter"><LogOut size={15} /></button></form></div>
        </div>
      </aside>
      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="breadcrumb"><span>Mon espace</span><span className="breadcrumb-separator">/</span><span className="breadcrumb-current">{navItems.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.label ?? "Paramètres"}</span></div>
          <div className="topbar-actions"><button className="search-trigger"><Search size={16} /><span>Rechercher un mémo…</span><kbd>⌘ K</kbd></button><PwaInstallButton /><ThemeToggle /><div className="topbar-avatar">{initials}</div></div>
        </header>
        <OfflineStatus />
        <div className="workspace-content">{children}</div>
      </main>
    </div>
  );
}
