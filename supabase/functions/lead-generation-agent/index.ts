import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
const rank: Record<string, number> = { view: 1, use: 2, manage: 3, admin: 4 };
const serviceCopy: Record<string, string> = {
  payment_follow_up: "MYDIGI Payment Follow-up App outstanding payments ko organise karne, reminder drafts taiyar karne aur follow-up history track karne mein madad karta hai.",
  angad_follow_up: "ANGAD Business Follow-up business ke pending staff tasks, responsibilities aur follow-ups ko organise karne mein madad karta hai, taaki important kaam miss na hon.",
  mydigi_site: "MYDIGI SITE active site/project ki activity, progress visibility aur team coordination ko organise karne mein madad karta hai.",
  home_maintenance: "MYDIGI Home Maintenance Management pilot ghar ki repair requirement ko remotely organise, monitor aur coordinate karne mein madad karta hai. Yeh technician marketplace nahi hai aur technician bhejne ka promise nahi karta.",
};

type SearchResult = {
  url?: string;
  title?: string;
  description?: string;
  snippet?: string;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
};

const serviceTerms: Record<string, string> = {
  payment_follow_up: '("need help following up unpaid invoices" OR "looking for payment follow up software" OR "need payment reminder system" OR "how to follow up overdue payments")',
  angad_follow_up: '("need staff task management" OR "looking for employee task tracking" OR "need team follow up system" OR "looking for work management software")',
  mydigi_site: '("need a website for my business" OR "looking for website developer" OR "need business website" OR "recommend a website designer")',
  home_maintenance: '("need a plumber" OR "looking for an electrician" OR "need a carpenter" OR "anyone recommend a plumber" OR "need home repair" OR "looking for home maintenance")',
};

const intentText = /(need\s+(a|an|help|someone|some|to)?|looking for|anyone\s+(know|recommend|suggest)|can anyone recommend|please recommend|please suggest|require\s+(a|an|help)?|urgent(ly)? need|does anyone know|recommend\s+(a|good)|suggest\s+(a|good)|seeking\s+(a|an|help)?|in search of)/i;
const serviceIntent: Record<string, RegExp> = {
  payment_follow_up: /(unpaid invoice|overdue payment|payment follow.?up|payment reminder|client (hasn't|has not) paid|customer (hasn't|has not) paid|outstanding payment)/i,
  angad_follow_up: /(staff task|employee task|team follow.?up|work tracking|task management|team management)/i,
  mydigi_site: /(business website|website developer|website designer|website development|website for my business|build a website)/i,
  home_maintenance: /(plumb|electric|carpent|home repair|house repair|home maintenance|bathroom repair|kitchen repair|painting|leakage|sanitary|hardware|building material)/i,
};

// Stage 2 is opportunity intelligence, not proof of a buyer enquiry.
// Only dated public activity from the last seven days is eligible.
const businessTerms: Record<string, string> = {
  home_maintenance: '(plumbing contractor OR electrical contractor OR carpenter OR hardware shop OR building material supplier OR sanitary retailer OR renovation contractor OR home maintenance business)',
  mydigi_site: '(local business OR contractor OR retailer OR project company OR website agency OR digital service business)',
  angad_follow_up: '(local contractor OR retail shop OR service business OR project team OR business owner)',
  payment_follow_up: '(local contractor OR retail shop OR supplier OR service business OR project business)',
};
const activityText = /(new project|project started|project update|project work|site work|work order|contract awarded|project awarded|project launched|renovation (started|underway|work)|installation (started|completed|underway)|material (supplied|delivered|requirement)|supply (order|requirement)|opened (a|new)|grand opening|inaugurat|taking up (a|new) project|working on (a|new) project|project progress|site progress)/i;
const businessTypeText = /(contractor|contracting|retail(er)?|shop|store|supplier|trader|hardware|plumbing|electric(al|ian)|carpent(er|ry)|sanitary|building material|construction|renovation|interior|fabricat|project|business)/i;
const excludedText = /(customer care|customer support|service centre|service center|support centre|support center|repair status|track (your )?repair|contact us|book a service|official website|our services|we provide|our company|directory|business listing|job vacancy|hiring now|recruitment|training session|workshop|course|tutorial|how to become)/i;
const blockedDomain = /(lg\.com|haier\.com|hitachi|bluestar|samsung|whirlpool|ifbappliances|cummins|justdial|sulekha|indiamart|tradeindia|yellowpages)/i;

