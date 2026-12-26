# Supabase keep-alive (More Drama)

The previous job accepted a PostgreSQL permission-denied HTTP 401/403 as success. The project was paused on 25 December 2026 despite those green runs.

## One-time setup in the existing project

1. Open [More Drama in Supabase](https://supabase.com/dashboard/project/qgjvdxgcgvlkuwgjlack) and choose **Resume project** if it is paused. Wait until it is active.
2. Open the project's SQL Editor. Run **only** [0005_keepalive.sql](../supabase/migrations/0005_keepalive.sql), a standalone, repeatable migration. Do not reapply the previous content or form migrations to production. It creates a singleton with only a numeric ID, grants anonymous read access to that singleton only, and permits no anonymous writes; `form_requests` remains private and unchanged.
3. In [GitHub Actions → Supabase keep-alive](https://github.com/more-Drama/more-drama-site/actions/workflows/supabase-keepalive.yml), select **Run workflow** on main. The existing `SUPABASE_PUBLISHABLE_KEY` secret is sufficient. Never add a service role or database password to this job.
4. Confirm the run prints `Verified a real database read of the heartbeat row.` It must return HTTP 200 and precisely `[{"id":1}]`. A 401/403, missing table, empty result, network error or malformed response fails the job after retrying. GitHub Actions shows failures; email notifications depend on the account's Actions notification preferences.

The schedule runs at 06:17, 12:17 and 18:17 UTC daily (scheduled execution may be delayed). Each run performs a real read of one non-sensitive row. There are no fake form submissions, email sends, or changes to the editorial site. This improves the likelihood of keeping the free project awake; [Supabase documents](https://supabase.com/docs/guides/platform/free-project-pausing) that a few real daily queries are usually sufficient, not guaranteed.

The workflow is not an end-to-end collaboration-form test, and it does not prove that emails are delivered.
