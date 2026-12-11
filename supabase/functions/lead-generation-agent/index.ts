import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const rank: Record<string, number> = { view: 1, use: 2, manage: 3, admin: 4 };
type Row = { url?: string; title?: string; description?: string; snippet?: string; metadata?: Record<string, any>; [key: string]: any };

type Category = { label: string; demand: string; business: string; intent: RegExp };
const C: Record<string, Category> = {
  plywood_boards: { label: "Plywood & Boards", demand: '("need plywood" OR "looking for plywood supplier" OR "plywood required" OR "need MDF board" OR "need laminates")', business: "plywood dealer supplier board manufacturer timber shop", intent: /(plywood|mdf|particle board|blockboard|laminate|veneer|timber)/i },
  doors: { label: "Doors", demand: '("need a door" OR "looking for door supplier" OR "door required" OR "flush door" OR "main door")', business: "door manufacturer dealer supplier carpenter", intent: /(door|door frame|flush door|main door|wooden door)/i },
  hardware: { label: "Furniture & Building Hardware", demand: '("need furniture hardware" OR "looking for hinges" OR "drawer channel required" OR "cabinet fittings" OR "hardware supplier needed")', business: "furniture hardware dealer fittings supplier", intent: /(hardware|hinge|drawer channel|cabinet fitting|handle|screw|furniture fitting)/i },
  interior_design: { label: "Interior Design & Renovation", demand: '("need interior designer" OR "looking for interior design" OR "home renovation required" OR "office interior work")', business: "interior designer renovation contractor turnkey interior", intent: /(interior|renovation|false ceiling|modular|decor|fit.?out)/i },
  modular_kitchen: { label: "Modular Kitchen", demand: '("need modular kitchen" OR "looking for modular kitchen" OR "modular kitchen required" OR "kitchen renovation")', business: "modular kitchen designer manufacturer installer", intent: /(modular kitchen|kitchen cabinet|kitchen renovation|kitchen design)/i },
  construction: { label: "Construction & Projects", demand: '("looking for civil contractor" OR "construction work required" OR "need building contractor" OR "new house construction")', business: "builder civil contractor construction company project developer", intent: /(construction|building|civil contractor|builder|site work|project)/i },
  carpentry: { label: "Carpentry & Woodwork", demand: '("need carpenter" OR "looking for carpenter" OR "carpentry work required" OR "furniture work")', business: "carpenter woodwork furniture maker workshop", intent: /(carpent|woodwork|furniture making|wardrobe|wooden)/i },
  electrical: { label: "Electrical", demand: '("need electrician" OR "electrical work required" OR "looking for electrical contractor" OR "wiring work")', business: "electrician electrical contractor electrical supplier", intent: /(electric|wiring|electrical|lighting|switchgear)/i },
  plumbing: { label: "Plumbing & Sanitary", demand: '("need plumber" OR "plumbing work required" OR "sanitary fittings" OR "bathroom renovation")', business: "plumber plumbing contractor sanitaryware dealer", intent: /(plumb|sanitary|bathroom fitting|pipe|water tank|bathroom renovation)/i },
  tiles: { label: "Tiles & Flooring", demand: '("need tiles" OR "looking for tile supplier" OR "flooring required" OR "tile work")', business: "tiles dealer flooring contractor stone supplier", intent: /(tiles?|flooring|marble|granite|vitrified|ceramic)/i },
  finance: { label: "Finance Requirements", demand: '("need business loan" OR "looking for home loan" OR "construction finance required" OR "working capital required" OR "MSME loan")', business: "public MSME finance business loan housing finance project finance", intent: /(loan|finance|working capital|home loan|business loan|msme|construction finance)/i },
  business_collaboration: { label: "Business Collaboration / Partner Search", demand: '("looking for business partner" OR "seeking channel partner" OR "distributor required" OR "looking for vendor" OR "business collaboration")', business: "channel partner distributor dealer vendor collaboration business partnership", intent: /(partner|collaboration|distributor|dealer|vendor|channel partner|franchise)/i },
  any_business: { label: "Any Business Category", demand: '("looking for supplier" OR "need a service provider" OR "require contractor" OR "looking for business partner" OR "customer enquiry")', business: "business supplier retailer contractor service provider project", intent: /(need|looking for|required|supplier|contractor|project|business)/i },
  payment_follow_up: { label: "Payment Follow-up", demand: '("need payment follow up software" OR "overdue invoice reminder" OR "payment reminder system")', business: "local business supplier contractor service company", intent: /(payment follow.?up|overdue payment|unpaid invoice|payment reminder)/i },
  angad_follow_up: { label: "ANGAD Business Follow-up", demand: '("need staff task management" OR "employee task tracking" OR "team follow up system")', business: "local contractor retail shop service business", intent: /(staff task|employee task|team follow.?up|task management)/i },
  mydigi_site: { label: "MYDIGI SITE", demand: '("need a website for my business" OR "looking for website developer" OR "business website required")', business: "local business website agency digital service", intent: /(business website|website developer|website designer|website development)/i },
  home_maintenance: { label: "Home Maintenance Management", demand: '("need plumber" OR "need electrician" OR "need carpenter" OR "home repair required" OR "need a contractor")', business: "plumber electrician carpenter home maintenance renovation contractor", intent: /(plumb|electric|carpent|home repair|renovation|painter|civil contractor)/i },
};