function getRawResults(payload: any): SearchResult[] {
  if (Array.isArray(payload?.data?.web)) return payload.data.web;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.web)) return payload.web;
  return [];
}

function getText(item: SearchResult): string {
  const meta = item.metadata || {};
  return `${String(item.title || "")} ${String(item.description || meta.description || item.snippet || "")}`;
}

function getPublishedDate(item: SearchResult): Date | null {
  const meta = item.metadata || {};
  const values = [
    meta.publishedTime, meta.published_time, meta.date, meta.publishedDate,
    meta.createdAt, meta.created_at, (item as any).publishedDate,
    (item as any).published_at, (item as any).date,
  ];
  for (const value of values) {
    if (typeof value !== "string" && typeof value !== "number") continue;
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

function canonicalUrl(value: string): string {
  try {
    const u = new URL(value);
    u.hash = "";
    u.search = "";
    return u.toString().replace(/\/$/, "").toLowerCase();
  } catch {
    return value.toLowerCase();
  }
}

function buildQueries(stage: "demand" | "business", service: string, location: string, focus: string): string[] {
  const base = serviceTerms[service];
  const area = location ? `"${location}"` : "India";
  const pinMatch = location.match(/\b\d{6}\b/);
  const pin = pinMatch?.[0] || "";
  const placeOnly = location.replace(/\b\d{6}\b/, "").trim();
  if (stage === "demand") {
    const queries = [
      `${base} ${focus} ${area} India -customer support -service centre -repair status -official website -directory -listing`,
      service === "home_maintenance"
        ? `("plumber needed" OR "electrician needed" OR "carpenter needed" OR "need plumbing work" OR "need electrical work" OR "home repair required") ${area} India -jobs -course -directory`
        : `${base} ${area} India recent public request -jobs -course -directory`,
      pin
        ? `("${pin}" OR "${placeOnly}") ${base} (need OR looking for OR recommend OR required) India -directory -listing`
        : `${base} ${placeOnly} (need OR looking for OR recommend OR required) India -directory -listing`,
    ];
    return [...new Set(queries.map(q => q.replace(/\s+/g, " ").trim()))];
  }

  const businessBase = businessTerms[service] || businessTerms.home_maintenance;
  const queries = [
    `${businessBase} ${area} India ("project started" OR "site work" OR "contract awarded" OR "material supplied") -jobs -training -directory`,
    `${businessBase} ${area} India ("new project" OR "project update" OR "renovation" OR "installation") -jobs -course -directory`,
    pin
      ? `("${pin}" OR "${placeOnly}") ${businessBase} (project OR supply OR contractor OR shop) after:7d -jobs -directory`
      : `${businessBase} ${placeOnly} (project OR supply OR contractor OR shop) after:7d -jobs -directory`,
  ];
  return [...new Set(queries.map(q => q.replace(/\s+/g, " ").trim()))];
}

async function runFirecrawlSearch(query: string, limit: number, freshness: "qdr:y" | "qdr:w") {
  const response = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, limit, tbs: freshness }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`Firecrawl search failed (${response.status})`);
    (error as any).status = response.status;
    throw error;
  }
  return getRawResults(payload);
}

