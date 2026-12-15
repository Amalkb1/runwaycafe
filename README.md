# Runway Cafe - Supabase Shared Menu

Runway Cafe uses Supabase for shared menu data and admin authentication.

## Run locally

```sh
npm install
npm run dev
```

## Supabase setup

1. Create a Supabase project.
2. Run `supabase/migrations/001_menu.sql` in the Supabase SQL Editor.
3. Run `supabase/seed.sql` to add the existing menu.
4. Create the admin user in Supabase Authentication using `369amalkb@gmail.com`.
5. Copy `.env.example` to `.env.local` and fill in the Supabase URL, publishable key, and admin email.
6. Add the same variables to Vercel for production.

The migration creates the categories and menu items tables, public read policies, admin write policies, and the atomic `replace_menu` database function.

The WhatsApp checkout rechecks the current local menu availability and prices before opening WhatsApp.

## Admin login

The admin signs in through Supabase Authentication. Configure:

```text
VITE_SUPABASE_URL=<project URL>
VITE_SUPABASE_ANON_KEY=<publishable key>
VITE_ADMIN_EMAIL=<admin email>
```

The admin email must match the email in the Supabase Authentication account and in the RLS policies.

## Build

```sh
npm run build
```
