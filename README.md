# Unstuck Admin Dashboard

Operations dashboard for managing bookings, clinicians, onboarding applications, clients, UPI payouts, and platform settings.

## Environment Variables

Create a `.env` file (see `.env.example`) with your Supabase project URL and **anon** key (never use the `service_role` key in the frontend):

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key
```

*(If `.env` is omitted, `src/lib/supabase.js` falls back to the configured project URL and publishable anon key.)*

## Running Locally

```bash
npm install
npm run dev
```

Build and lint:

```bash
npm run build
npm run lint
```

## Admin Account Setup

Admin access cannot be granted from the dashboard UI. To create an admin user:

1. In the **Supabase Dashboard**, go to **Authentication → Users → Add user**, enter the email and password, and tick **Auto-confirm**.
2. In the **SQL Editor**, promote that user's profile:

```sql
update public.profiles set role = 'admin' where email = 'YOUR@EMAIL';
```
