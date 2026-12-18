const PRODUCTION_SITE_ORIGIN = "https://memokit.vercel.app";

type SiteUrlEnvironment = {
  NEXT_PUBLIC_SITE_URL?: string;
  SITE_URL?: string;
  NODE_ENV?: string;
  VERCEL_ENV?: string;
  VERCEL_URL?: string;
};

export function getSiteOrigin(environment: SiteUrlEnvironment = process.env): string {
  const configured = environment.NEXT_PUBLIC_SITE_URL?.trim() || environment.SITE_URL?.trim();
  const isProduction = environment.NODE_ENV === "production" && environment.VERCEL_ENV !== "preview";

  if (!configured) {
    if (isProduction) return PRODUCTION_SITE_ORIGIN;
    if (environment.VERCEL_ENV === "preview" && environment.VERCEL_URL) {
      return new URL(`https://${environment.VERCEL_URL}`).origin;
    }
    return "http://localhost:3000";
  }

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL doit être une URL absolue valide.");
  }

  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("NEXT_PUBLIC_SITE_URL doit utiliser HTTP ou HTTPS et ne contenir aucun identifiant.");
  }
  if (isProduction && url.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_SITE_URL doit utiliser HTTPS en production.");
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (isProduction && (hostname === "localhost" || hostname === "::1" || hostname === "0.0.0.0" || /^127\./.test(hostname))) {
    throw new Error("NEXT_PUBLIC_SITE_URL ne peut pas pointer vers localhost en production.");
  }

  return url.origin;
}
