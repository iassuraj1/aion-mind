# Aion Mind Supabase Setup

This app uses one shared Supabase PostgreSQL database for both the web app and
the Electron desktop app. Do not create separate desktop/web databases.

## 1. Create the Supabase Project

1. Open https://supabase.com/dashboard.
2. Create a new project.
3. Keep the database password somewhere safe.
4. Copy your project ref from the project URL or dashboard.

## 2. Apply the Schema

From the repo root:

```powershell
cd apps/web
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

This applies every file in `supabase/migrations` in order.

If PowerShell says `supabase` is not recognized, the Supabase CLI is not
installed. Use one of these options.

No global install:

```powershell
cd apps/web
pnpm dlx supabase@latest login
pnpm dlx supabase@latest link --project-ref YOUR_PROJECT_REF
pnpm dlx supabase@latest db push
```

If browser verification gets stuck, create a personal access token instead:

1. Open https://supabase.com/dashboard/account/tokens.
2. Create a token.
3. Run:

```powershell
pnpm dlx supabase@latest login --token YOUR_PERSONAL_ACCESS_TOKEN
pnpm dlx supabase@latest link --project-ref YOUR_PROJECT_REF
pnpm dlx supabase@latest db push
```

Do not commit or share the personal access token.

Or install the CLI globally on Windows with Scoop:

```powershell
scoop bucket add supabase https://github.com/supabase/scoop-bucket.git
scoop install supabase
supabase login
```

Do not use `npm install -g supabase`; Supabase does not support global npm
installs for the CLI.

If you do not want to use the CLI, open Supabase Dashboard -> SQL Editor and run
the migration files in order: `001`, `002`, `003`, `004`, then `005`.

## 3. Connect the App

In Supabase Dashboard, open Project Settings -> API and copy the values into
`apps/web/.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=<project-url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-or-legacy-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<secret-or-legacy-service-role-key>
```

Keep `SUPABASE_SERVICE_ROLE_KEY` server-side only. Never expose it in client
components or ship it directly in desktop renderer code.

## Shared Web/Desktop Shape

Web and desktop rows live in the same tables:

- `conversations`
- `messages`
- `message_feedback`
- `model_decisions`
- `memories`
- `uploaded_files`

Rows include `client_app = 'web' | 'desktop'` for debugging and analytics, but
the user sees one shared history across both apps.
