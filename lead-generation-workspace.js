/* MYDIGI Lead Generation workspace
   Genuine end-customer enquiry capture and CRM.
   No public business-directory search, scraping, or automatic outreach.
   Existing lead_generation_leads / lead_generation_events schema is preserved.
*/
(function () {
  "use strict";
  const SERVICE_LABELS = {
    payment_follow_up: "Payment Follow-up",
    angad_follow_up: "ANGAD Business Follow-up",
    mydigi_site: "MYDIGI SITE",
    home_maintenance: "Home Maintenance Management (3-week pilot)"
  };
  const SOURCES = [
    ["website", "MYDIGI website enquiry"],
    ["whatsapp", "Incoming WhatsApp enquiry"],
    ["phone_call", "Incoming phone call"],
    ["referral", "Customer referral"],
    ["partner", "Carpenter / contractor / partner referral"],
    ["walk_in", "Walk-in enquiry"],
    ["seo_aeo_content", "SEO/AEO content enquiry (customer submitted form)"],
    ["manual", "Manually entered genuine enquiry"]
  ];
  const STAGES = ["new", "contacted", "demo", "qualified", "won", "lost"];
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, c =>
    ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  const dateLabel = (v) => v ? new Date(v + (String(v).length === 10 ? "T00:00:00" : "")).toLocaleDateString() : "Not set";
  const sourceLabel = (v) => (SOURCES.find(x => x[0] === v)?.[1]) || v || "Not recorded";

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
      notice("Loading enquiries…");
      const { data, error } = await db.from("lead_generation_leads")
        .select("*").eq("company_id", companyId).eq("created_by", user.id)
        .order("updated_at", { ascending: false });
      if (error) { notice("Could not load enquiries: " + error.message); return; }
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
    const generatorName = (x) => x.extra_data?.lead_generator_name || "";
    const render = () => {
      const due = leads.filter(x => x.next_follow_up && x.next_follow_up <= new Date().toISOString().slice(0,10) && !["won","lost"].includes(x.stage)).length;
      const won = leads.filter(x => x.stage === "won").length;
      const touches = leads.reduce((n,x) => n + (Number(x.message_touches)||0), 0);
      root.innerHTML = `
        <div class="topline"><div><div class="eyebrow">MYDIGI APP · SERVICE 7</div><h2>Lead Generation</h2><div class="small">${esc(companyName || "Your company")} · Genuine customer enquiries</div></div>
        <button type="button" data-back>Back</button></div>
        <div class="grid2">
          <div class="panel"><div class="small">Total enquiries</div><h2>${leads.length}</h2></div>
          <div class="panel"><div class="small">Follow-ups due</div><h2>${due}</h2></div>
          <div class="panel"><div class="small">Converted</div><h2>${won}</h2></div>
          <div class="panel"><div class="small">Confirmed message touches</div><h2>${touches}</h2></div>
        </div>
        <div class="panel">
          <h3>Capture a customer enquiry</h3>
          <p class="small">Enter a real person who has enquired or whose details were voluntarily shared with permission. Do not enter anonymous searchers or directory listings.</p>
          <form data-add>
            <h4>End customer</h4>
            <div class="grid2">
              <label>Customer name *<input name="full_name" required maxlength="120" autocomplete="name"></label>
              <label>Customer phone<input name="phone" inputmode="tel" maxlength="30" autocomplete="tel"></label>
              <label>Customer business (if applicable)<input name="business_name" maxlength="160"></label>
              <label>City / project location<input name="city" maxlength="100"></label>
              <label>Service / product required<select name="service_interest">${Object.entries(SERVICE_LABELS).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select></label>
              <label>Enquiry source<select name="source">${SOURCES.map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join("")}</select></label>
            </div>
            <label>Customer's actual requirement *<textarea name="need_summary" rows="3" required maxlength="1200" placeholder="What product or service does the customer need?"></textarea></label>
            <h4>Who generated this enquiry? (if applicable)</h4>
            <div class="grid2">
              <label>Lead generator name<input name="lead_generator_name" maxlength="120"></label>
              <label>Role<select name="lead_generator_role"><option value="">Not applicable / direct enquiry</option><option>Carpenter</option><option>Contractor</option><option>Architect</option><option>Electrician</option><option>Plumber</option><option>Painter</option><option>Referral partner</option><option>Other</option></select></label>
              <label>Lead generator phone<input name="lead_generator_phone" inputmode="tel" maxlength="30"></label>
              <label>Search phrase (if customer shared it)<input name="search_phrase" maxlength="240" placeholder="Optional; customer-provided only"></label>
            </div>
            <div class="grid2">
              <label>Customer contact permission<select name="permission_status" required><option value="unknown">Not confirmed</option><option value="yes">Yes, customer agreed to contact</option><option value="no">No permission</option></select></label>
              <label>Next follow-up<input name="next_follow_up" type="date"></label>
              <label>Lead temperature<select name="lead_temperature"><option value="warm">Warm</option><option value="hot">Hot</option><option value="cold">Cold</option></select></label>
            </div>
            <label>Additional notes<textarea name="notes" rows="2" maxlength="1200"></textarea></label>
            <div class="actions"><button type="submit">Save customer enquiry</button></div>
          </form>
        </div>
        <div class="panel">
          <div class="topline"><h3>Customer enquiry pipeline</h3><div class="actions">
            <button type="button" data-filter="all">All</button><button type="button" data-filter="today">Due today</button><button type="button" data-filter="new">New</button><button type="button" data-filter="won">Converted</button>
          </div></div>
          <div data-leads>${filtered().map(card).join("") || '<p class="small">No enquiries in this view yet.</p>'}</div>
        </div>
        <div class="panel" data-detail><p class="small">Select an enquiry to view customer details, update status and prepare a follow-up draft.</p></div>
        <div class="notice" data-notice role="status"></div>`;
      root.querySelector("[data-back]")?.addEventListener("click", () => back && back());
      root.querySelectorAll("[data-filter]").forEach(b => b.addEventListener("click", () => { activeFilter=b.dataset.filter; render(); }));
      root.querySelector("[data-add]")?.addEventListener("submit", addLead);
      root.querySelectorAll("[data-open]").forEach(b => b.addEventListener("click", () => { selectedId=b.dataset.open; renderDetail(); }));
      if (selectedId) renderDetail();
    };
    const card = (x) => `<div class="record">
      <div class="topline"><div><strong>${esc(x.full_name)}</strong><div class="small">${esc(x.business_name || "End customer")} ${x.city ? "· "+esc(x.city) : ""}</div></div><span class="pill">${esc(x.stage)}</span></div>
      <div class="meta">${esc(SERVICE_LABELS[x.service_interest] || x.service_interest)} · ${esc(x.lead_temperature || "warm")} · ${esc(sourceLabel(x.source))}</div>
      ${generatorName(x) ? `<div class="meta">Referred by: ${esc(generatorName(x))}</div>` : ""}
      <div class="actions"><button type="button" data-open="${esc(x.id)}">Open enquiry</button></div>
    </div>`;
    async function addLead(ev) {
      ev.preventDefault();
      const form = ev.currentTarget;
      if (busy) return;
      const f = new FormData(form);
      const raw = Object.fromEntries(f.entries());
      const customerName = String(raw.full_name || "").trim();
      const need = String(raw.need_summary || "").trim();
      if (!customerName || !need) { notice("Customer name and actual requirement are required."); return; }
      const extraData = {
        record_type: "genuine_customer_enquiry",
        end_customer_name: customerName,
        end_customer_phone: String(raw.phone || "").trim() || null,
        lead_generator_name: String(raw.lead_generator_name || "").trim() || null,
        lead_generator_role: String(raw.lead_generator_role || "").trim() || null,
        lead_generator_phone: String(raw.lead_generator_phone || "").trim() || null,
        enquiry_channel: raw.source,
        customer_shared_search_phrase: String(raw.search_phrase || "").trim() || null,
        customer_permission_recorded: raw.permission_status === "yes",
        customer_permission_status: raw.permission_status,
        captured_by_user_id: user.id
      };
      const row = {
        company_id: companyId, created_by: user.id, assigned_to: user.id,
        full_name: customerName,
        business_name: String(raw.business_name || "").trim() || null,
        city: String(raw.city || "").trim() || null,
        phone: String(raw.phone || "").trim() || null,
        need_summary: need,
        source: raw.source,
        service_interest: raw.service_interest,
        lead_temperature: raw.lead_temperature || "warm",
        stage: "new",
        permission_status: raw.permission_status,
        message_touches: 0,
        next_follow_up: raw.next_follow_up || null,
        notes: String(raw.notes || "").trim() || null,
        extra_data: extraData
      };
      busy = true;
      const button = form.querySelector('[type="submit"]');
      if (button) { button.disabled = true; button.textContent = "Saving…"; }
      const { data, error } = await db.from("lead_generation_leads").insert(row).select().single();
      busy = false;
      if (button) { button.disabled = false; button.textContent = "Save customer enquiry"; }
      if (error) { notice("Enquiry not saved: " + error.message); return; }
      await eventLog(data.id, "lead_created", "Genuine customer enquiry recorded", {
        source: raw.source, service_interest: raw.service_interest,
        lead_generator_name: extraData.lead_generator_name,
        permission_status: raw.permission_status
      });
      selectedId = data.id;
      form.reset();
      await load();
      notice("Customer enquiry saved. The end customer and referral source are recorded separately.");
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
      const meta = lead.extra_data || {};
      box.innerHTML = `<h3>End customer: ${esc(lead.full_name)}</h3>
        <div class="small">Phone: ${esc(lead.phone || "Not provided")} · Business: ${esc(lead.business_name || "Not provided")} · Location: ${esc(lead.city || "Not provided")}</div>
        <p><strong>Requirement:</strong> ${esc(lead.need_summary || "Not recorded")}</p>
        <p><strong>Service:</strong> ${esc(SERVICE_LABELS[lead.service_interest] || lead.service_interest)}</p>
        <p><strong>Enquiry source:</strong> ${esc(sourceLabel(lead.source))}</p>
        <p><strong>Lead generated by:</strong> ${esc(meta.lead_generator_name || "Direct / not recorded")} ${meta.lead_generator_role ? "· " + esc(meta.lead_generator_role) : ""} ${meta.lead_generator_phone ? "· " + esc(meta.lead_generator_phone) : ""}</p>
        ${meta.customer_shared_search_phrase ? `<p><strong>Customer-shared search phrase:</strong> ${esc(meta.customer_shared_search_phrase)}</p>` : ""}
        <p><strong>Contact permission:</strong> ${esc(lead.permission_status)} · <strong>Confirmed touches:</strong> ${Number(lead.message_touches)||0}</p>
        <label>Stage<select data-stage>${STAGES.map(s=>`<option value="${s}" ${lead.stage===s?"selected":""}>${s}</option>`).join("")}</select></label>
        <label>Next follow-up<input data-date type="date" value="${esc(lead.next_follow_up || "")}"></label>
        <label>Notes<textarea data-notes rows="2">${esc(lead.notes || "")}</textarea></label>
        <div class="actions"><button type="button" data-save>Save updates</button><button type="button" data-draft>Prepare follow-up draft</button></div>
        <div class="notice" data-draftbox></div>
        <div class="actions" data-draftactions hidden><button type="button" data-copy>Copy draft</button><button type="button" data-wa>Open WhatsApp</button><button type="button" data-sent>I have sent it</button></div>
        <div data-history class="small">Loading history…</div>`;
      box.querySelector("[data-stage]").addEventListener("change", e => updateLead({stage:e.target.value},"stage_changed","Stage changed to "+e.target.value));
      box.querySelector("[data-save]").addEventListener("click", () => updateLead({next_follow_up:box.querySelector("[data-date]").value || null,notes:box.querySelector("[data-notes]").value},"note_added","Lead details updated"));
      box.querySelector("[data-draft]").addEventListener("click", () => generateDraft());
      loadHistory(lead.id);
    }
    async function generateDraft() {
      const lead = leads.find(x=>x.id===selectedId);
      const out = root.querySelector("[data-draftbox]");
      if (!lead || !out) return;
      if (lead.permission_status === "no") { out.textContent = "Draft blocked: this contact has not given permission."; return; }
      if ((Number(lead.message_touches)||0) >= 3) { out.textContent = "Three confirmed message touches have been reached. No further draft is available."; return; }
      out.textContent = "Preparing draft…";
      const { data, error } = await db.functions.invoke("lead-generation-agent", { body: { lead_id: lead.id, tone:"warm" } });
      if (error) { out.textContent = "Could not prepare draft: " + error.message; return; }
      draftText = data?.draft || data?.message || "";
      out.textContent = draftText || "No draft returned.";
      const actions = root.querySelector("[data-draftactions]");
      if (actions) actions.hidden = !draftText;
      await eventLog(lead.id,"draft_generated","Follow-up draft prepared",{});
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
