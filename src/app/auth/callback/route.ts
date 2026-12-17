import { NextResponse, type NextRequest } from "next/server";

import { hasSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextParam = requestUrl.searchParams.get("next");
  const next =
    nextParam?.startsWith("/") && !nextParam.startsWith("//")
      ? nextParam
      : "/dashboard";

  if (!hasSupabaseEnv()) {
    return NextResponse.redirect(new URL("/connexion?setup=1", request.url));
  }

  if (!code) {
    return NextResponse.redirect(new URL("/confirmation-expiree", request.url));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user?.email_confirmed_at) {
    return NextResponse.redirect(new URL("/confirmation-expiree", request.url));
  }

  return NextResponse.redirect(new URL(next, request.url));
}
