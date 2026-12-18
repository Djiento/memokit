import { NextResponse, type NextRequest } from "next/server";

import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getSiteOrigin } from "@/lib/site-url";

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim();
  if (email && hasSupabaseEnv()) {
    let origin: string;
    try {
      origin = getSiteOrigin();
    } catch {
      return NextResponse.redirect(
        new URL(`/attente-confirmation?email=${encodeURIComponent(email)}&emailRedirectSetup=1`, request.url),
      );
    }
    const supabase = await createClient();
    await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=/dashboard`,
      },
    });
  }
  return NextResponse.redirect(
    new URL(`/attente-confirmation?email=${encodeURIComponent(email)}&resent=1`, request.url),
  );
}
