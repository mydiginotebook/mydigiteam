# MYDIGI TEAM website starter

## Files
- `index.html` — common customer login and starter dashboard
- `admin.html` — separate Super Admin login and starter dashboard
- `admin-read-policies.sql` — SQL needed for Super Admin company listing

## Deploy on GitHub Pages
1. Upload `index.html` and `admin.html` to the root of `mydiginotebook/mydigiteam` on branch `main`.
2. In Supabase SQL Editor, run `admin-read-policies.sql`.
3. In GitHub repository Settings → Pages, choose Deploy from a branch, branch `main`, folder `/ (root)`, then Save.
4. Customer URL: `https://mydiginotebook.github.io/mydigiteam/`
5. Super Admin URL: `https://mydiginotebook.github.io/mydigiteam/admin.html`

## Important
- The Supabase publishable/anon key is intended for browser use. Database access must be protected by RLS.
- Never put the Supabase `service_role` / secret key in HTML or JavaScript.
- This is the first login/dashboard shell. The activity modules, permissions UI, secure Super Admin user provisioning (Edge Function), and report exports are not implemented yet.
- The app does not create public sign-ups. Users must be provisioned by an authorised server-side process.
