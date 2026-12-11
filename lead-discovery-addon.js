/* MYDIGI Universal Search v14
 * Adds date-grouped, collapsed search history to the v13 universal command.
 * Keeps customer history metadata-only: search description + result count.
 */
(function () {
  'use strict';
  if (!window.MYDIGILeadGeneration) return;

  const CATEGORIES = {
    plywood_boards: 'Plywood & Boards',
    doors: 'Doors',
    hardware: 'Furniture & Building Hardware',
    interior_design: 'Interior Design & Renovation',
    modular_kitchen: 'Modular Kitchen',
    construction: 'Construction & Projects',
    carpentry: 'Carpentry & Woodwork',
    electrical: 'Electrical',
    plumbing: 'Plumbing & Sanitary',
    tiles: 'Tiles & Flooring',
    finance: 'Finance Requirements',
    business_collaboration: 'Business Collaboration / Partner Search',
    any_business: 'Any Business Category',
    payment_follow_up: 'Payment Follow-up',
    angad_follow_up: 'ANGAD Business Follow-up',
    mydigi_site: 'MYDIGI SITE',
    home_maintenance: 'Home Maintenance Management'
  };
  const ADMIN_WHATSAPP = '917894531187';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const localDateKey = value => {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return 'Unknown date';
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
  };
  const prettyDate = key => {
    if (key === 'Unknown date') return key;
    const [y,m,d] = key.split('-').map(Number);
    return new Date(y,m-1,d).toLocaleDateString(undefined,{day:'2-digit',month:'long',year:'numeric'});
  };
  const signals = /\b(required|requirement|required|need|needed|looking for|want|wanted|enquiry|inquiry|quotation|quote|purchase|buy|supplier|dealer|contractor|service|work|project|repair|renovation|modular kitchen|plywood|interior|tiles|carpenter|plumber|electrician|finance|loan|partner|collaboration)\b/i;

  function parseCommand(raw) {
    let value = String(raw || '').trim().replace(/\s+/g, ' ');
    const pinMatch = value.match(/\b\d{6}\b/);
    const pin = pinMatch ? pinMatch[0] : '';
    if (pin) value = value.replace(pin, ' ').replace(/\s+/g, ' ').trim();

    // Split city/place from requirement at the first clear requirement/category phrase.
    const match = signals.exec(value);
    let location = value;
    let requirement = '';
    if (match && match.index > 0) {
      location = value.slice(0, match.index).trim();
      requirement = value.slice(match.index).trim();
    } else if (match && match.index === 0) {
      location = '';
      requirement = value;
    }
    return { location, pin_code: pin, requirement, original: raw };
  }

  function init(ctx) {
    const root = ctx.root;
    if (!root || !ctx.db || !ctx.companyId || !ctx.user) return;
    let lastRunId = '', lastCount = 0, lastService = '', lastLocation = '';
    let searching = false, requesting = false;

    root.innerHTML = `
      <section class="panel" data-mydigi-search-v14>
        <div class="topline">
          <div><div class="eyebrow">MYDIGI · UNIVERSAL DISCOVERY</div>
            <h2>Search Business Opportunities</h2>
            <div class="small">${esc(ctx.companyName || 'Your company')}</div>
          </div>
          <button type="button" data-back>Back</button>
        </div>
        <p class="small">Enter a city, place, village or PIN with the requirement. Example: Bhubaneswar modular kitchen required.</p>
        <form data-search-form>
          <label>Search command
            <input name="command" required maxlength="220" placeholder="e.g. Bhubaneswar modular kitchen required">
          </label>
          <div class="grid2">
            <label>Category
              <select name="category" required>
                ${Object.entries(CATEGORIES).map(([k,v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('')}
              </select>
            </label>
            <label>Search type
              <select name="discovery_type">
                <option value="both">Customer requirements + projects</option>
                <option value="genuine">Customer requirements</option>
                <option value="project">Projects / business activity</option>
              </select>
            </label>
          </div>
          <div class="actions"><button type="submit" data-search-button>Search</button></div>
        </form>
        <div class="notice" data-search-status role="status">Enter a search command to begin.</div>
        <div data-search-result hidden>
          <div class="panel" style="margin-top:12px;background:#f8fafc">
            <div class="small">Public opportunity candidates found</div>
            <div style="font-size:40px;font-weight:850;line-height:1.15;color:#142b49" data-count>0</div>
            <div class="small" data-quality></div>
          </div>
          <p class="small">These are unverified public-source candidates, not confirmed customers. Provider failures must be shown as incomplete searches, never as zero results.</p>
          <div class="actions"><button type="button" data-request disabled>Request detailed report</button></div>
          <div class="small" data-request-status aria-live="polite"></div>
        </div>
        <section style="margin-top:20px" data-history-section>
          <div class="topline"><h3>Search History</h3><button type="button" data-refresh-history>Refresh</button></div>
          <div class="small">Every completed search is grouped by date. Open a date to see its searches and individual result counts.</div>
          <div data-history aria-live="polite"><div class="small">Loading search history…</div></div>
        </section>
      </section>`;

    const $ = s => root.querySelector(s);
    $('[data-back]').addEventListener('click', () => ctx.back && ctx.back());
    $('[data-refresh-history]').addEventListener('click', loadHistory);
    const form = $('[data-search-form]');
    const status = $('[data-search-status]');
    const searchButton = $('[data-search-button]');
    const result = $('[data-search-result]');
    const countNode = $('[data-count]');
    const qualityNode = $('[data-quality]');
    const requestButton = $('[data-request]');
    const requestStatus = $('[data-request-status]');

    async function invoke(body) {
      const {data,error} = await ctx.db.functions.invoke('lead-generation-agent',{body});
      if (error) throw new Error(error.message || 'Request failed.');
      if (!data) throw new Error('No response received.');
      return data;
    }

    async function loadHistory() {
      const box = $('[data-history]');
      box.innerHTML = '<div class="small">Loading search history…</div>';
      try {
        const data = await invoke({action:'history',company_id:ctx.companyId});
        if (data.success !== true) throw new Error(data.error || 'Could not load history.');
        const rows = Array.isArray(data.history) ? data.history : [];
        if (!rows.length) {
          box.innerHTML = '<div class="small">No completed searches recorded yet.</div>';
          return;
        }
        const groups = new Map();
        rows.forEach(row => {
          const key = localDateKey(row.created_at);
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(row);
        });
        box.innerHTML = Array.from(groups.entries()).sort((a,b) => b[0].localeCompare(a[0])).map(([date,items]) => `
          <details class="panel" style="margin-top:9px">
            <summary style="cursor:pointer;font-weight:750">
              ${esc(prettyDate(date))}
              <span style="float:right">${items.length} search${items.length===1?'':'es'}</span>
            </summary>
            <div style="margin-top:12px">
              ${items.map(row => {
                let meta = {};
                try { meta = typeof row.search_query === 'string' ? JSON.parse(row.search_query) : (row.search_query || {}); } catch (_) {}
                const category = CATEGORIES[row.service_interest] || row.service_interest || 'Search';
                const location = row.location || meta.city || 'Location not recorded';
                const pin = row.pin_code || meta.pin_code;
                const type = row.discovery_type || meta.discovery_type || 'both';
                const time = row.created_at ? new Date(row.created_at).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : '';
                const count = Number(row.result_count || 0);
                return `<div style="border-top:1px solid #ddd;padding:10px 0">
                  <div style="font-weight:700">${esc(location)}${pin ? ' · PIN '+esc(pin) : ''}</div>
                  <div class="small">${esc(category)} · ${esc(type)} · ${esc(time)}</div>
                  <div style="font-weight:750;margin-top:4px">${count} result${count===1?'':'s'} found</div>
                </div>`;
              }).join('')}
            </div>
          </details>`).join('');
      } catch (err) {
        box.innerHTML = `<div class="notice">Search history could not be loaded: ${esc(err.message || err)}</div>`;
      }
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (searching) return;
      const fd = new FormData(form);
      const parsed = parseCommand(fd.get('command'));
      const category = String(fd.get('category') || '');
      const discoveryType = String(fd.get('discovery_type') || 'both');
      if (!parsed.location) {
        status.textContent = 'Please enter the city, place or village first, followed by the requirement. Example: Bhubaneswar modular kitchen required.';
        return;
      }
      searching = true;
      lastRunId = ''; lastCount = 0;
      result.hidden = true; requestStatus.textContent = '';
      searchButton.disabled = true; searchButton.textContent = 'Searching…';
      status.textContent = 'Searching public sources. The system will report provider failures separately from genuine zero matches.';
      try {
        const focus = [parsed.requirement, parsed.original].filter(Boolean).join(' | ').slice(0,180);
        const data = await invoke({
          action:'discover', company_id:ctx.companyId,
          service_interest:category, location:parsed.location,
          pin_code:parsed.pin_code, focus, discovery_type:discoveryType, limit:15
        });
        if (data.success !== true) throw new Error(data.error || 'Search could not be completed.');
        lastRunId = data.discovery_run_id || '';
        lastCount = Number(data.count) || 0;
        lastService = category; lastLocation = parsed.location;
        countNode.textContent = String(lastCount);
        qualityNode.textContent = data.search_quality === 'partial'
          ? 'Partial search: one or more provider queries failed. Results may be incomplete.'
          : (data.search_quality === 'complete' ? 'All provider queries completed; candidates remain unverified.' : 'Search status not supplied by backend.');
        result.hidden = false;
        requestButton.disabled = !lastRunId || lastCount < 1;
        status.textContent = lastCount
          ? 'Search saved to your history.'
          : 'Search completed with zero qualifying candidates. Check the search status before interpreting this as no demand.';
        await loadHistory();
      } catch (err) {
        status.textContent = 'Search failed and was not counted as a successful zero-result search: ' + (err.message || err);
        result.hidden = true;
      } finally {
        searching = false; searchButton.disabled = false; searchButton.textContent = 'Search';
      }
    });

    requestButton.addEventListener('click', async () => {
      if (requesting || !lastRunId || lastCount < 1) return;
      requesting = true; requestButton.disabled = true; requestButton.textContent = 'Submitting…';
      const tab = window.open('about:blank','_blank');
      try {
        const data = await invoke({action:'request_report',discovery_run_id:lastRunId});
        if (data.success !== true) throw new Error(data.error || 'Request failed.');
        const message = [
          'MYDIGI Lead Discovery Report Request',
          'Company: '+(ctx.companyName || 'MYDIGI customer'),
          'Category: '+(CATEGORIES[lastService] || lastService),
          'Location: '+lastLocation,
          'Matching public candidates: '+lastCount,
          'Please review the source details.'
        ].join('\n');
        if (tab) tab.location.href = 'https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent(message);
        requestStatus.textContent = 'Report request recorded. WhatsApp notification opened where pop-ups are allowed.';
        requestButton.textContent = 'Request submitted';
      } catch (err) {
        if (tab) tab.close();
        requestStatus.textContent = 'Request failed: '+(err.message || err);
        requestButton.disabled = false; requestButton.textContent = 'Request detailed report';
      } finally { requesting = false; }
    });

    loadHistory();
  }

  window.MYDIGILeadGeneration.init = init;
  window.MYDIGILeadGeneration.__discoveryWrapped = true;
})();
