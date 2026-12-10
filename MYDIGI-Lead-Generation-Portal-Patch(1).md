# MYDIGI Lead Generation — Portal and Admin Integration

This integration adds Lead Generation as service 7 inside the existing MYDIGI login, Customer Portal, and Admin Panel. It does not create a separate login or CRM.

## 1. Add the workspace script
In `customer-portal.html`, add this after the Supabase JavaScript library and before the portal's inline application script:

```html
<script src="./lead-generation-workspace.js"></script>
```

Upload `lead-generation-workspace.js` into the same GitHub Pages folder as `customer-portal.html`.

## 2. Add the workspace container
Inside the portal's main content area, after the existing `recordsView` section, add:

```html
<section id="leadGenerationView" class="hidden"></section>
```

## 3. Add the service definition
In the customer portal `serviceDefs` catalogue, add this entry after the existing `learn` entry:

```js
{
  key: "lead_generation",
  name: "Lead Generation",
  description: "Find, follow up and convert prospects for four MYDIGI services.",
  functions: [
    "lead_view", "lead_create", "lead_update", "lead_delete",
    "generate_lead_draft", "lead_report", "service_handover"
  ]
}
```

Use the same shape/property names as the existing `serviceDefs` entries if they differ; preserve all six existing entries.

## 4. Route the tile to its own workspace
In the existing service-tile click handler, route `lead_generation` to the new view and leave all other services on their current route:

```js
if (serviceKey === "lead_generation") {
  openLeadGeneration();
} else {
  openRecords(serviceKey);
}
```

Use the actual variable name from the existing handler in place of `serviceKey`.

Add this function near the existing `openRecords()` function. Adapt only variable names if the existing portal uses different names:

```js
function openLeadGeneration() {
  document.getElementById("recordsView")?.classList.add("hidden");
  const view = document.getElementById("leadGenerationView");
  view?.classList.remove("hidden");
  document.getElementById("dashboardView")?.classList.add("hidden");

  window.MYDIGILeadGeneration.init({
    db,
    root: view,
    companyId: activeCompany.id,
    companyName: companyName(),
    user: session.user,
    back: () => {
      view.classList.add("hidden");
      document.getElementById("dashboardView")?.classList.remove("hidden");
      renderTiles();
    }
  });
}
```

The exact dashboard container/function names may differ in your current portal source. Match the existing navigation pattern rather than renaming existing functions or elements.

If the portal displays a count such as `X of 6 services enabled`, replace the hard-coded `6` with the service catalogue length, e.g. `serviceDefs.length`.

## 5. Add Lead Generation to Admin Panel
In `admin.html`:
- Change the heading `All 6 MYDIGI Services` to `All 7 MYDIGI Services`.
- Add a `lead_generation` entry to the existing Admin service catalogue after `learn`.
- Give it the same seven function keys listed in section 3.
- Preserve the existing generic service-access and function-permission save handlers. They should continue to control access to the new service.

The Super Admin should grant/revoke this service to a company using the existing access controls. Do not grant it to every customer automatically.

## 6. Update service-worker cache
In `sw.js`:
- Change the shell cache version from `mydigi-shell-v1` to `mydigi-shell-v2` (or increment the current version by one if it has changed).
- Add `./lead-generation-workspace.js` to the existing shell asset list.

## 7. Commit together
Commit these four files to the existing `main` branch:
1. `customer-portal.html`
2. `admin.html`
3. `sw.js`
4. `lead-generation-workspace.js`

Do not change the official MYDIGI URLs, Supabase URL, or anon key. Never place a Supabase service-role key in browser code.

## 8. Test
Open the official Main MYDIGI Portal in Google Chrome:

https://mydiginotebook.github.io/mydigiteam/

Sign in with the existing internal user `tagent@note.com`. The company is `MYDIGI Internal`; its `lead_generation` admin permission has already been verified in Supabase. Do not rerun the account-assignment SQL.

Check:
- Lead Generation tile appears for the internal account.
- A test lead can be saved and reloaded.
- Draft generation returns the safe template fallback if no AI provider is configured.
- Copying/opening WhatsApp does not count as sent.
- Only the explicit “I have sent it” confirmation increments message touches.
- Cross-service discovery can prepare drafts for ANGAD, MYDIGI SITE, and Home Maintenance.

## Important safeguards
- Existing six MYDIGI services and the Payment Follow-up engine remain unchanged.
- Lead Generation uses `lead_generation_leads` and `lead_generation_events`, not `service_records`.
- No automatic WhatsApp, SMS, email, scraping, or bulk messaging.
- The current Edge Function uses a free template fallback; it is not a generative AI model unless a provider/key is separately configured.
- Home Maintenance is remote repair organisation/monitoring/coordination, not a technician marketplace.
