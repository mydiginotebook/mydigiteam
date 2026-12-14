(function () {
  "use strict";
  const original = window.MYDIGILeadGeneration && window.MYDIGILeadGeneration.init;
  if (typeof original !== "function") {
    console.error("MYDIGI: enquiry workspace must load before Universal Search.");
    return;
  }

  const CATEGORIES = {
    plywood_boards: "Plywood & Boards",
    doors: "Doors",
    hardware: "Furniture & Building Hardware",
    interior_design: "Interior Design & Renovation",
    modular_kitchen: "Modular Kitchen",
    construction: "Construction & Projects",
    carpentry: "Carpentry & Woodwork",
    electrical: "Electrical",
    plumbing: "Plumbing & Sanitary",
    tiles: "Tiles & Flooring",
    finance: "Finance Requirements",
    business_collaboration: "Business Collaboration / Partner Search",
    any_business: "Any Business Category",
    payment_follow_up: "Payment Follow-up",
    angad_follow_up: "ANGAD Business Follow-up",
    mydigi_site: "MYDIGI SITE",
    home_maintenance: "Home Maintenance Management"
  };

  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[c]));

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
      <h2>Universal Lead Generation</h2><div class="small">Find public demand, project activity and connected business opportunities.</div></div>
      <button type="button" data-back>Back to Enquiry CRM</button></div>
      <section class="panel">
        <h3>Search opportunities</h3>
        <div class="grid2">
          <label>City / Town / Locality / PIN<input data-location maxlength="120" placeholder="e.g. Cuttack 753001" required></label>
          <label>Category<select data-category>${Object.entries(CATEGORIES).map(([k,v])=>`<option value="${esc(k)}">${esc(v)}</option>`).join("")}</select></label>
          <label>Search type<select data-type><option value="both">Customer demand + recent project activity</option><option value="genuine">Customer demand</option><option value="project">Recent project / business activity</option></select></label>
          <label>Specific requirement (optional)<input data-focus maxlength="180" placeholder="e.g. modular kitchen required"></label>
        </div>
        <div class="actions"><button type="button" data-search>Search public opportunities</button></div>
        <p class="small" data-status role="status">Results are public, unverified signals. Location must be independently checked.</p>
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
          rows.map(r => `<tr style="border-bottom:1px solid #f0f2f6"><td style="padding:6px">${esc(when(r.created_at))}</td><td style="padding:6px">${esc(r.location || "—")}${r.pin_code ? " · " + esc(r.pin_code) : ""}</td><td style="padding:6px">${esc(CATEGORIES[r.service_interest] || r.service_interest || "—")}</td><td style="padding:6px">${esc(r.discovery_type || "both")}</td><td style="padding:6px"><strong>${Number(r.result_count) || 0}</strong></td><td style="padding:6px">${esc(r.status || "")}</td></tr>`).join("") +
          `</tbody></table></div>`;
      } catch(e) { el.textContent = "History unavailable: " + (e.message || e); }
    }

    $("[data-search]").addEventListener("click", async () => {
      const btn = $("[data-search]"), status = $("[data-status]"), results = $("[data-results]");
      const location = $("[data-location]").value.trim();
      if (!location) { status.textContent = "Enter a city, town, locality or PIN code."; return; }
      btn.disabled = true; btn.textContent = "Searching…"; results.innerHTML = "";
      try {
        const data = await invoke({
          action:"discover", company_id:ctx.companyId,
          service_interest:$("[data-category]").value, location,
          focus:$("[data-focus]").value.trim(), discovery_type:$("[data-type]").value, limit:15
        });
        const q = String(data.search_quality || "");
        const quality = q === "complete" ? "All requested provider searches completed." :
          q.indexOf("partial") === 0 ? "Some provider searches failed; these are partial results." :
          "Provider status not supplied.";
        status.textContent = `${quality} ${data.notice || ""}`;
        const n = Number(data.count) || 0;
        results.innerHTML = `<p><strong>${n} qualifying public candidates found.</strong></p>
          <p class="small">Demand: ${Number(data.stage_counts?.genuine_demand)||0} · Recent activity: ${Number(data.stage_counts?.recent_business_activity)||0}</p>
          <p class="small">Search status: ${esc(data.status || "")} · Provider searches: ${Number(data.provider_queries_succeeded)||0} of ${Number(data.provider_queries_planned)||0} succeeded${data.pin_code ? " · PIN " + esc(data.pin_code) : ""}</p>
          <p class="small">Location status: ${esc(data.location_validation || "Unverified — search terms are not geographic proof.")}</p>
          <p class="small" data-admin-note>${n > 0 ? "Sending the detailed report to MYDIGI Admin…" : "No candidates found, so no report was sent to Admin."}</p>`;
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
