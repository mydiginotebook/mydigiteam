# MYDIGI Agent Upgrade — Test Checklist

## A. Before deployment
- [ ] Keep a copy of the deployed version 7 source.
- [ ] Confirm the existing Firecrawl search credentials/configuration.
- [ ] Confirm the deployed function's current environment secrets are unchanged.
- [ ] Review `index.ts` and confirm no frontend files or database policies are included.

## B. Stage 1 — genuine demand
Test with an existing permitted company account and service `home_maintenance`.
- [ ] Search using a city/locality.
- [ ] Search using a six-digit PIN code.
- [ ] A clear public request for a plumber/electrician/carpenter is eligible.
- [ ] A generic provider advertisement is excluded.
- [ ] A training/course/recruitment post is excluded.
- [ ] A directory or service-centre page is excluded.
- [ ] Candidate is labelled `stage_1_genuine_demand`.
- [ ] Candidate remains `unverified_public_candidate` and has no fabricated contact details.

## C. Stage 2 — business/project activity
- [ ] A relevant contractor/retailer/supplier with a dated project activity within seven days is eligible.
- [ ] A relevant business directory listing without a recent activity signal is excluded.
- [ ] An undated result is excluded from the seven-day count.
- [ ] A result older than seven days is excluded.
- [ ] A training, recruitment or generic promotional result is excluded.
- [ ] Candidate is labelled `stage_2_business_activity`.
- [ ] Candidate includes its source URL and published/activity date.

## D. PIN-code coverage and data quality
- [ ] A location containing a PIN code creates PIN-specific query variants.
- [ ] Results from the two stages are deduplicated by canonical URL.
- [ ] At most 10 candidates per stage are saved.
- [ ] `stage_counts.genuine_demand` plus `stage_counts.recent_business_activity` equals the returned `count`.
- [ ] No candidate is described as a confirmed customer or confirmed project.

## E. Existing Customer Portal behaviour
- [ ] Existing service selector still works.
- [ ] Existing location field accepts city/locality/PIN code without adding a new dropdown.
- [ ] Customer sees the returned total count.
- [ ] Customer does not see source URLs, snippets, candidate identities or private Admin details.
- [ ] Existing Request Details on WhatsApp CTA remains unchanged.
- [ ] Request report action saves a row in `lead_report_requests`.

## F. Existing Admin behaviour
- [ ] Admin report request list loads without permission errors.
- [ ] Admin can open the discovery run and view both stages, source URLs, snippets and dates.
- [ ] Stage 1 and Stage 2 candidates are visually distinguishable using their saved `discovery_stage` values.
- [ ] CSV export still includes candidate data.
- [ ] Existing request status workflow remains unchanged.

## G. Existing follow-up draft behaviour
- [ ] Existing lead follow-up draft action still returns a draft.
- [ ] Consent/permission checks remain active.
- [ ] Three-touch limit remains active.
- [ ] Response continues to state `auto_send: false`.

## H. Rollback
If any existing workflow fails:
1. Restore the saved version 7 `index.ts` to the same function.
2. Redeploy `lead-generation-agent` with JWT verification enabled.
3. Re-test discover, request_report and follow-up draft actions.
4. Do not alter Customer Portal or Admin Panel files as part of rollback.
