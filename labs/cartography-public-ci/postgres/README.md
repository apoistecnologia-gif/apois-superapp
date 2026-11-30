# PostgreSQL street-index migration feasibility

This is a disposable PostgreSQL 17 lab, not a Supabase migration. The existing production projects are never contacted. Only aggregated CNEFE 2022 street clusters are exported from the already verified SQLite builder. No individual address record or user data is stored or uploaded. All client roles denied. The benchmark measures exact and misspelled searches and relation size; exact ranking is required, other recovery rates are reported. PostgreSQL search ranking differs from SQLite and must be verified. No public RPC or Edge Function is deployed. Future authenticated endpoint requires explicit privilege design, load tests, and a controlled rollout. No new paid service.

Source: previously approved four-city SQLite benchmark. The first target is IBGE, not the 302 MB OSM regional index. Map hosting and routing remain separate gates.

CSV fields are explicitly quoted, preserving empty strings as text (never NULL). The second run checks every returned candidate, the complete pinned aggregate count, and preservation of aliases without a street type.

## Verified baseline, 2026-11-30
GitHub run 46536603756 passed at 36954c1a16511fa4ad2e33bdb01cfd97675cac9e: 11,112 street clusters, 4,131 aliases; 1,200 queries, 2,291 returned candidates, 400/400 exact, 399/400 joined, 389/400 one-edit, no wrong-city result. Index relations 9,420,800 bytes. 1.527 seconds for the batch of 1,200 local SQL searches; not a remote API or concurrent load test.

The next test introduces a server-only SECURITY INVOKER RPC. It explicitly revokes client access even under permissive legacy default grants. No production deployment. The gateway must validate an authenticated session, server-managed pilot eligibility and quotas before the privileged RPC; never ship a service key to the app. This SQL role test does not prove actual Supabase Data API configuration, session validation or rate limiting.
