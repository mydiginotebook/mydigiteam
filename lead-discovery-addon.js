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
      <section class="panel"><h3>Search History</h3><div data-history>Loading history…</div></section>`;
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
      try {
        const data = await invoke({action:"history",company_id:ctx.companyId});
        const rows = Array.isArray(data.history) ? data.history : [];
        if (!rows.length) { el.textContent = "No completed searches yet."; return; }
        const groups = {};
        rows.forEach(r => {
          const d = new Date(r.created_at);
          const key = Number.isNaN(d.getTime()) ? "Date unavailable" : d.toLocaleDateString();
          (groups[key] ||= []).push(r);
        });
        el.innerHTML = Object.entries(groups).map(([day,items]) =>
          `<details><summary><strong>${esc(day)}</strong> · ${items.length} search(es)</summary><ul>` +
          items.map(r => `<li>${esc(r.location || "Location not supplied")} · ${esc(CATEGORIES[r.service_interest] || r.service_interest)} · ${esc(r.discovery_type || "both")} · ${esc(new Date(r.created_at).toLocaleTimeString())} · <strong>${Number(r.result_count)||0} results</strong> · ${esc(r.status || "")}</li>`).join("") +
          `</ul></details>`).join("");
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
        results.innerHTML = `<p><strong>${Number(data.count)||0} qualifying public candidates found.</strong></p>
          <p class="small">Demand: ${Number(data.stage_counts?.genuine_demand)||0} · Recent activity: ${Number(data.stage_counts?.recent_business_activity)||0}</p>
          <p class="small">Location status: ${esc(data.location_validation || "Unverified — search terms are not geographic proof.")}</p>`;
        await history();
      } catch(e) {
        status.textContent = "Search failed: " + (e.message || e);
      } finally { btn.disabled = false; btn.textContent = "Search public opportunities"; }
    });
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
