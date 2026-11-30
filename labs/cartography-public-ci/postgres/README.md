# PostgreSQL street-index migration feasibility

This is a disposable PostgreSQL 17 lab, not a Supabase migration. The existing production projects are never contacted. Only aggregated CNEFE 2022 street clusters are exported from the already verified SQLite builder. No individual address record or user data is stored or uploaded. All client roles denied. The benchmark measures exact and misspelled searches and relation size; exact ranking is required, other recovery rates are reported. PostgreSQL search ranking differs from SQLite and must be verified. No public RPC or Edge Function is deployed. Future authenticated endpoint requires explicit privilege design, load tests, and a controlled rollout. No new paid service.

Source: previously approved four-city SQLite benchmark. The first target is IBGE, not the 302 MB OSM regional index. Map hosting and routing remain separate gates.

CSV fields are explicitly quoted, preserving empty strings as text (never NULL). The second run checks every returned candidate, the complete pinned aggregate count, and preservation of aliases without a street type.
