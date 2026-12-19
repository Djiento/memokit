import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv, hasSupabaseEnv } from "@/lib/env";
import { isRetryableSupabaseAuthError } from "@/lib/supabase/auth-errors";
import type { Database } from "@/types/database.types";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!hasSupabaseEnv()) return response;

  const env = getSupabaseEnv();
  const supabase = createServerClient<Database>(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const { data } = await supabase.auth.getClaims();
  const privatePrefixes = [
    "/dashboard",
    "/memos",
    "/categories",
    "/technologies",
    "/favoris",
    "/parametres",
    "/mes-publications",
  ];
  const isPrivate = privatePrefixes.some((prefix) =>
    request.nextUrl.pathname === prefix || request.nextUrl.pathname.startsWith(`${prefix}/`),
  );

  if (isPrivate) {
    const { data: userData, error } = await supabase.auth.getUser();
    const user = userData.user;
    if (isRetryableSupabaseAuthError(error)) return response;
    if (error || !user || !user.email_confirmed_at) {
      const loginUrl = new URL("/connexion", request.url);
      if (user && !user.email_confirmed_at) {
        loginUrl.pathname = "/attente-confirmation";
        loginUrl.searchParams.set("email", user.email ?? "");
      }
      return NextResponse.redirect(loginUrl);
    }
  }

  if (
    data?.claims &&
    (request.nextUrl.pathname === "/connexion" || request.nextUrl.pathname === "/inscription")
  ) {
    const { data: userData } = await supabase.auth.getUser();
    if (userData.user?.email_confirmed_at) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
  }

  return response;
}
