# MemoKit authentication

## Implemented flow

MemoKit uses Supabase Auth and server-side cookies for Next.js 16:

- signup creates an Auth user and stores `display_name` and `full_name` in user metadata;
- the existing `handle_new_auth_user()` trigger creates `profiles` and `user_preferences`;
- email confirmation is required before private route access;
- login is protected by `signInWithPassword`;
- password recovery uses the PKCE code callback;
- logout calls `supabase.auth.signOut()` and clears the SSR session;
- the Next.js proxy performs an optimistic session check;
- layouts and Server Components verify the user again before rendering private data.

Temporary Supabase Auth fetch errors (`AuthRetryableFetchError`) are not treated as a logout or redirected to the sign-in page. A private page that cannot be rendered offers a retry and a link to the offline shell. Local data is only selected for the previously verified account; private Server Actions and synchronization continue to require a valid Supabase session. When a session has expired, local memo changes stay queued and the user must reconnect before they can be synchronized.

## Routes

- `/inscription`
- `/connexion`
- `/attente-confirmation`
- `/confirmation-expiree`
- `/auth/callback`
- `/mot-de-passe-oublie`
- `/mise-a-jour-mot-de-passe`
- `/api/auth/resend`

Private routes include `/dashboard`, `/memos`, `/favoris`, `/recents`, `/tags`, `/categories`, `/technologies`, `/collections` and `/parametres`.

The settings page updates profile fields and account credentials only after checking the current Auth user server-side. Password and email changes use Supabase Auth; a requested email remains unconfirmed until Supabase completes its confirmation flow. Listing or revoking other sessions is not available through the current client-side Auth integration.

## Supabase Dashboard configuration

Configure the MemoKit project (`ufabmbnmsmxhmkqixplz`) explicitly:

1. **Authentication → Providers → Email**
   - enable email signup;
   - enable email confirmation.
2. **Authentication → URL Configuration**
   - add the local URL: `http://localhost:3000/**`;
   - set the production Site URL to `https://memokit.vercel.app`;
   - add approved Vercel redirect URLs for preview deployments if needed;
   - allow `/auth/callback/**` from the approved application origins.
3. **Authentication → Email Templates**
   - use the Supabase confirmation and recovery templates;
   - keep the callback URL in the template consistent with `/auth/callback?next=...`.
4. **Authentication → SMTP**
   - configure an external SMTP provider only when the default Supabase email service is not sufficient.

No secret or SMTP credential belongs in this repository.

## Vercel

Add only these variables to Vercel:

```dotenv
SUPABASE_URL=https://ufabmbnmsmxhmkqixplz.supabase.co
SUPABASE_PUBLISHABLE_KEY=<publishable-key>
NEXT_PUBLIC_SITE_URL=https://memokit.vercel.app
```

`NEXT_PUBLIC_SITE_URL` is used for signup confirmation, password recovery, email changes and resend links. If it is absent in production, the server falls back to `https://memokit.vercel.app`; it rejects localhost or non-HTTPS production values. Preview deployments use `VERCEL_URL` when no URL is configured. `SITE_URL` is accepted as a legacy server-side alias, but should not be set to localhost in production.

The application code does not change Supabase Dashboard settings. The project owner must set Site URL and allow the exact callback/preview URLs in **Authentication → URL Configuration**. Confirm that email templates preserve the `/auth/callback` PKCE flow. Never paste secrets into `NEXT_PUBLIC_*`.

## Profile and preferences

The signup trigger creates the profile and preferences. The application does not insert a second profile:

- `profiles.id` is the Auth UUID;
- `user_preferences.user_id` is the Auth UUID;
- browser and server clients never provide trusted ownership values;
- RLS remains enabled.
- settings store theme and language in their existing columns and validated display/editor choices in the existing `preferences` JSON object;
- profile pictures use a private, per-user Storage bucket and signed URLs. Their additive migration is `20261218100000_phase10_profile_avatars.sql` and must be applied manually before avatar uploads are available.

## Testing boundaries

The following require a real inbox or Supabase Auth session and are not simulated locally:

- signup email delivery;
- confirmation link exchange;
- expired confirmation links;
- password recovery email;
- password replacement;
- logout session removal;
- access by another Auth user's RLS identity.
