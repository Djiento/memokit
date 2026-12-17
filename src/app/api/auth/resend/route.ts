import { NextResponse, type NextRequest } from "next/server";

import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "").trim();
  if (email && hasSupabaseEnv()) {
    const supabase = await createClient();
    await supabase.auth.resend({
      type: "signup",
      email,
      options: {
        emailRedirectTo: `${new URL(request.url).origin}/auth/callback?next=/dashboard`,
      },
    });
  }
  return NextResponse.redirect(
    new URL(`/attente-confirmation?email=${encodeURIComponent(email)}&resent=1`, request.url),
  );
}
