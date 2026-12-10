/* MYDIGI Admin Lead Reports add-on
 * Adds a report-request inbox inside the existing Main Admin Dashboard.
 * Does not replace or restructure the existing Admin Panel.
 */
(function () {
  'use strict';
  const SUPABASE_URL = 'https://nqkfvzcbooxqmelbktbg.supabase.co';
  const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5xa2Z2emNib294cW1lbGJrdGJnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyNzgwODAsImV4cCI6MjExMTg1NDA4MH0._BLderMOaeSnX43-nozTo9tNGrP4tot2gRpP7hBzLUM';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const csv = v => '"' + String(v == null ? '' : v).replace(/"/g, '""').replace(/\r?\n/g, ' ') + '"';
  const SERVICE = {
    payment_follow_up: 'Payment Follow-up',
    angad_follow_up: 'ANGAD Business Follow-up',
    mydigi_site: 'MYDIGI SITE',
    home_maintenance: 'Home Maintenance Management (3-week pilot)'
  };

  const db = window.supabase.createClient(SUPABASE_URL, KEY);
  let requests = [];
  let runs = [];
  let companies = [];
  let profiles = [];

  function panel() {
    let el = document.getElementById('leadReportRequests');
    if (el) return el;
    const app = document.getElementById('app');
    if (!app) return null;
    el = document.createElement('section');
    el.id = 'leadReportRequests';
    el.className = 'panel';
    el.innerHTML = `
      <div class="sectionhead">
        <div>
          <div class="eyebrow">MYDIGI LEAD GENERATION</div>
          <h2>Discovery Report Requests</h2>
          <p class="small">Customer requests and full source-linked discovery reports. Existing Admin sections remain unchanged.</p>
        </div>
        <button type="button" class="secondary" data-report-refresh>Refresh requests</button>
      </div>
      <div class="stats">
        <div class="stat"><strong data-report-pending>—</strong><span>Pending requests</span></div>
        <div class="stat"><strong data-report-ready>—</strong><span>Reports ready</span></div>
        <div class="stat"><strong data-report-total>—</strong><span>Total requests</span></div>
      </div>
      <div class="notice" data-report-status>Loading report requests…</div>
      <div class="scroll" style="margin-top:14px">
        <table>
          <thead><tr><th>Requested</th><th>Customer</th><th>Company</th><th>Service / Location</th><th>Matches</th><th>Status</th><th>Action</th></tr></thead>
          <tbody data-report-rows><tr><td colspan="7">Loading…</td></tr></tbody>
        </table>
      </div>
      <div data-report-detail class="hidden" style="margin-top:16px">
        <div class="sectionhead"><h3 data-report-title>Discovery report</h3><div class="actions"><button type="button" data-report-export>Download Excel CSV</button><button type="button" class="secondary" data-report-close>Close report</button></div></div>
        <p class="small" data-report-meta></p>
        <div class="scroll"><table><thead><tr><th>Enquiry / Page</th><th>Requirement snippet</th><th>Source</th><th>Published</th><th>Verification</th></tr></thead><tbody data-report-results></tbody></table></div>
        <p class="small">All public-web candidates remain unverified until Admin checks the original source. Do not treat anonymous searchers, directory listings or service-provider advertisements as customers.</p>
      </div>`;
    app.appendChild(el);
    el.querySelector('[data-report-refresh]').addEventListener('click', load);
    el.querySelector('[data-report-close]').addEventListener('click', () => el.querySelector('[data-report-detail]').classList.add('hidden'));
    el.querySelector('[data-report-export]').addEventListener('click', exportCurrent);
    return el;
  }

  function setStatus(message, error) {
    const el = panel()?.querySelector('[data-report-status]');
    if (!el) return;
    el.textContent = message;
    el.className = 'notice' + (error ? ' error' : ' success');
  }

  async function load() {
    const root = panel();
    if (!root) return;
    setStatus('Loading Admin report requests…');
    const { data: req, error } = await db.from('lead_report_requests')
      .select('id,discovery_run_id,company_id,requested_by,status,admin_notes,report_file_url,requested_at,updated_at')
      .order('requested_at', { ascending: false }).limit(100);
    if (error) { setStatus('Could not load report requests: ' + error.message, true); return; }
    requests = req || [];
    const runIds = [...new Set(requests.map(x => x.discovery_run_id).filter(Boolean))];
    const companyIds = [...new Set(requests.map(x => x.company_id).filter(Boolean))];
    const userIds = [...new Set(requests.map(x => x.requested_by).filter(Boolean))];
    const [runRes, companyRes, profileRes] = await Promise.all([
      runIds.length ? db.from('lead_discovery_runs').select('*').in('id', runIds) : Promise.resolve({data:[],error:null}),
      companyIds.length ? db.from('companies').select('id,company_name').in('id', companyIds) : Promise.resolve({data:[],error:null}),
      userIds.length ? db.from('user_profiles').select('user_id,full_name,phone').in('user_id', userIds) : Promise.resolve({data:[],error:null})
    ]);
    if (runRes.error || companyRes.error || profileRes.error) {
      setStatus('Request list loaded, but report details could not be read: ' + (runRes.error || companyRes.error || profileRes.error).message, true);
      return;
    }
    runs = runRes.data || [];
    companies = companyRes.data || [];
    profiles = profileRes.data || [];
    render();
    setStatus('Loaded ' + requests.length + ' report request(s). Full discovery details are available to Admin only.');
  }

  function render() {
    const root = panel();
    if (!root) return;
    root.querySelector('[data-report-pending]').textContent = requests.filter(x => x.status === 'pending').length;
    root.querySelector('[data-report-ready]').textContent = requests.filter(x => ['ready','shared'].includes(x.status)).length;
    root.querySelector('[data-report-total]').textContent = requests.length;
    const body = root.querySelector('[data-report-rows]');
    if (!requests.length) {
      body.innerHTML = '<tr><td colspan="7">No report requests received yet.</td></tr>';
      return;
    }
    body.innerHTML = requests.map(r => {
      const run = runs.find(x => x.id === r.discovery_run_id) || {};
      const company = companies.find(x => x.id === r.company_id) || {};
      const profile = profiles.find(x => x.user_id === r.requested_by) || {};
      return `<tr>
        <td>${esc(r.requested_at ? new Date(r.requested_at).toLocaleString() : '—')}</td>
        <td>${esc(profile.full_name || 'Customer')}<div class="small">${esc(profile.phone || '')}</div></td>
        <td>${esc(company.company_name || '—')}</td>
        <td>${esc(SERVICE[run.service_interest] || run.service_interest || '—')}<div class="small">${esc(run.location || '—')}</div></td>
        <td>${Number(run.result_count) || 0}</td>
        <td><select data-request-status="${esc(r.id)}">${['pending','reviewing','ready','shared','closed'].map(s => `<option value="${s}" ${r.status===s?'selected':''}>${s}</option>`).join('')}</select></td>
        <td><button type="button" class="secondary" data-open-report="${esc(r.id)}">Open report</button></td>
      </tr>`;
    }).join('');
    body.querySelectorAll('[data-request-status]').forEach(sel => sel.addEventListener('change', async () => {
      const { error } = await db.from('lead_report_requests').update({status:sel.value,updated_at:new Date().toISOString()}).eq('id',sel.dataset.requestStatus);
      if (error) { setStatus('Status update failed: '+error.message,true); return; }
      const r=requests.find(x=>x.id===sel.dataset.requestStatus); if(r) r.status=sel.value;
      render(); setStatus('Request status updated.');
    }));
    body.querySelectorAll('[data-open-report]').forEach(btn => btn.addEventListener('click', () => openReport(btn.dataset.openReport)));
  }

  let activeRun = null;
  function openReport(requestId) {
    const request = requests.find(x => x.id === requestId);
    const run = request && runs.find(x => x.id === request.discovery_run_id);
    if (!request || !run) { setStatus('The saved discovery report is unavailable.', true); return; }
    activeRun = run;
    const root = panel();
    const detail = root.querySelector('[data-report-detail]');
    const company = companies.find(x => x.id === request.company_id) || {};
    const profile = profiles.find(x => x.user_id === request.requested_by) || {};
    root.querySelector('[data-report-title]').textContent = 'Discovery report · ' + (company.company_name || 'Company');
    root.querySelector('[data-report-meta]').textContent =
      (SERVICE[run.service_interest] || run.service_interest) + ' · ' + (run.location || 'Location not recorded') +
      ' · ' + (run.result_count || 0) + ' candidates · Requested by ' + (profile.full_name || 'Customer');
    const results = Array.isArray(run.results) ? run.results : [];
    root.querySelector('[data-report-results]').innerHTML = results.length ? results.map(x => `<tr>
      <td><strong>${esc(x.title || 'Public enquiry candidate')}</strong><div class="small">${esc(x.source_domain || '')}</div></td>
      <td>${esc(x.description || 'No snippet supplied')}</td>
      <td><a href="${esc(x.source_url || '#')}" target="_blank" rel="noopener noreferrer">Open source</a></td>
      <td>${esc(x.published_date || 'Not shown')}</td>
      <td>${esc(x.status || 'Unverified')}</td>
    </tr>`).join('') : '<tr><td colspan="5">No qualifying public candidates were found.</td></tr>';
    detail.classList.remove('hidden');
    detail.scrollIntoView({behavior:'smooth',block:'start'});
  }

  function exportCurrent() {
    if (!activeRun) return;
    const results = Array.isArray(activeRun.results) ? activeRun.results : [];
    const rows = [
      ['Service','Location','Result count','Title','Description','Source URL','Source domain','Published date','Verification status'],
      ...results.map(x => [
        SERVICE[activeRun.service_interest] || activeRun.service_interest,
        activeRun.location || '',
        activeRun.result_count || 0,
        x.title || '',
        x.description || '',
        x.source_url || '',
        x.source_domain || '',
        x.published_date || '',
        x.status || 'unverified'
      ])
    ];
    const content = '\uFEFF' + rows.map(row => row.map(csv).join(',')).join('\r\n');
    const blob = new Blob([content], {type:'text/csv;charset=utf-8;'});
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'MYDIGI-Lead-Discovery-' + (activeRun.location || 'Report').replace(/[^a-z0-9-]/gi,'-') + '-' + new Date().toISOString().slice(0,10) + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url);
  }

  async function initIfAdmin() {
    const { data: sessionData } = await db.auth.getSession();
    if (!sessionData?.session) return;
    const { data: isAdmin, error } = await db.rpc('is_platform_admin');
    if (!error && isAdmin === true) { panel(); await load(); }
  }

  window.addEventListener('load', initIfAdmin);
  db.auth.onAuthStateChange((_event, session) => {
    if (session) initIfAdmin();
    else document.getElementById('leadReportRequests')?.remove();
  });
})();