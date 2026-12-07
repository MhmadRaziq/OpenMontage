# Email OTP QA

| Scenario | Fixture result | Live status |
|---|---|---|
| Send email code | Passed. The code input and confirmation were shown. | Delivery pending Supabase email configuration |
| Verify six digits | Passed with Western and Arabic-Indic digits. | Provider verification pending |
| New account | Passed. Sign-in opened onboarding. | Pending |
| Returning account | Passed. Sign-in opened the workspace. | Pending |
| Invalid or expired code | Passed for an invalid fixture code. Arabic recovery copy covers both cases. | Pending |
| Resend | Passed. Resend was disabled for 60 seconds and then re-enabled. | Pending |

Use an allowed QA mailbox with the Email provider enabled and a template that renders `{{ .Token }}`. Send one code, check delivery, and finish onboarding. Sign out and request a second code to confirm returning-user routing. Test a wrong code before using that second code. Check the resend control after its cooldown if delivery fails.

[Supabase passwordless email setup](https://supabase.com/docs/guides/auth/auth-email-passwordless)