const intentText = /(need|looking for|anyone (know|recommend)|please recommend|please suggest|required|seeking|in search of|urgent)/i;
const activityText = /(new project|project started|project update|site work|work order|contract awarded|renovation (started|underway)|installation|material (supplied|delivered)|opened (a|new)|grand opening|inaugurat|project progress)/i;
const excludedText = /(customer care|customer support|service centre|repair status|contact us|official website|directory|business listing|job vacancy|hiring now|recruitment|training session|workshop|course|tutorial|how to become|we provide|our services)/i;
const blockedDomain = /(justdial|sulekha|indiamart|tradeindia|yellowpages|facebook\.com\/(pages|groups)\/)/i;
const serviceCopy: Record<string, string> = {
  payment_follow_up: "MYDIGI Payment Follow-up App pending payments aur reminder drafts organise karne mein madad karta hai.",
  angad_follow_up: "ANGAD Business Follow-up team tasks aur responsibilities organise karne mein madad karta hai.",
  mydigi_site: "MYDIGI SITE project activity aur team coordination organise karne mein madad karta hai.",
  home_maintenance: "MYDIGI Home Maintenance pilot ghar ki repair requirements coordinate karne mein madad karta hai.",
};

function rawRows(p: any): Row[] {
  if (Array.isArray(p?.data?.web)) return p.data.web;
  if (Array.isArray(p?.data)) return p.data;
  if (Array.isArray(p?.web)) return p.web;
  return [];
}
function txt(x: Row): string { return `${x.title || ""} ${x.description || x.metadata?.description || x.snippet || ""}`; }
function dateOf(x: Row): Date | null {
  const m = x.metadata || {};
  for (const v of [m.publishedTime, m.published_time, m.date, m.publishedDate, m.createdAt, m.created_at, x.publishedDate, x.published_at, x.date]) {
    if (typeof v !== "string" && typeof v !== "number") continue;
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return null;
}
function canon(s: string): string {
  try { const u = new URL(s); u.hash = ""; u.search = ""; return u.toString().replace(/\/$/, "").toLowerCase(); }
  catch { return s.toLowerCase(); }
}
function queries(stage: "demand" | "business", service: string, loc: string, pin: string, focus: string): string[] {
  const c = C[service];
  const area = [loc, pin].filter(Boolean).map(v => `"${v}"`).join(" ");
  if (stage === "demand") return [
    `${c.demand} ${focus} ${area} India -jobs -course -directory -listing`,
    `${area} ${c.demand} India recent public request -support -directory`,
    `${c.demand} ${c.label} ${area} India (required OR recommend OR enquiry) -jobs -directory`,
  ];
  return [
    `${c.business} ${c.label} ${area} India ("new project" OR "project started" OR "site work" OR "work order") after:7d -jobs -directory`,
    `${c.business} ${area} India ("recent project" OR renovation OR installation OR supply) after:7d -course -directory`,
  ];
}

// Provider responses are checked explicitly: HTTP 200 with an error or an unknown payload is not a valid empty search.
async function search(q: string, limit: number, freshness: "qdr:y" | "qdr:w") {
  const started = Date.now();
  const res = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: q, limit, tbs: freshness }),
  });
  const payload = await res.json().catch(() => null);
  const rows = rawRows(payload);
  const shapeOK = Array.isArray(payload?.data?.web) || Array.isArray(payload?.data) || Array.isArray(payload?.web);
  const providerError = payload?.success === false || payload?.status === "error" || Boolean(payload?.error);
  const diag = { query: q, http_status: res.status, provider_success: res.ok && shapeOK && !providerError, raw_result_count: rows.length, elapsed_ms: Date.now() - started, error: !res.ok || providerError || !shapeOK ? String(payload?.error || payload?.message || `HTTP ${res.status} or invalid provider payload`).slice(0, 240) : null };
  if (!res.ok || providerError || !shapeOK) {
    const e = new Error(`Search provider failed: ${diag.error}`);
    (e as any).status = res.status;
    (e as any).diag = diag;
    throw e;
  }
  return { rows, diag };
}
function candidate(x: Row, stage: "demand" | "business", loc: string, pin: string, category: string) {
  const d = dateOf(x), u = String(x.url || ""), host = new URL(u).hostname;
  return {
    title: String(x.title || "Public opportunity").slice(0, 240), source_url: u, source_domain: host,
    description: String(x.description || x.metadata?.description || x.snippet || "").slice(0, 1200),
    published_date: d?.toISOString() || null, activity_date: d?.toISOString() || null,
    location_search: loc, pin_code_search: pin || null, location_validation: "unverified_search_term_match",
    discovery_stage: stage === "demand" ? "stage_1_genuine_demand" : "stage_2_recent_business_activity",
    candidate_type: stage === "demand" ? "public_demand_signal" : "recent_business_or_project_activity",
    category, confidence: "potential_unverified", status: "unverified_public_candidate", verification_required: true, contact_details: null,
  };
}
async function permitted(supabase: any, userId: string, companyId: string, minimum: "view" | "use") {
  const { data: m, error: me } = await supabase.from("company_memberships").select("id").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
  if (me || !m) return false;
  const { data: p, error: pe } = await supabase.from("service_permissions").select("permission_level").eq("company_id", companyId).eq("user_id", userId).eq("service_key", "lead_generation").maybeSingle();
  return !pe && (rank[p?.permission_level || ""] || 0) >= rank[minimum];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "POST method required" }, 405);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "Server configuration incomplete" }, 500);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return reply({ error: "Please sign in" }, 401);
    const supabase = createClient(url, key);
    const { data: ad, error: ae } = await supabase.auth.getUser(auth.slice(7));
    if (ae || !ad.user) return reply({ error: "Invalid or expired login" }, 401);
    const userId = ad.user.id, b = await req.json();

    if (b.action === "history") {
      const companyId = String(b.company_id || "");
      if (!companyId) return reply({ error: "company_id required" }, 400);
      if (!await permitted(supabase, userId, companyId, "view")) return reply({ error: "Company access or Lead Generation view permission denied" }, 403);
      const { data: rows, error } = await supabase.from("lead_discovery_runs").select("id,created_at,service_interest,location,search_query,result_count,status").eq("created_by", userId).eq("company_id", companyId).order("created_at", { ascending: false }).limit(50);
      if (error) return reply({ error: "Could not load search history" }, 500);
      const history = (rows || []).map((r: any) => {
        let m: any = {};
        try { m = typeof r.search_query === "string" ? JSON.parse(r.search_query) : (r.search_query || {}); } catch { /* legacy metadata */ }
        return { id: r.id, created_at: r.created_at, service_interest: r.service_interest, location: r.location, pin_code: m.pin_code || null, discovery_type: m.discovery_type || "both", stage_counts: m.stage_counts || {}, result_count: r.result_count, status: r.status };
      });
      return reply({ success: true, history });
    }

    if (b.action === "discover") {
      const companyId = String(b.company_id || ""), service = String(b.service_interest || ""), location = String(b.location || "").trim().slice(0, 120), pin = String(b.pin_code || "").trim(), focus = String(b.focus || "").trim().slice(0, 180);
      const type = ["genuine", "project", "both"].includes(b.discovery_type) ? b.discovery_type : "both";
      const limit = Math.min(20, Math.max(8, Number(b.limit) || 15));
      const pinFromLocation = location.match(/\b\d{6}\b/)?.[0] || "", effectivePin = pin || pinFromLocation;
      if (!companyId || !C[service] || !location) return reply({ error: "Select a valid category and enter a city, locality or PIN" }, 400);
      if (pin && !/^\d{6}$/.test(pin)) return reply({ error: "PIN code must contain exactly 6 digits" }, 400);
      if (!await permitted(supabase, userId, companyId, "use")) return reply({ error: "Company access or Lead Generation use permission denied" }, 403);
      const demandQ = type === "project" ? [] : queries("demand", service, location, effectivePin, focus);
      const projectQ = type === "genuine" ? [] : queries("business", service, location, effectivePin, focus);
      const tasks = [...demandQ.map(query => ({ stage: "demand" as const, query, fresh: "qdr:y" as const })), ...projectQ.map(query => ({ stage: "business" as const, query, fresh: "qdr:w" as const }))];
      const demand: Row[] = [], business: Row[] = [], details: any[] = [], errors: any[] = [];
      for (let i = 0; i < tasks.length; i += 2) {
        const batch = tasks.slice(i, i + 2), settled = await Promise.allSettled(batch.map(t => search(t.query, limit, t.fresh)));
        settled.forEach((o, j) => {
          const t = batch[j];
          if (o.status === "fulfilled") { (t.stage === "demand" ? demand : business).push(...o.value.rows); details.push({ stage: t.stage, ...o.value.diag }); }
          else { const e: any = o.reason; errors.push({ stage: t.stage, query: t.query, http_status: e?.status || null, error: String(e?.message || "Provider failure").slice(0, 240) }); if (e?.diag) details.push({ stage: t.stage, ...e.diag }); }
        });
      }
      const succeeded = details.filter(x => x.provider_success === true).length;
      if (!succeeded) return reply({ error: "All search-provider requests failed. This is not a zero-result search.", search_quality: "failed", provider_errors: errors }, 502);
      const now = Date.now(), seen = new Set<string>(), demandCandidates: any[] = [], projectCandidates: any[] = [];
      let invalid = 0, blocked = 0, intentRejected = 0, activityRejected = 0, dateRejected = 0;
      for (const x of demand) {
        if (typeof x?.url !== "string" || !/^https?:\/\//i.test(x.url)) { invalid++; continue; }
        let host = ""; try { host = new URL(x.url).hostname; } catch { invalid++; continue; }
        const t = txt(x); if (blockedDomain.test(host) || excludedText.test(t)) { blocked++; continue; }
        if (!intentText.test(t) || !C[service].intent.test(t)) { intentRejected++; continue; }
        const k = canon(x.url); if (seen.has(k)) continue; seen.add(k);
        demandCandidates.push(candidate(x, "demand", location, effectivePin, service));
      }
      for (const x of business) {
        if (typeof x?.url !== "string" || !/^https?:\/\//i.test(x.url)) { invalid++; continue; }
        let host = ""; try { host = new URL(x.url).hostname; } catch { invalid++; continue; }
        const t = txt(x); if (blockedDomain.test(host) || excludedText.test(t)) { blocked++; continue; }
        if (!activityText.test(t) || !C[service].intent.test(t)) { activityRejected++; continue; }
        const d = dateOf(x); if (!d || now - d.getTime() > 7 * 86400000 || d.getTime() > now + 86400000) { dateRejected++; continue; }
        const k = canon(x.url); if (seen.has(k)) continue; seen.add(k);
        projectCandidates.push(candidate(x, "business", location, effectivePin, service));
      }
      demandCandidates.sort((a, z) => a.source_url.localeCompare(z.source_url));
      projectCandidates.sort((a, z) => a.source_url.localeCompare(z.source_url));
      const results = [...(type === "project" ? [] : demandCandidates.slice(0, 10)), ...(type === "genuine" ? [] : projectCandidates.slice(0, 10))];
      const stages = { genuine_demand: type === "project" ? 0 : Math.min(10, demandCandidates.length), recent_business_activity: type === "genuine" ? 0 : Math.min(10, projectCandidates.length) };
      const quality = errors.length ? "partial" : "complete";
      const diagnostics = { search_quality: quality, provider_queries_planned: tasks.length, provider_queries_succeeded: succeeded, provider_queries_failed: errors.length, raw_demand_results: demand.length, raw_business_results: business.length, invalid_url: invalid, blocked_or_excluded: blocked, demand_intent_rejected: intentRejected, business_activity_rejected: activityRejected, business_date_rejected: dateRejected, final_unique_demand: demandCandidates.length, final_unique_business: projectCandidates.length, query_details: details, errors };
      const searchLog = JSON.stringify({ city: location, pin_code: effectivePin || null, discovery_type: type, stage_counts: stages, diagnostics, location_validation: "unverified_search_term_match" });
      const { data: run, error: saveError } = await supabase.from("lead_discovery_runs").insert({ company_id: companyId, created_by: userId, service_interest: service, location, search_focus: focus || null, search_query: searchLog, result_count: results.length, results, provider: "Firecrawl Search", status: errors.length ? "partial" : (results.length ? "completed" : "no_results") }).select("id").single();
      if (saveError || !run) return reply({ error: "Search ran but could not be saved. Please retry." }, 500);
      return reply({ success: true, action: "discover", discovery_run_id: run.id, service_interest: service, location, count: results.length, status: errors.length ? "partial" : (results.length ? "matches_found" : "no_matches"), search_quality: quality, provider_queries_planned: tasks.length, provider_queries_succeeded: succeeded, provider_queries_failed: errors.length, pin_code: effectivePin || null, discovery_type: type, stage_counts: stages, location_validation: "Unverified: text search does not prove a result lies inside the selected PIN boundary or 10 km buffer.", notice: "Public candidate signals only; not verified enquiries. Project activity requires a date within seven days. No contact details are inferred. Review original source and location before outreach." });
    }

    if (b.action === "update_candidate_status") {
      const runId = String(b.discovery_run_id || ""), sourceUrl = String(b.source_url || ""), status = b.status;
      if (!runId || !sourceUrl || !["Unverified", "Verified", "Rejected"].includes(status)) return reply({ error: "Valid run, source URL and status required" }, 400);
      const userClient = createClient(url, Deno.env.get("SUPABASE_ANON_KEY") || "", { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
      const { data: isAdmin, error } = await userClient.rpc("is_platform_admin");
      if (error || isAdmin !== true) return reply({ error: "Platform admin access required" }, 403);
      const { data: run } = await supabase.from("lead_discovery_runs").select("id,results").eq("id", runId).maybeSingle();
      if (!run) return reply({ error: "Report not found" }, 404);
      let found = false;
      const updated = (Array.isArray(run.results) ? run.results : []).map((x: any) => { if (x?.source_url === sourceUrl) { found = true; return { ...x, status: status.toLowerCase(), verified_at: new Date().toISOString(), verified_by: userId }; } return x; });
      if (!found) return reply({ error: "Candidate not found" }, 404);
      const { error: save } = await supabase.from("lead_discovery_runs").update({ results: updated }).eq("id", runId);
      if (save) return reply({ error: "Could not update candidate" }, 500);
      return reply({ success: true, status });
    }

    if (b.action === "request_report") {
      const runId = String(b.discovery_run_id || ""); if (!runId) return reply({ error: "discovery_run_id required" }, 400);
      const { data: run } = await supabase.from("lead_discovery_runs").select("id,company_id,created_by,service_interest,location,result_count").eq("id", runId).eq("created_by", userId).maybeSingle();
      if (!run) return reply({ error: "Discovery report not found in your account" }, 404);
      if (!await permitted(supabase, userId, run.company_id, "view")) return reply({ error: "Company access denied" }, 403);
      const { data: existing } = await supabase.from("lead_report_requests").select("id,status").eq("discovery_run_id", runId).eq("requested_by", userId).in("status", ["pending", "reviewing", "ready"]).maybeSingle();
      if (existing) return reply({ success: true, request_id: existing.id, status: existing.status, already_requested: true });
      const { data: reqRow, error } = await supabase.from("lead_report_requests").insert({ discovery_run_id: runId, company_id: run.company_id, requested_by: userId, status: "pending" }).select("id,status,requested_at").single();
      if (error || !reqRow) return reply({ error: "Could not submit report request" }, 500);
      return reply({ success: true, request_id: reqRow.id, status: reqRow.status, requested_at: reqRow.requested_at, message: "Detailed report request sent to MYDIGI Admin." });
    }

    // Existing lead follow-up draft workflow: review manually; never auto-send.
    const leadId = String(b.lead_id || ""), tone = ["warm", "friendly", "formal"].includes(b.tone) ? b.tone : "warm";
    if (!leadId) return reply({ error: "lead_id is required" }, 400);
    const { data: lead, error: le } = await supabase.from("lead_generation_leads").select("id,company_id,created_by,full_name,city,need_summary,service_interest,permission_status,message_touches").eq("id", leadId).eq("created_by", userId).maybeSingle();
    if (le || !lead) return reply({ error: "Lead not found in your workspace" }, 404);
    const { data: membership, error: membershipError } = await supabase.from("company_memberships").select("id").eq("company_id", lead.company_id).eq("user_id", userId).maybeSingle();
    if (membershipError || !membership) return reply({ error: "Company access denied" }, 403);
    // Preserve the original draft permission order: function-level permission first, service-level fallback second.
    const { data: fp, error: fe } = await supabase.from("function_permissions").select("permission_level").eq("company_id", lead.company_id).eq("user_id", userId).eq("service_key", "lead_generation").eq("function_key", "generate_lead_draft").maybeSingle();
    if (fe) return reply({ error: "Could not verify draft permission" }, 500);
    let level = fp?.permission_level;
    if (!fp) { const { data: sp, error: se } = await supabase.from("service_permissions").select("permission_level").eq("company_id", lead.company_id).eq("user_id", userId).eq("service_key", "lead_generation").maybeSingle(); if (se) return reply({ error: "Could not verify permission" }, 500); level = sp?.permission_level; }
    if ((rank[level || ""] || 0) < rank.use) return reply({ error: "Lead Generation draft permission is not enabled" }, 403);
    if (lead.permission_status === "no") return reply({ error: "Draft blocked: contact has not permitted follow-up" }, 403);
    if ((lead.message_touches || 0) >= 3) return reply({ error: "Three confirmed message touches already exist" }, 409);
    if (!serviceCopy[lead.service_interest]) return reply({ error: "Unsupported service mapping" }, 400);
    const first = String(lead.full_name || "").trim().split(/\s+/)[0] || "Namaste";
    const draft = [tone === "formal" ? "Namaste " + first + " ji," : "Namaste " + first + " ji!", serviceCopy[lead.service_interest] + (lead.need_summary ? ' Aapne bataya tha: "' + lead.need_summary + '".' : ""), "Agar aap chahein, main relevant details share kar sakta/sakti hoon. Kya main details bhejun?"].join("\n\n");
    const warning = lead.permission_status === "unknown" ? "Contact permission confirm karein. Draft review ke baad hi bhejein." : null;
    await supabase.from("lead_generation_events").insert({ company_id: lead.company_id, lead_id: leadId, created_by: userId, event_type: "draft_generated", summary: "Lead follow-up draft prepared for user review", payload: { tone, draft, engine: "free_template_fallback", requires_manual_review: true } });
    await supabase.from("ai_logs").insert({ user_id: userId, company_id: lead.company_id, capability: "generate_lead_draft", record_id: leadId, status: "success", input: { tone, lead_id: leadId, engine: "free_template_fallback" }, output: draft });
    return reply({ success: true, capability: "generate_lead_draft", draft, warning, engine: "free_template_fallback", requires_manual_review: true, auto_send: false });
  } catch (e) {
    console.error("MYDIGI Lead Generation Agent error:", e);
    return reply({ error: "Unexpected server error" }, 500);
  }
});
