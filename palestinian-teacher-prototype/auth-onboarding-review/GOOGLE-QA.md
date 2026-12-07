# Google sign-in QA

The prototype uses Supabase's Google OAuth flow with PKCE. No Google account was used for this review. A Supabase project URL and public key were unavailable in the project under test, so consent, live callback, and real identity fields still need the owner’s check.

## Setup for a manual run

Apply the migration. Configure a Google Web OAuth client in Supabase Auth, add the Supabase callback URI to that Google client, and allow the frontend callback in Supabase. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` locally. Leave `VITE_AUTH_TEST_MODE` unset and use mock generation.

[Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## Manual checklist

- [ ] Open the app landing page and click the login or start CTA.
- [ ] Click المتابعة باستخدام Google. The Google account or consent screen opens.
- [ ] Confirm Google shows the expected app and domain.
- [ ] Complete consent and observe the branded callback loader followed by onboarding.
- [ ] Confirm the profile row is created with the Auth user ID and email.
- [ ] Confirm the supplied Google name and avatar render, and refresh to check session persistence.
- [ ] Complete onboarding, confirm the chosen destination opens, then open Account.
- [ ] Log out. A protected URL should return to login.
- [ ] Log in with the same Google account. The workspace should open directly.
- [ ] Cancel consent once. The Arabic recovery UI should offer Google and email.

## What the fixture covered

Playwright tested new-user callback routing, callback failure with neutral Arabic copy, profile edits, account logout, and repeat sign-in. PostgreSQL tests verified that the identity trigger initialized profile fields and that users could access only their own records.
