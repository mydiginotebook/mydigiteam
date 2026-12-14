(function () {
  "use strict";
  const original = window.MYDIGILeadGeneration && window.MYDIGILeadGeneration.init;
  if (typeof original !== "function") {
    console.error("MYDIGI: enquiry workspace must load before Universal Search.");
    return;
  }

  // Services (people who need a service). Keys must match the Supabase function.
  const SERVICES = {
    home_interior: "Home interior design", furniture: "Furniture making", wardrobe_kitchen: "Wardrobe and modular kitchen",
    carpenter_repair: "Carpenter repair work", door_window: "Door and window work", false_ceiling: "False ceiling",
    electrical: "Electrical work", plumbing: "Plumbing work", painting: "Painting work", tiles_flooring: "Tiles and flooring",
    waterproofing: "Waterproofing and leakage repair", renovation: "Home renovation", new_house: "New house construction team",
    architect_plan: "Architect and house plan", contractor_mason: "Contractor and mason", materials: "Construction materials purchase",
    flat: "New flat required", land: "New land required", payment_followup: "Payment follow up", house_purchase: "New house required",
    finance_need: "Finance need", life_insurance: "Life insurance need", digital_marketing: "Digital marketing team required",
    jobs_required: "Jobs required", others: "Others (type the need in Keywords)"
  };
  // Prospects (shops, builders, projects)
  const PROSPECTS = {
    plywood_shops: "Plywood, boards and laminate shops", hardware_shops: "Building and furniture hardware shops",
    building_materials: "Cement, steel, bricks and sand dealers", tiles_sanitary: "Tiles, marble and sanitary shops",
    furniture_showrooms: "Furniture and modular kitchen showrooms", interior_firms: "Interior designers and decorators",
    architects_engineers: "Architects and civil engineers", contractors_builders: "Contractors and builders",
    construction_projects: "New construction projects"
  };
  // Old categories stay readable in history
  const LEGACY = {
    plywood_boards: "Plywood & Boards", doors: "Doors", hardware: "Furniture & Building Hardware", interior_design: "Interior Design & Renovation",
    modular_kitchen: "Modular Kitchen", construction: "Construction & Projects", carpentry: "Carpentry & Woodwork", electrical: "Electrical",
    plumbing: "Plumbing & Sanitary", tiles: "Tiles & Flooring", finance: "Finance Requirements",
    business_collaboration: "Business Collaboration / Partner Search", any_business: "Any Business Category",
    payment_follow_up: "Payment Follow-up", angad_follow_up: "ANGAD Business Follow-up", mydigi_site: "MYDIGI SITE",
    home_maintenance: "Home Maintenance Management"
  };
  const TYPES = { verified: "Customer demand", prospect: "Shops & projects", genuine: "Customer demand", both: "Demand + activity", project: "Project activity" };
  const labelFor = (k) => {
    k = String(k || "");
    if (k.indexOf("prospect:") === 0) return PROSPECTS[k.slice(9)] || k;
    return SERVICES[k] || LEGACY[k] || k || "—";
  };

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));
  const opts = (m, first) => (first ? `<option value="">${esc(first)}</option>` : "") +
    Object.entries(m).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");

  // Keeps the town name only: "bhubaneswar751016", "bhubaneswar , pin 751016", "Berhampur(Or)" -> town name
  function cleanPlace(s) {
    return String(s || "")
      .replace(/\([^)]*\)/g, " ").split(/[,;|]/)[0]
      .replace(/\b(pin\s*code|pincode|pin)\b.*$/i, " ")
      .replace(/\b(g\.?p\.?o|h\.?o|s\.?o|b\.?o)\b\.?/gi, " ")
      .replace(/\d+/g, " ").replace(/[^\p{L}\p{M} .'-]/gu, " ")
      .replace(/\s+/g, " ").trim();
  }

  function addEntryButton(ctx) {
    const root = ctx.root;
    if (!root || root.querySelector("[data-mydigi-universal-search]")) return;
    const header = root.querySelector(".topline") || root.firstElementChild;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.mydigiUniversalSearch = "1";
    button.textContent = "Discover Opportunities";
    button.style.cssText = "margin:10px 0;padding:11px 16px;border:0;border-radius:8px;background:#142b49;color:white;font-weight:700;cursor:pointer";
    button.addEventListener("click", () => openSearch(ctx));
    if (header && header.parentNode) header.parentNode.insertBefore(button, header.nextSibling);
    else root.prepend(button);
  }

  async function openSearch(ctx) {
    const root = ctx.root;
    root.innerHTML = `
      <div class="topline"><div><div class="eyebrow">MYDIGI AI · PUBLIC OPPORTUNITY DISCOVERY</div>
      <h2>Universal Lead Generation</h2><div class="small">Find customers who need a service, or shops, builders and new projects in your area.</div></div>
      <button type="button" data-back>Back to Enquiry CRM</button></div>
      <section class="panel">
        <h3>Search opportunities</h3>
        <div class="grid2">
          <label>What do you want to find?<select data-mode>
            <option value="search_v2">Customers who need a service</option>
            <option value="prospect_search">Shops, builders and new projects in my area</option></select></label>
          <label data-service-wrap>Service<select data-service>${opts(SERVICES, "Select service")}</select></label>
          <label data-target-wrap hidden>Who do you want to find?<select data-target>${opts(PROSPECTS, "Select")}</select></label>
          <label>Keywords (optional)<input data-keywords maxlength="180" placeholder="e.g. 2BHK interior, sliding wardrobe, urgent"></label>
          <label>Place or village (town name only)<input data-place maxlength="80" placeholder="e.g. Bhubaneswar"></label>
          <label>PIN code (6 digits)<input data-pin inputmode="numeric" maxlength="6" placeholder="e.g. 751016"></label>
          <label>District<input data-district maxlength="80"></label>
          <label>State<input data-state maxlength="80"></label>
        </div>
        <div class="actions"><button type="button" data-search>Search public opportunities</button></div>
        <p class="small" data-status role="status">Results are public, unverified signals. A search can take 1 to 2 minutes.</p>
        <div data-results></div>
      </section>
      <section class="panel"><div class="topline"><h3>Search History &amp; Summary</h3><button type="button" class="secondary" data-refresh-history>Refresh</button></div><div data-history>Loading history…</div></section>`;
    root.querySelector("[data-back]").addEventListener("click", () => window.MYDIGILeadGeneration.init(ctx));
    const $ = (s) => root.querySelector(s);

    // Shows the real server message instead of "Edge Function returned a non-2xx status code"
    const invoke = async (body) => {
      const { data, error } = await ctx.db.functions.invoke("lead-generation-agent", { body });
      if (error) {
        let msg = error.message || "Request failed";
        try {
          if (error.context && typeof error.context.json === "function") {
            const j = await error.context.json();
            if (j && j.error) msg = j.error;
          }
        } catch (_) { /* keep generic message */ }
        throw new Error(msg);
      }
      if (!data) throw new Error("The search service returned no response.");
      if (data.error) throw new Error(data.error);
      return data;
    };

    $("[data-mode]").addEventListener("change", () => {
      const prospect = $("[data-mode]").value === "prospect_search";
      $("[data-service-wrap]").hidden = prospect;
      $("[data-target-wrap]").hidden = !prospect;
    });
    ["[data-place]", "[data-district]", "[data-state]"].forEach((sel) =>
      $(sel).addEventListener("blur", () => { $(sel).value = cleanPlace($(sel).value); }));

    // PIN fills district and state (free India Post lookup). Place is filled only when empty, and stays editable.
    $("[data-pin]").addEventListener("input", async (e) => {
      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 6);
      const pin = e.target.value;
      if (pin.length !== 6) return;
      try {
        const r = await fetch("https://api.postalpincode.in/pincode/" + pin);
        const j = await r.json();
        const po = j && j[0] && j[0].PostOffice && j[0].PostOffice[0];
        if (po) {
          $("[data-district]").value = cleanPlace(po.District);
          $("[data-state]").value = cleanPlace(po.State);
          if (!$("[data-place]").value) $("[data-place]").value = cleanPlace(po.Block && po.Block !== "NA" ? po.Block : po.District);
        }
      } catch (_) { /* customer can type manually */ }
    });

    async function history() {
      const el = $("[data-history]");
      el.textContent = "Loading history…";
      try {
        const data = await invoke({action:"history",company_id:ctx.companyId});
        const rows = Array.isArray(data.history) ? data.history : [];
        if (!rows.length) { el.textContent = "No searches saved yet."; return; }
        const totalResults = rows.reduce((n, r) => n + (Number(r.result_count) || 0), 0);
        const withResults = rows.filter(r => Number(r.result_count) > 0).length;
        const when = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString() + " " + d.toLocaleTimeString([], {hour:"2-digit", minute:"2-digit"}); };
        el.innerHTML =
          `<p class="small"><strong>Summary:</strong> ${rows.length} search(es) · ${withResults} with results · ${totalResults} candidate(s) in total (latest 50 shown)</p>` +
          `<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:13px">` +
          `<thead><tr style="text-align:left;border-bottom:1px solid #e6eaf0"><th style="padding:6px">When</th><th style="padding:6px">Location</th><th style="padding:6px">Category</th><th style="padding:6px">Type</th><th style="padding:6px">Results</th><th style="padding:6px">Status</th></tr></thead><tbody>` +
          rows.map(r => `<tr style="border-bottom:1px solid #f0f2f6"><td style="padding:6px">${esc(when(r.created_at))}</td><td style="padding:6px">${esc(r.location || "—")}${r.pin_code ? " · " + esc(r.pin_code) : ""}</td><td style="padding:6px">${esc(labelFor(r.service_interest))}</td><td style="padding:6px">${esc(TYPES[r.discovery_type] || r.discovery_type || "—")}</td><td style="padding:6px"><strong>${Number(r.result_count) || 0}</strong></td><td style="padding:6px">${esc(r.status || "")}</td></tr>`).join("") +
          `</tbody></table></div>`;
      } catch(e) { el.textContent = "History unavailable: " + (e.message || e); }
    }

    $("[data-search]").addEventListener("click", async () => {
      const btn = $("[data-search]"), status = $("[data-status]"), results = $("[data-results]");
      const mode = $("[data-mode]").value;
      const place = cleanPlace($("[data-place]").value);
      $("[data-place]").value = place;
      const pin = $("[data-pin]").value.replace(/\D/g, "");
      const district = cleanPlace($("[data-district]").value), state = cleanPlace($("[data-state]").value);
      if (!place) { status.textContent = "Enter the town name only (letters, no PIN or numbers)."; return; }
      if (pin.length !== 6) { status.textContent = "PIN must be exactly 6 digits."; return; }
      if (!district || !state) { status.textContent = "District and State are required."; return; }
      const body = { action: mode, company_id: ctx.companyId, keywords: $("[data-keywords]").value.trim(), place, pin, district, state };
      if (mode === "prospect_search") {
        body.target = $("[data-target]").value;
        if (!body.target) { status.textContent = "Choose who you want to find."; return; }
      } else {
        body.service = $("[data-service]").value;
        if (!body.service) { status.textContent = "Choose a service."; return; }
        if (body.service === "others" && !body.keywords) { status.textContent = "Type the need in Keywords for Others."; return; }
      }
      btn.disabled = true; btn.textContent = "Searching… (1 to 2 minutes)"; results.innerHTML = "";
      try {
        const data = await invoke(body);
        status.textContent = (data.complete ? "All searches completed. " : "Some searches could not finish, so results may be partial. ") + (data.notice || "");
        const n = Number(data.count) || 0;
        results.innerHTML = `<p><strong>${n} public match${n === 1 ? "" : "es"} found.</strong></p>
          <p class="small">Search status: ${esc(data.status || "")} · ${esc(data.location || "")}</p>
          <p class="small" data-admin-note>${n > 0 ? "Sending the detailed report to MYDIGI Admin…" : "No matches found, so no report was sent to Admin."}</p>`;
        if (n > 0 && data.discovery_run_id) {
          const note = results.querySelector("[data-admin-note]");
          try {
            const r = await invoke({ action: "request_report", discovery_run_id: data.discovery_run_id });
            note.textContent = r.already_requested
              ? "A detailed report request already exists for this search (status: " + (r.status || "pending") + ")."
              : "Detailed report sent to MYDIGI Admin (status: " + (r.status || "pending") + ").";
          } catch (e2) {
            note.textContent = "Search saved, but the Admin report request failed: " + (e2.message || e2);
          }
        }
        await history();
      } catch(e) {
        status.textContent = "Search failed: " + (e.message || e);
      } finally { btn.disabled = false; btn.textContent = "Search public opportunities"; }
    });
    $("[data-refresh-history]").addEventListener("click", history);
    await history();
  }

  window.MYDIGIUniversalSearch = { init: openSearch };

  // Keeps the Discover button on the page even if the CRM redraws its content
  window.MYDIGILeadGeneration.init = function (ctx) {
    const result = original(ctx);
    addEntryButton(ctx);
    if (ctx.root && !ctx.root.dataset.mydigiWatch) {
      ctx.root.dataset.mydigiWatch = "1";
      new MutationObserver(function () {
        if (!ctx.root.querySelector("[data-mydigi-universal-search]") &&
            !ctx.root.querySelector("[data-search]")) addEntryButton(ctx);
      }).observe(ctx.root, { childList: true });
    }
    return result;
  };
})();