function toCandidate(item: SearchResult, stage: "demand" | "business", location: string) {
  const url = String(item.url || "");
  const published = getPublishedDate(item);
  const description = String(item.description || item.metadata?.description || item.snippet || "").slice(0, 1200);
  const title = String(item.title || "Public opportunity candidate").slice(0, 240);
  let host = "";
  try { host = new URL(url).hostname; } catch { /* URL already validated */ }
  return {
    title,
    source_url: url,
    source_domain: host,
    description,
    published_date: published ? published.toISOString() : null,
    activity_date: published ? published.toISOString() : null,
    location_search: location || null,
    discovery_stage: stage === "demand" ? "stage_1_genuine_demand" : "stage_2_business_activity",
    candidate_type: stage === "demand" ? "public_demand_signal" : "business_or_project_activity",
    confidence: stage === "demand" ? "potential_unverified" : "recent_activity_unverified",
    activity_within_7_days: stage === "business" ? true : null,
    status: "unverified_public_candidate",
    verification_required: true,
    contact_details: null,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "POST method required" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return reply({ error: "Server configuration is incomplete" }, 500);

  try {
    const auth = req.headers.get("Authorization");
    if (!auth?.startsWith("Bearer ")) return reply({ error: "Please sign in" }, 401);

    const supabase = createClient(url, serviceKey);
    const { data: authData, error: authError } = await supabase.auth.getUser(auth.slice(7));
    if (authError || !authData.user) return reply({ error: "Invalid or expired login" }, 401);

    const userId = authData.user.id;
    const body = await req.json();

    // Two-stage public opportunity discovery. Customer response shape remains backward-compatible.
    if (body.action === "discover") {
      const companyId = typeof body.company_id === "string" ? body.company_id : "";
      const service = typeof body.service_interest === "string" ? body.service_interest : "";
      const location = typeof body.location === "string" ? body.location.trim().slice(0, 100) : "";
      const focus = typeof body.focus === "string" ? body.focus.trim().slice(0, 180) : "";
      const limit = Math.min(20, Math.max(8, Number(body.limit) || 15));
      if (!companyId || !serviceTerms[service]) return reply({ error: "Valid company_id and service_interest are required" }, 400);

      const { data: membership, error: membershipError } = await supabase.from("company_memberships")
        .select("id").eq("company_id", companyId).eq("user_id", userId).maybeSingle();
      if (membershipError || !membership) return reply({ error: "Company access denied" }, 403);
      const { data: servicePermission, error: permissionError } = await supabase.from("service_permissions")
        .select("permission_level").eq("company_id", companyId).eq("user_id", userId)
        .eq("service_key", "lead_generation").maybeSingle();
      if (permissionError) return reply({ error: "Could not verify Lead Generation permission" }, 500);
      if ((rank[servicePermission?.permission_level || ""] || 0) < rank.use) {
        return reply({ error: "Lead Generation use permission is not enabled" }, 403);
      }

      const demandQueries = buildQueries("demand", service, location, focus);
      const businessQueries = buildQueries("business", service, location, focus);
      const collected: { demand: SearchResult[]; business: SearchResult[] } = { demand: [], business: [] };

      try {
        // Sequential calls reduce provider burst/rate-limit risk. Three query variants per stage.
        for (const query of demandQueries) {
          collected.demand.push(...await runFirecrawlSearch(query, limit, "qdr:y"));
        }
        for (const query of businessQueries) {
          collected.business.push(...await runFirecrawlSearch(query, limit, "qdr:w"));
        }
      } catch (searchError) {
        const status = Number((searchError as any)?.status || 0);
        console.error("Firecrawl search failed:", searchError);
        return reply({
          error: status === 429 ? "Live search limit reached. Please retry later." : "Live search provider is temporarily unavailable.",
          provider_status: status || undefined,
        }, 502);
      }

      const now = Date.now();
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      const seen = new Set<string>();
      const demandCandidates: SearchResult[] = [];
      for (const item of collected.demand) {
        if (typeof item?.url !== "string" || !/^https?:\/\//i.test(item.url)) continue;
        const text = getText(item);
        let host = "";
        try { host = new URL(item.url).hostname; } catch { continue; }
        if (blockedDomain.test(host) || excludedText.test(text)) continue;
        if (!intentText.test(text) || !serviceIntent[service].test(text)) continue;
        const key = canonicalUrl(item.url);
        if (seen.has(key)) continue;
        seen.add(key);
        demandCandidates.push(item);
      }

      const businessCandidates: SearchResult[] = [];
      for (const item of collected.business) {
        if (typeof item?.url !== "string" || !/^https?:\/\//i.test(item.url)) continue;
        const text = getText(item);
        let host = "";
        try { host = new URL(item.url).hostname; } catch { continue; }
        if (blockedDomain.test(host) || excludedText.test(text)) continue;
        if (!activityText.test(text) || !businessTypeText.test(text)) continue;
        const published = getPublishedDate(item);
        // Strict seven-day rule: no date or stale/future dates are not counted as recent activity.
        if (!published) continue;
        const age = now - published.getTime();
        if (age < -24 * 60 * 60 * 1000 || age > sevenDaysMs) continue;
        const key = canonicalUrl(item.url);
        if (seen.has(key)) continue;
        seen.add(key);
        businessCandidates.push(item);
      }

      const results = [
        ...demandCandidates.slice(0, 10).map(item => toCandidate(item, "demand", location)),
        ...businessCandidates.slice(0, 10).map(item => toCandidate(item, "business", location)),
      ];
      const stageCounts = {
        genuine_demand: demandCandidates.slice(0, 10).length,
        recent_business_activity: businessCandidates.slice(0, 10).length,
      };
      const searchQueryLog = JSON.stringify({ stage_1: demandQueries, stage_2: businessQueries });
      const { data: run, error: runError } = await supabase.from("lead_discovery_runs").insert({
        company_id: companyId, created_by: userId, service_interest: service,
        location: location || null, search_focus: focus || null, search_query: searchQueryLog,
        result_count: results.length, results, provider: "Firecrawl Search",
        status: results.length ? "completed" : "no_results",
      }).select("id").single();
      if (runError || !run) {
        console.error("Discovery run save failed:", runError);
        return reply({ error: "Search completed but the discovery report could not be saved. Please retry." }, 500);
      }
      return reply({
        success: true, action: "discover", discovery_run_id: run.id,
        service_interest: service, location: location || null,
        count: results.length, status: results.length ? "matches_found" : "no_matches",
        stage_counts: stageCounts,
        notice: "Count includes filtered public candidates from two discovery stages. Admin report retains source details; candidates remain unverified until the original source is reviewed. Stage 2 requires a dated public activity signal within the last seven days. Anonymous searchers are never identified.",
      });
    }

    // Customer requests the detailed report; full result payload stays in the Admin-only table.
    if (body.action === "request_report") {
      const runId = typeof body.discovery_run_id === "string" ? body.discovery_run_id : "";
      if (!runId) return reply({ error: "discovery_run_id is required" }, 400);
      const { data: run, error: runError } = await supabase.from("lead_discovery_runs")
        .select("id,company_id,created_by,service_interest,location,result_count")
        .eq("id", runId).eq("created_by", userId).maybeSingle();
      if (runError || !run) return reply({ error: "Discovery report not found in your account" }, 404);
      const { data: membership } = await supabase.from("company_memberships").select("id")
        .eq("company_id", run.company_id).eq("user_id", userId).maybeSingle();
      if (!membership) return reply({ error: "Company access denied" }, 403);
      const { data: existing } = await supabase.from("lead_report_requests").select("id,status")
        .eq("discovery_run_id", runId).eq("requested_by", userId)
        .in("status", ["pending", "reviewing", "ready"]).maybeSingle();
      if (existing) return reply({ success: true, request_id: existing.id, status: existing.status, already_requested: true });
      const { data: request, error: requestError } = await supabase.from("lead_report_requests").insert({
        discovery_run_id: runId, company_id: run.company_id, requested_by: userId, status: "pending"
      }).select("id,status,requested_at").single();
      if (requestError || !request) {
        console.error("Report request save failed:", requestError);
        return reply({ error: "Could not submit report request. Please retry." }, 500);
      }
      return reply({ success: true, request_id: request.id, status: request.status, requested_at: request.requested_at,
        message: "Your detailed report request has been sent to MYDIGI Admin." });
    }

    const leadId = typeof body.lead_id === "string" ? body.lead_id : "";
    const tone = ["warm", "friendly", "formal"].includes(body.tone) ? body.tone : "warm";
    if (!leadId) return reply({ error: "lead_id is required" }, 400);

    const { data: lead, error: leadError } = await supabase.from("lead_generation_leads")
      .select("id,company_id,created_by,full_name,city,need_summary,service_interest,lead_temperature,stage,permission_status,message_touches")
      .eq("id", leadId).eq("created_by", userId).maybeSingle();
    if (leadError || !lead) return reply({ error: "Lead not found in your workspace" }, 404);

    const companyId = lead.company_id;
    const { data: membership } = await supabase.from("company_memberships").select("id")
      .eq("company_id", companyId).eq("user_id", userId).maybeSingle();
    if (!membership) return reply({ error: "Company access denied" }, 403);

    const { data: fp, error: fpError } = await supabase.from("function_permissions").select("permission_level")
      .eq("company_id", companyId).eq("user_id", userId).eq("service_key", "lead_generation")
      .eq("function_key", "generate_lead_draft").maybeSingle();
    if (fpError) return reply({ error: "Could not verify function permission" }, 500);

    let level = fp?.permission_level;
    if (!fp) {
      const { data: sp, error: spError } = await supabase.from("service_permissions").select("permission_level")
        .eq("company_id", companyId).eq("user_id", userId).eq("service_key", "lead_generation").maybeSingle();
      if (spError) return reply({ error: "Could not verify service permission" }, 500);
      level = sp?.permission_level;
    }
    if ((rank[level || ""] || 0) < rank.use) {
      return reply({ error: "Lead Generation draft permission is not enabled" }, 403);
    }
    if (lead.permission_status === "no") {
      return reply({ error: "Draft blocked: this contact has not permitted follow-up" }, 403);
    }
    if ((lead.message_touches || 0) >= 3) {
      return reply({ error: "Draft limit reached: three total confirmed message touches already exist" }, 409);
    }
    if (!serviceCopy[lead.service_interest]) return reply({ error: "Unsupported service mapping" }, 400);

    const firstName = String(lead.full_name || "").trim().split(/\s+/)[0] || "Namaste";
    const opener = tone === "formal" ? "Namaste " + firstName + " ji," : "Namaste " + firstName + " ji!";
    const need = lead.need_summary ? ' Aapne bataya tha: "' + lead.need_summary + '".' : "";
    const city = lead.city
      ? " Aap " + lead.city + " mein hain, isliye main aapki requirement samajhkar hi details share karunga/karungi."
      : "";
    const draft = [
      opener,
      serviceCopy[lead.service_interest] + need + city,
      "Agar aap chahein, main iske relevant details share kar sakta/sakti hoon. Kya main details bhejun?",
    ].join("\n\n");
    const warning = lead.permission_status === "unknown"
      ? "Contact permission confirm karein. Draft sirf review ke baad aur applicable consent ke saath bhejein."
      : null;

    const { error: eventError } = await supabase.from("lead_generation_events").insert({
      company_id: companyId,
      lead_id: leadId,
      created_by: userId,
      event_type: "draft_generated",
      summary: "Lead follow-up draft prepared for user review",
      payload: { tone, draft, service_interest: lead.service_interest, engine: "free_template_fallback", requires_manual_review: true },
    });
    if (eventError) console.error("Lead event insert failed:", eventError);

    const { error: logError } = await supabase.from("ai_logs").insert({
      user_id: userId,
      company_id: companyId,
      capability: "generate_lead_draft",
      record_id: leadId,
      status: "success",
      input: { tone, lead_id: leadId, service_interest: lead.service_interest, engine: "free_template_fallback" },
      output: draft,
    });
    if (logError) console.error("AI log insert failed:", logError);

    return reply({
      success: true,
      capability: "generate_lead_draft",
      service_interest: lead.service_interest,
      draft,
      warning,
      engine: "free_template_fallback",
      requires_manual_review: true,
      auto_send: false,
    });
  } catch (error) {
    console.error("MYDIGI Lead Generation Agent error:", error);
    return reply({ error: "An unexpected server error occurred" }, 500);
  }
});
