# MYDIGI Lead Discovery Agent — Upgrade Package

## Files
- `index.ts`: proposed Edge Function source, based on the currently deployed `lead-generation-agent` version 7.
- `MYDIGI_Agent_Upgrade_Notes.md`: architecture and deployment notes.
- `MYDIGI_Agent_Test_Report.md`: pre-deployment and post-deployment test checklist.

## Scope
This upgrade changes the internal discovery search only. It preserves the existing Edge Function name and the existing action names:
- `discover`
- `request_report`
- existing lead follow-up draft action (the branch used when `action` is not `discover` or `request_report`)

The Customer Portal and Admin Panel files are not changed.

## Two discovery stages
1. Stage 1 — genuine demand signals. Filters for public posts expressing a need and a matching service requirement.
2. Stage 2 — business/project activity. Searches relevant contractors, retailers, suppliers and businesses. A result is counted in this stage only if a parseable published date is within the last seven days and its text contains both a business/category signal and a project/activity signal.

The `location` input is unchanged. It can contain a PIN code, locality, city, or a combination such as `Bhubaneswar 751001`. The Agent uses the six-digit PIN in separate query variants where present.

## Backward compatibility
The `discover` response retains the existing keys:
- `success`
- `action`
- `discovery_run_id`
- `service_interest`
- `location`
- `count`
- `status`
- `notice`

It adds `stage_counts` as an optional additive field. Existing clients that ignore unknown JSON fields should continue to work. The `lead_discovery_runs` table and `results` JSONB field are reused; no schema migration is included.

The `request_report` response and database insert flow are retained. The lead follow-up draft branch is retained and still returns `auto_send: false`.

## Safety and accuracy
- Candidate records remain `unverified_public_candidate`.
- No contact details are inferred or fabricated.
- Stage 2 excludes undated results rather than claiming they are seven-day activity.
- Stage 1 candidates and Stage 2 business activity are tagged separately in the saved `results` JSON.
- Search results are capped at 10 per stage after filtering and de-duplication.
- The same canonical source URL is not counted twice across the two stages.

## Important provider configuration check
The source retrieved from deployed version 7 made Firecrawl requests without an explicit Authorization header. This package preserves that exact request pattern to avoid silently changing existing provider configuration. Before deployment, verify that the current Firecrawl endpoint/authentication arrangement for this project still works. If Firecrawl requires a secret API key, add it as a Supabase Edge Function secret and add the documented Authorization header; do not put a secret in frontend code or commit it to GitHub.

## Deployment caution
This file has been generated from the deployed source snapshot and should be reviewed before deployment. Do not replace the live function until the test checklist is passed. Deploying an Edge Function replaces the live version immediately.

Recommended deployment:
- Function name: `lead-generation-agent`
- Entrypoint: `index.ts`
- Verify JWT: `true`
- No database migration expected.

## Manual GitHub commit
Upload this `index.ts` to the existing function source folder in the `mydiginotebook/mydigiteam` repository, preserving the repository's existing folder structure. Do not upload it over the frontend HTML files.
