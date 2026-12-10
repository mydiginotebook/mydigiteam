/* MYDIGI Lead Generation workspace
   Authenticated discovery via the lead-generation-agent Edge Function.
   Uses OpenStreetMap public business listings. No phone scraping or auto-messaging.
*/
(function () {
  "use strict";
  const SERVICE_LABELS = {
    payment_follow_up: "Payment Follow-up",
    angad_follow_up: "ANGAD Business Follow-up",
    mydigi_site: "MYDIGI SITE",
    home_maintenance: "Home Maintenance Management (3-week pilot)"
  };
  const STAGES = ["new", "contacted", "demo", "qualified", "won", "lost"];
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c =>
    ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const dateLabel = (v) => v ? new Date(v + (String(v).length === 10 ? "T00:00:00" : "")).toLocaleDateString() : "Not set";

  function init({ db, root, companyId, companyName, user, back }) {
    if (!db || !root || !companyId || !user) {
      if (root) root.innerHTML = '<div class="notice">Lead Generation could not start: required login or company details are missing.</div>';
      return;
    }
    let leads = [];
    let activeFilter = "all";
    let selectedId = null;
    let draftText = "";
    let busy = false;
    let discoveryResults = [];
    let discoveryBusy = false;

    const notice = (message) => {
      const el = root.querySelector("[data-notice]");
      if (el) el.textContent = message || "";
    };
    const eventLog = async (leadId, eventType, summary, payload = {}) => {
      const { error } = await db.from("lead_generation_events").insert({
        company_id: companyId, lead_id: leadId, created_by: user.id,
        event_type: eventType, summary, payload
      });
      if (error) console.warn("Lead event log:", error.message);
    };
    const load = async () => {
      notice("Loading leads…");
      const { data, error } = await db.from("lead_generation_leads")
        .select("*").eq("company_id", companyId).eq("created_by", user.id)
        .order("updated_at", { ascending: false });
      if (error) { notice("Could not load leads: " + error.message); return; }
      leads = data || [];
      render();
      notice("");
    };
    const filtered = () => {
      const today = new Date().toISOString().slice(0, 10);
      if (activeFilter === "today") return leads.filter(x => x.next_follow_up && x.next_follow_up <= today && !["won","lost"].includes(x.stage));
      if (activeFilter === "new") return leads.filter(x => x.stage === "new");
      if (activeFilter === "won") return leads.filter(x => x.stage === "won");
      return leads;
    };
    const render = () => {
      const due = leads.filter(x => x.next_follow_up && x.next_follow_up <= new Date().toISOString().slice(0,10) && !["won","lost"].includes(x.stage)).length;
      const won = leads.filter(x => x.stage === "won").length;
      const touches = leads.reduce((n,x) => n + (Number(x.message_touches)||0), 0);
      root.innerHTML = `
        <div class="topline"><div><div class="eyebrow">MYDIGI APP · SERVICE 7</div><h2>Lead Generation</h2><div class="small">${esc(companyName || "Your company")} · Find → Follow Up → Solve → Convert</div></div>
        <button type="button" data-back>Back</button></div>
        <div class="grid2">
          <div class="panel"><div class="small">Total leads</div><h2>${leads.length}</h2></div>
          <div class="panel"><div class="small">Follow-ups due</div><h2>${due}</h2></div>
          <div class="panel"><div class="small">Converted</div><h2>${won}</h2></div>
          <div class="panel"><div class="small">Confirmed message touches</div><h2>${touches}</h2></div>
        </div>
        <div class="panel">
          <h3>Discover prospects</h3>
          <p class="small">Search public OpenStreetMap business listings by service and city. These are potential prospects, not confirmed buyers.</p>
          <div class="grid2">
            <label>Service to find<select data-discover-service>${Object.entries(SERVICE_LABELS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select></label>
            <label>City / location<input data-discover-location maxlength="100" placeholder="e.g. Bhubaneswar" /></label>
          </div>
          <div class="actions"><button type="button" data-discover-run>Search public listings</button></div>
          <div data-discovery-results></div>
          <div class="small">Source: © OpenStreetMap contributors. No phone numbers are collected.</div>
        </div>
        <div class="panel">
          <h3>Add a new lead</h3>
          <form data-add>
            <div class="grid2">
              <label>Name *<input name="full_name" required maxlength="120"></label>
              <label>Business<input name="business_name" maxlength="160"></label>
              <label>City<input name="city" maxlength="100"></label>
              <label>Phone<input name="phone" inputmode="tel" maxlength="30"></label>
              <label>Service interest<select name="service_interest">${Object.entries(SERVICE_LABELS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select></label>
              <label>Lead temperature<select name="lead_temperature"><option value="warm">Warm</option><option value="hot">Hot</option><option value="cold">Cold</option></select></label>
              <label>Permission status<select name="permission_status"><option value="unknown">Not confirmed</option><option value="yes">Yes, permission given</option><option value="no">No permission</option></select></label>
              <label>Next follow-up<input name="next_follow_up" type="date"></label>
            </div>
            <label>What did they say / need?<textarea name="need_summary" rows="2" maxlength="1200"></textarea></label>
            <div class="actions"><button type="submit">Save lead</button></div>
          </form>
        </div>
        <div class="panel">
          <div class="topline"><h3>Lead pipeline</h3><div class="actions">
            <button data-filter="all">All</button><button data-filter="today">Aaj</button><button data-filter="new">New</button><button data-filter="won">Converted</button>
          </div></div>
          <div data-leads>${filtered().map(card).join("") || '<p class="small">No leads in this view yet.</p>'}</div>
        </div>
        <div class="panel" data-detail><p class="small">Select a lead to prepare a follow-up draft and view its history.</p></div>
        <div class="notice" data-notice role="status"></div>`;
      root.querySelector("[data-back]")?.addEventListener("click", () => back && back());
      root.querySelectorAll("[data-filter]").forEach(b => b.addEventListener("click", () => { activeFilter=b.dataset.filter; render(); }));
      root.querySelector("[data-add]")?.addEventListener("submit", addLead);
      root.querySelector("[data-discover-run]")?.addEventListener("click", runDiscovery);
      root.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => { selectedId=b.dataset.open; renderDetail(); }));
      renderDiscoveryResults();
      if (selectedId) renderDetail();
    };
    const card = (x) => `<div class="record">
      <div class="topline"><div><strong>${esc(x.full_name)}</strong><div class="small">${esc(x.business_name || "")} ${x.city ? "· "+esc(x.city) : ""}</div></div><span class="pill">${esc(x.stage)}</span></div>
      <div class="meta">${esc(SERVICE_LABELS[x.service_interest] || x.service_interest)} · ${esc(x.lead_temperature || "warm")} · Follow-up: ${dateLabel(x.next_follow_up)}</div>
      <div class="actions"><button type="button" data-open="${esc(x.id)}">Open lead</button></div>
    </div>`;
    async function runDiscovery() {
      const location = root.querySelector("[data-discover-location]")?.value.trim();
      const service = root.querySelector("[data-discover-service]")?.value;
      const button = root.querySelector("[data-discover-run]");
      if (!location) { notice("Enter a city or location first."); return; }
      if (discoveryBusy) return;
      discoveryBusy = true;
      if (button) { button.disabled = true; button.textContent = "Searching…"; }
      notice("Searching public business listings. This may take a few seconds…");
      try {
        const {data,error} = await db.functions.invoke("lead-generation-agent", {
          body:{action:"discover",company_id:companyId,service_interest:service,location}
        });
        if (error) throw error;
        if (!data?.success) throw new Error(data?.error || "Search could not be completed.");
        discoveryResults = (data.results || []).map(x=>({...x,saved:false}));
        renderDiscoveryResults(data);
        notice(data.note || (discoveryResults.length+" prospects found."));
      } catch (e) {
        notice("Search failed: "+(e.message || String(e)));
      } finally {
        discoveryBusy = false;
        const b = root.querySelector("[data-discover-run]");
        if (b) { b.disabled = false; b.textContent = "Search public listings"; }
      }
    }
    function renderDiscoveryResults(meta) {
      const box = root.querySelector("[data-discovery-results]");
      if (!box) return;
      if (!discoveryResults.length) {
        box.innerHTML = meta ? '<p class="small">No matching public listings found for this search. Try another nearby city or service.</p>' : "";
        return;
      }
      box.innerHTML = `<p class="small">${discoveryResults.length} public listings found in ${esc(meta?.location || "your selected area")}.</p>`+
        discoveryResults.map((x,i)=>`<div class="record">
          <strong>${esc(x.name)}</strong>
          <div class="meta">${esc(x.category)} · ${esc(x.city || "")}</div>
          ${x.address ? `<div class="meta">${esc(x.address)}</div>` : ""}
          ${x.website ? `<div><a href="${esc(x.website)}" target="_blank" rel="noopener noreferrer">Business website</a></div>` : ""}
          <div><a href="${esc(x.source_url)}" target="_blank" rel="noopener noreferrer">Open source listing</a></div>
          <div class="actions"><button type="button" data-save-prospect="${i}" ${x.saved?"disabled":""}>${x.saved?"Saved to CRM":"Save to CRM"}</button></div>
        </div>`).join("");
      box.querySelectorAll("[data-save-prospect]").forEach(b=>b.addEventListener("click",()=>saveDiscoveredLead(Number(b.dataset.saveProspect))));
    }
    async function saveDiscoveredLead(index) {
      const item = discoveryResults[index];
      if (!item || item.saved) return;
      const service = root.querySelector("[data-discover-service]")?.value || "payment_follow_up";
      const duplicate = leads.some(x=>x.extra_data?.osm_id === item.osm_id);
      if (duplicate) { item.saved=true; renderDiscoveryResults(); notice("This OpenStreetMap listing is already in your CRM."); return; }
      const row = {
        company_id:companyId, created_by:user.id, assigned_to:user.id,
        full_name:item.name, business_name:item.name, city:item.city || null,
        phone:null, need_summary:null, source:"openstreetmap",
        service_interest:service, lead_temperature:"cold", stage:"new",
        permission_status:"unknown", message_touches:0, next_follow_up:null,
        notes:"Discovered from a public business listing. Verify relevance and obtain permission before outreach.",
        extra_data:{source_provider:"OpenStreetMap",osm_id:item.osm_id,source_url:item.source_url,category:item.category,website:item.website || null,address:item.address || null}
      };
      const {data,error}=await db.from("lead_generation_leads").insert(row).select().single();
      if (error) { notice("Could not save prospect: "+error.message); return; }
      item.saved=true;
      await eventLog(data.id,"lead_created","Public prospect saved from OpenStreetMap",{source_url:item.source_url,osm_id:item.osm_id});
      selectedId=data.id;
      await load();
      renderDiscoveryResults();
      notice("Prospect saved to your MYDIGI CRM. Confirm relevance and permission before contacting.");
    }
    async function addLead(ev) {
      ev.preventDefault();
      const f = new FormData(ev.currentTarget);
      const row = Object.fromEntries(f.entries());
      if (!row.next_follow_up) row.next_follow_up = null;
      Object.assign(row, { company_id: companyId, created_by: user.id, assigned_to: user.id, source: "manual", stage: "new", message_touches: 0 });
      const { data, error } = await db.from("lead_generation_leads").insert(row).select().single();
      if (error) { notice("Lead not saved: " + error.message); return; }
      await eventLog(data.id, "lead_created", "New lead created");
      selectedId = data.id; await load();
    }
    async function updateLead(patch, eventType, summary) {
      const lead = leads.find(x => x.id === selectedId);
      if (!lead || busy) return;
      busy = true;
      const { error } = await db.from("lead_generation_leads").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", lead.id).eq("company_id", companyId).eq("created_by", user.id);
      busy = false;
      if (error) { notice("Update failed: " + error.message); return; }
      await eventLog(lead.id, eventType, summary, patch);
      await load();
    }
    function renderDetail() {
      const lead = leads.find(x => x.id === selectedId);
      const box = root.querySelector("[data-detail]");
      if (!box || !lead) return;
      box.innerHTML = `<h3>${esc(lead.full_name)}</h3>
        <div class="small">${esc(lead.phone || "No phone")} · ${esc(SERVICE_LABELS[lead.service_interest] || lead.service_interest)}</div>
        <label>Stage<select data-stage>${STAGES.map(s=>`<option value="${s}" ${lead.stage===s?"selected":""}>${s}</option>`).join("")}</select></label>
        <label>Next follow-up<input data-date type="date" value="${esc(lead.next_follow_up || "")}"></label>
        <label>Notes<textarea data-notes rows="2">${esc(lead.notes || "")}</textarea></label>
        <div class="actions"><button data-save>Save updates</button><button data-draft>Prepare follow-up draft</button></div>
        <div class="notice" data-draftbox></div>
        <div class="actions" data-draftactions hidden><button data-copy>Copy draft</button><button data-wa>Open WhatsApp</button><button data-sent>I have sent it</button></div>
        ${lead.stage === "demo" ? `<hr><h4>After-demo need discovery</h4>
          <p class="small">Ask these one at a time. A “Yes” prepares a draft for that service.</p>
          ${[["angad_follow_up","Staff ka kaam bhi pending rehta hai?"],["mydigi_site","Site ya project chal raha hai?"],["home_maintenance","Ghar ki koi repair atki hai?"]].map(([k,q])=>`<div class="actions"><span>${esc(q)}</span><button data-discover="${k}">Haan</button></div>`).join("")}` : ""}
        <div class="small">Permission: ${esc(lead.permission_status)} · Confirmed touches: ${Number(lead.message_touches)||0}</div>
        <div data-history class="small">Loading history…</div>`;
      box.querySelector("[data-stage]").addEventListener("change", e => updateLead({stage:e.target.value},"stage_changed","Stage changed to "+e.target.value));
      box.querySelector("[data-save]").addEventListener("click", () => updateLead({next_follow_up:box.querySelector("[data-date]").value || null,notes:box.querySelector("[data-notes]").value},"note_added","Lead details updated"));
      box.querySelector("[data-draft]").addEventListener("click", () => generateDraft());
      box.querySelectorAll("[data-discover]").forEach(b=>b.addEventListener("click",()=>generateDraft(b.dataset.discover)));
      loadHistory(lead.id);
    }
    async function generateDraft(serviceOverride) {
      const lead = leads.find(x=>x.id===selectedId);
      const out = root.querySelector("[data-draftbox]");
      if (!lead || !out) return;
      if (lead.permission_status === "no") { out.textContent = "Draft blocked: this contact has not given permission."; return; }
      if ((Number(lead.message_touches)||0) >= 3) { out.textContent = "Three confirmed message touches have been reached. No further draft is available."; return; }
      out.textContent = "Preparing draft…";
      const { data, error } = await db.functions.invoke("lead-generation-agent", { body: { lead_id: lead.id, tone:"warm", service_override:serviceOverride || null } });
      if (error) { out.textContent = "Could not prepare draft: " + error.message; return; }
      draftText = data?.draft || data?.message || "";
      out.textContent = draftText || "No draft returned.";
      const actions = root.querySelector("[data-draftactions]");
      if (actions) actions.hidden = !draftText;
      await eventLog(lead.id,"draft_generated","Follow-up draft prepared",{service_override:serviceOverride || null});
    }
    async function loadHistory(leadId) {
      const { data, error } = await db.from("lead_generation_events").select("event_type,summary,created_at")
        .eq("company_id",companyId).eq("lead_id",leadId).eq("created_by",user.id).order("created_at",{ascending:false}).limit(20);
      const el = root.querySelector("[data-history]");
      if (!el) return;
      el.innerHTML = error ? "History unavailable." : "<strong>History</strong><ul>" + (data||[]).map(e=>`<li>${esc(new Date(e.created_at).toLocaleString())}: ${esc(e.summary || e.event_type)}</li>`).join("") + "</ul>";
    }
    root.addEventListener("click", async function handler(ev) {
      const lead = leads.find(x=>x.id===selectedId);
      if (!lead) return;
      if (ev.target.closest("[data-copy]")) {
        try { await navigator.clipboard.writeText(draftText); notice("Draft copied. This does not mark it as sent."); }
        catch { notice("Copy unavailable. Select and copy the draft manually."); }
      }
      if (ev.target.closest("[data-wa]")) {
        const phone = String(lead.phone||"").replace(/\D/g,"");
        if (!phone) { notice("Add a phone number first."); return; }
        window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(draftText),"_blank","noopener");
        notice("WhatsApp opened. This does not mark the message as sent.");
      }
      if (ev.target.closest("[data-sent]")) {
        if (!window.confirm("Confirm only if you personally sent this message. Continue?")) return;
        const next = new Date(); next.setDate(next.getDate()+3);
        await updateLead({message_touches:(Number(lead.message_touches)||0)+1,stage:lead.stage==="new"?"contacted":lead.stage,last_contacted_at:new Date().toISOString(),next_follow_up:next.toISOString().slice(0,10)},"contact_confirmed","User confirmed message was sent");
      }
    });
    load();
  }
  window.MYDIGILeadGeneration = { init };
})();
