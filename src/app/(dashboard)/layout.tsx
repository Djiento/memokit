import type { ReactNode } from "react";

import { DashboardShell } from "@/components/dashboard-shell";
import { createClient } from "@/lib/supabase/server";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  let displayName = "Développeur";

  if (userData.user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", userData.user.id)
      .maybeSingle();

    if (profile?.display_name) displayName = profile.display_name;
  }

  return <DashboardShell displayName={displayName}>{children}</DashboardShell>;
}
