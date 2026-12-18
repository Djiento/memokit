import { NextResponse } from "next/server";

import { isRetryableSupabaseAuthError } from "@/lib/supabase/auth-errors";
import { createClient } from "@/lib/supabase/server";

function response(status: number, message: string) {
  return NextResponse.json(
    { message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();

  if (isRetryableSupabaseAuthError(error)) {
    return response(503, "La session Supabase est temporairement inaccessible.");
  }
  if (error || !data.user?.email_confirmed_at) {
    return response(401, "La session a expiré ou doit être renouvelée.");
  }

  const { error: databaseError } = await supabase
    .from("profiles")
    .select("id")
    .eq("id", data.user.id)
    .maybeSingle();
  if (databaseError) {
    return response(503, "Le service de données est temporairement inaccessible.");
  }

  return new Response(null, {
    status: 204,
    headers: { "Cache-Control": "no-store" },
  });
}
