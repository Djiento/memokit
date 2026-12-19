"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BookMarked, BookmarkCheck, BookOpen, Boxes, ChevronDown, Clock3, FolderKanban, Heart, Home,
  Layers3, LogOut, Menu, Puzzle, Rss, Search, Settings2, Tags, Users, X,
} from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { OfflineStatus, PwaInstallButton } from "@/features/offline/pwa-controls";
import { SyncCoordinator } from "@/features/offline/sync-coordinator";
import { cn } from "@/lib/utils";
import { signoutAction } from "@/app/actions/auth";

const navGroups = [
  {
    label: "MES MÉMOS",
    items: [
      { href: "/dashboard", label: "Vue d’ensemble", icon: Home },
      { href: "/memos", label: "Mes mémos", icon: BookMarked },
      { href: "/favoris", label: "Favoris", icon: Heart },
      { href: "/recents", label: "Mémos récents", icon: Clock3 },
      { href: "/tags", label: "Tags", icon: Tags },
    ],
  },
  {
    label: "RESSOURCES",
    items: [
      { href: "/bibliotheque", label: "Bibliothèque", icon: BookOpen },
      { href: "/ma-bibliotheque", label: "Ma bibliothèque", icon: BookmarkCheck },
      { href: "/plugins", label: "Plugins et extensions", icon: Puzzle },
      { href: "/nouveautes", label: "Nouveautés", icon: Rss },
    ],
  },
  {
    label: "COMMUNAUTÉ",
    items: [
      { href: "/communaute", label: "Découvrir", icon: Users },
      { href: "/mes-publications", label: "Mes publications", icon: Rss },
    ],
  },
  {
    label: "ORGANISATION",
    items: [
      { href: "/categories", label: "Catégories", icon: Layers3 },
      { href: "/technologies", label: "Technologies", icon: Boxes },
      { href: "/collections", label: "Collections", icon: FolderKanban },
    ],
  },
];

export function DashboardShell({
  children,
  displayName = "Développeur",
  accountEmail,
  ownerId,
}: {
  children: ReactNode;
  displayName?: string;
  accountEmail?: string;
  ownerId: string | null;
}) {
  const pathname = usePathname();
  const initials = displayName.trim().slice(0, 1).toUpperCase() || "D";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const sidebar = sidebarRef.current;
    if (!sidebar) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusable = () => sidebar.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
    );
    focusable()[0]?.focus();

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [...focusable()];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <div className="dashboard-frame">
      {ownerId && <SyncCoordinator ownerId={ownerId} />}
      <aside
        className={cn("sidebar", mobileMenuOpen && "sidebar-mobile-open")}
        id="mobile-navigation"
        ref={sidebarRef}
        aria-label="Navigation principale"
      >
        <div className="sidebar-header">
          <Link className="brand sidebar-brand" href="/dashboard">
            <Image src="/logo.png" alt="MemoKit" width={1672} height={941} className="brand-logo" priority />
          </Link>
          <button
            className="mobile-drawer-close"
            type="button"
            aria-label="Fermer le menu"
            onClick={() => {
              setMobileMenuOpen(false);
              menuButtonRef.current?.focus();
            }}
          >
            <X size={19} />
          </button>
        </div>
        <button className="workspace-switcher">
          <span className="workspace-avatar">M</span>
          <span><strong>Espace personnel</strong><small>Plan gratuit</small></span>
          <ChevronDown size={15} />
        </button>
        <nav className="sidebar-nav" aria-label="Navigation de l’espace de travail">
          {navGroups.map((group) => (
            <div className="sidebar-nav-group" key={group.label}>
              <div className="sidebar-label">{group.label}</div>
              {group.items.map(({ href, label, icon: Icon }) => (
                <Link
                  className={cn("nav-link", (pathname === href || pathname.startsWith(`${href}/`)) && "nav-link-active")}
                  href={href}
                  key={href}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Icon size={17} strokeWidth={1.8} /> {label}
                  {href === "/memos" && <span className="nav-count">0</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="storage-card"><div className="storage-heading"><span>Votre espace</span><span>0 / 100</span></div><div className="storage-bar"><span /></div><small>mémos enregistrés</small></div>
          <Link className={cn("nav-link", pathname === "/parametres" && "nav-link-active")} href="/parametres" onClick={() => setMobileMenuOpen(false)}><Settings2 size={17} strokeWidth={1.8} /> Paramètres</Link>
          <div className="profile-row"><div className="profile-avatar">{initials}</div><span><strong>{displayName}</strong><small>{accountEmail || "Compte MemoKit"}</small></span><form action={signoutAction}><button className="profile-logout" type="submit" aria-label="Se déconnecter"><LogOut size={15} /></button></form></div>
        </div>
      </aside>
      {mobileMenuOpen && (
        <button
          className="mobile-drawer-backdrop"
          type="button"
          aria-label="Fermer le menu"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}
      <main className="workspace-main">
        <header className="workspace-topbar">
          <div className="workspace-topbar-leading">
            <button
              className="mobile-menu-toggle"
              type="button"
              ref={menuButtonRef}
              aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="breadcrumb"><span>Mon espace</span><span className="breadcrumb-separator">/</span><span className="breadcrumb-current">{navGroups.flatMap((group) => group.items).find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))?.label ?? "Paramètres"}</span></div>
          </div>
          <div className="topbar-actions"><button className="search-trigger"><Search size={16} /><span>Rechercher un mémo…</span><kbd>⌘ K</kbd></button><PwaInstallButton /><ThemeToggle /><div className="topbar-avatar">{initials}</div></div>
        </header>
        <OfflineStatus />
        <div className="workspace-content">{children}</div>
      </main>
    </div>
  );
}
