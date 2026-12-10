/* MYDIGI Lead Discovery — customer portal replacement
 * Two discovery stages, City + optional six-digit PIN, counts-only customer view,
 * and account-scoped reopening of saved successful searches.
 */
(function () {
  'use strict';
  if (!window.MYDIGILeadGeneration) return;

  const SERVICES = {
    payment_follow_up: 'Payment Follow-up',
    angad_follow_up: 'ANGAD Business Follow-up',
    mydigi_site: 'MYDIGI SITE',
    home_maintenance: 'Home Maintenance Management'
  };
  const WA = '917894531187';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function init(ctx) {
    const root = ctx.root;
    if (!root || !ctx.db || !ctx.companyId || !ctx.user) return;
    let activeRunId = '';
    let activeCounts = { genuine_demand: 0, recent_business_activity: 0 };
    let busy = false;

    root.innerHTML = `
      <section class="panel" data-mydigi-discovery>
        <div class="topline"><div><div class="eyebrow">MYDIGI APP · LEAD DISCOVERY</div>
          <h2>Discover Match Chances</h2><div class="small">${esc(ctx.companyName || '')}</div></div>
          <button type="button" data-back>Back</button></div>
        <p class="small">Choose a discovery type, service and location. Customers see counts only. Candidate details remain in Admin.</p>
        <form data-search-form>
          <label>Discovery type<select name="discovery_type" required>
            <option value="both">Both match types</option>
            <option value="genuine">Genuine Match Chances</option>
            <option value="project">Project Match Chances</option>
          </select></label>
          <label>Service<select name="service_interest" required>
            ${Object.entries(SERVICES).map(([k,v]) => `<option value="${k}">${esc(v)}</option>`).join('')}
          </select></label>
          <div class="grid2">
            <label>City<input name="location" required maxlength="100" placeholder="e.g. Bhubaneswar"></label>
            <label>PIN Code (optional)<input name="pin_code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6 digits"></label>
          </div>
          <label>Specific requirement (optional)<input name="focus" maxlength="180" placeholder="e.g. carpenter, mistri, painter, plumbing"></label>
          <div class="actions"><button type="submit" data-search>Search Match Chances</button></div>
        </form>
        <div class="notice" data-status role="status">Ready to search.</div>
        <div data-result hidden>
          <div class="stats">
            <div class="stat"><strong data-genuine>0</strong><span>Genuine Match Chances</span></div>
            <div class="stat"><strong data-project>0</strong><span>Project Match Chances</span></div>
            <div class="stat"><strong data-total>0</strong><span>Total Potential Matches</span></div>
          </div>
          <p class="small">These are potential match chances, not verified leads or guaranteed enquiries.</p>
          <button type="button" data-request disabled>Request detailed report</button>
        </div>
        <div style="margin-top:18px">
          <h3>Past Search History</h3>
          <select data-history><option value="">Loading saved searches…</option></select>
          <div class="small" data-history-info>Select a previous successful search to reopen its saved report counts.</div>
        </div>
        <p class="small">Customer access is limited to their own saved search records. Candidate details are Admin-only.</p>
      </section>`;

    root.querySelector('[data-back]')?.addEventListener('click', () => ctx.back && ctx.back());
    const form = root.querySelector('[data-search-form]');
    const status = root.querySelector('[data-status]');
    const result = root.querySelector('[data-result]');
    const history = root.querySelector('[data-history]');
    const historyInfo = root.querySelector('[data-history-info]');

    async function loadHistory() {
      history.innerHTML = '<option value="">Loading…</option>';
      // RLS must enforce company/customer access. Explicit user + company filters are also applied.
      const { data, error } = await ctx.db.from('lead_discovery_runs')
        .select('id,created_at,service_interest,location,result_count,status,search_query,results')
        .eq('created_by', ctx.user.id).eq('company_id', ctx.companyId)
        .order('created_at', { ascending: false }).limit(50);
      if (error) {
        history.innerHTML = '<option value="">History unavailable</option>';
        historyInfo.textContent = 'Saved history could not be loaded: ' + error.message;
        return;
      }
      const rows = (data || []).filter(x => ['completed','no_results'].includes(x.status));
      history.innerHTML = '<option value="">Select a past search…</option>' + rows.map(x => {
        const when = x.created_at ? new Date(x.created_at).toLocaleString() : 'Date unavailable';
        let meta = {};
        try { meta = typeof x.search_query === 'string' ? JSON.parse(x.search_query) : (x.search_query || {}); } catch (_) {}
        const pin = meta.pin_code ? ' · PIN ' + meta.pin_code : '';
        return `<option value="${esc(x.id)}">${esc(when)} · ${esc(SERVICES[x.service_interest] || x.service_interest)} · ${esc(x.location || '')}${esc(pin)} · ${Number(x.result_count)||0} matches</option>`;
      }).join('');
      history._rows = rows;
      if (!rows.length) historyInfo.textContent = 'No saved successful searches yet.';
    }

    history.addEventListener('change', () => {
      const run = (history._rows || []).find(x => x.id === history.value);
      if (!run) return;
      let meta = {};
      try { meta = typeof run.search_query === 'string' ? JSON.parse(run.search_query) : (run.search_query || {}); } catch (_) {}
      const candidates = Array.isArray(run.results) ? run.results : [];
      const genuine = candidates.filter(x => x.discovery_stage === 'stage_1_genuine_demand').length;
      const project = candidates.filter(x => x.discovery_stage === 'stage_2_business_activity').length;
      root.querySelector('[data-genuine]').textContent = String(genuine);
      root.querySelector('[data-project]').textContent = String(project);
      root.querySelector('[data-total]').textContent = String(Number(run.result_count) || candidates.length);
      activeRunId = run.id;
      activeCounts = { genuine_demand: genuine, recent_business_activity: project };
      result.hidden = false;
      root.querySelector('[data-request]').disabled = !run.result_count;
      historyInfo.textContent = 'Reopened saved report from ' + (run.created_at ? new Date(run.created_at).toLocaleString() : 'previous search') + '. No new search was run.';
    });

    form.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      const fd = new FormData(form);
      const city = String(fd.get('location') || '').trim();
      const pin = String(fd.get('pin_code') || '').trim();
      if (!city) { status.textContent = 'City is required.'; return; }
      if (pin && !/^\d{6}$/.test(pin)) { status.textContent = 'PIN Code must contain exactly 6 digits.'; return; }
      busy = true;
      const button = root.querySelector('[data-search]');
      button.disabled = true; button.textContent = 'Searching…';
      result.hidden = true; activeRunId = '';
      status.textContent = 'Searching public sources…';
      try {
        const mode = fd.get('discovery_type');
        const { data, error } = await ctx.db.functions.invoke('lead-generation-agent', { body: {
          action:'discover', company_id:ctx.companyId, service_interest:fd.get('service_interest'),
          location:city, pin_code:pin, focus:fd.get('focus') || '', limit:20,
          discovery_type:mode
        }});
        if (error) throw new Error(error.message || 'Search failed.');
        if (!data?.success) throw new Error(data?.error || 'Search did not complete.');
        activeRunId = data.discovery_run_id || '';
        activeCounts = data.stage_counts || { genuine_demand:0, recent_business_activity:0 };
        const g = Number(activeCounts.genuine_demand) || 0;
        const p = Number(activeCounts.recent_business_activity) || 0;
        root.querySelector('[data-genuine]').textContent = String(g);
        root.querySelector('[data-project]').textContent = String(p);
        root.querySelector('[data-total]').textContent = String(g+p);
        result.hidden = false;
        root.querySelector('[data-request]').disabled = !activeRunId || !(g+p);
        status.textContent = 'Search saved. Counts show potential match chances only; candidates remain unverified.';
        await loadHistory();
      } catch (err) {
        status.textContent = 'Search failed: ' + (err?.message || String(err));
      } finally {
        busy = false; button.disabled = false; button.textContent = 'Search Match Chances';
      }
    });

    root.querySelector('[data-request]').addEventListener('click', async () => {
      if (!activeRunId) return;
      const { data, error } = await ctx.db.functions.invoke('lead-generation-agent', {
        body:{ action:'request_report', discovery_run_id:activeRunId }
      });
      if (error || !data?.success) { status.textContent = 'Report request failed: ' + (error?.message || data?.error || 'Unknown error'); return; }
      const msg = ['MYDIGI detailed report request','Request ID: '+(data.request_id||'submitted'),
        'Company: '+(ctx.companyName||''),'Saved search ID: '+activeRunId,
        'Genuine Match Chances: '+activeCounts.genuine_demand,
        'Project Match Chances: '+activeCounts.recent_business_activity].join('\n');
      window.open('https://wa.me/'+WA+'?text='+encodeURIComponent(msg),'_blank','noopener');
      status.textContent = 'Report request recorded for Admin review.';
    });

    loadHistory();
  }

  window.MYDIGILeadGeneration.init = init;
  window.MYDIGILeadGeneration.__discoveryWrapped = true;
})();