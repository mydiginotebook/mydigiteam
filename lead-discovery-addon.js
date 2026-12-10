/* MYDIGI Lead Discovery — Customer Level 1
 * Replaces the old expanded customer-facing candidate/CRM display with a compact
 * discovery-first view. Existing saved lead records and the original workspace
 * source file are preserved; this file does not delete or migrate customer data.
 */
(function () {
  'use strict';
  if (!window.MYDIGILeadGeneration) return;

  const SERVICES = {
    payment_follow_up: 'Payment Follow-up',
    angad_follow_up: 'ANGAD Business Follow-up',
    mydigi_site: 'MYDIGI SITE',
    home_maintenance: 'Home Maintenance Management (3-week pilot)'
  };
  const ADMIN_WHATSAPP = '917894531187'; // Existing MYDIGI public WhatsApp contact.
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c =>
    ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function init(ctx) {
    const root = ctx.root;
    if (!root || !ctx.db || !ctx.companyId || !ctx.user) return;
    let lastRunId = '';
    let lastCount = 0;
    let searching = false;
    let requesting = false;

    root.innerHTML = `
      <section class="panel" data-discovery-level-one>
        <div class="topline">
          <div>
            <div class="eyebrow">MYDIGI APP · LEAD DISCOVERY</div>
            <h2>Discover Genuine Enquiries</h2>
            <div class="small">${esc(ctx.companyName || 'Your company')}</div>
          </div>
          <button type="button" data-back>Back</button>
        </div>
        <p class="small">Choose a service and location. MYDIGI searches public sources for expressed customer requirements. Only the matching count is shown here; the detailed report remains with MYDIGI Admin.</p>
        <form data-discover-form>
          <div class="grid2">
            <label>MYDIGI service
              <select name="service_interest" required>
                ${Object.entries(SERVICES).map(([k,v]) => `<option value="${k}">${esc(v)}</option>`).join('')}
              </select>
            </label>
            <label>City / location
              <input name="location" required maxlength="100" placeholder="e.g. Bhubaneswar">
            </label>
          </div>
          <label>Specific requirement (optional)
            <input name="focus" maxlength="160" placeholder="e.g. kitchen repair, overdue invoices">
          </label>
          <div class="actions"><button type="submit" data-discover-button>Discover Leads</button></div>
        </form>
        <div class="notice" data-discovery-status role="status">Select your service and location to begin discovery.</div>
        <div data-discovery-result hidden>
          <div class="panel" style="margin-top:14px;background:#f8fafc">
            <div class="small">Potential enquiry matches</div>
            <div style="font-size:42px;font-weight:850;line-height:1.15;color:#142b49" data-result-count>0</div>
            <div class="small" data-result-label>Matching public enquiry candidates</div>
          </div>
          <p class="small">Customer view is limited to the count. MYDIGI Admin reviews the source details and prepares the full report. Search candidates are not confirmed customers until their original source is checked.</p>
          <div class="actions">
            <button type="button" data-request-button disabled>Request Details on WhatsApp</button>
          </div>
          <div class="small" data-request-status aria-live="polite"></div>
        </div>
        <div class="small" style="margin-top:14px">Privacy: anonymous searchers are not identified. Contact details are included in an Admin report only when publicly available and appropriate to share.</div>
      </section>`;

    root.querySelector('[data-back]')?.addEventListener('click', () => ctx.back && ctx.back());

    const form = root.querySelector('[data-discover-form]');
    const status = root.querySelector('[data-discovery-status]');
    const resultPanel = root.querySelector('[data-discovery-result]');
    const countNode = root.querySelector('[data-result-count]');
    const resultLabel = root.querySelector('[data-result-label]');
    const discoverButton = root.querySelector('[data-discover-button]');
    const requestButton = root.querySelector('[data-request-button]');
    const requestStatus = root.querySelector('[data-request-status]');

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (searching) return;
      const fd = new FormData(form);
      const service = String(fd.get('service_interest') || '');
      const location = String(fd.get('location') || '').trim();
      const focus = String(fd.get('focus') || '').trim();
      if (!location) { status.textContent = 'Please enter a city or location.'; return; }

      searching = true;
      lastRunId = '';
      lastCount = 0;
      resultPanel.hidden = true;
      requestStatus.textContent = '';
      discoverButton.disabled = true;
      discoverButton.textContent = 'Searching…';
      status.textContent = 'Searching public sources for expressed customer requirements.';

      try {
        const { data, error } = await ctx.db.functions.invoke('lead-generation-agent', {
          body: {
            action: 'discover',
            company_id: ctx.companyId,
            service_interest: service,
            location,
            focus,
            limit: 15
          }
        });
        if (error) throw new Error(error.message || 'Discovery request failed.');
        if (!data || data.success !== true) throw new Error(data?.error || 'No discovery response received.');

        lastRunId = data.discovery_run_id || '';
        lastCount = Number(data.count) || 0;
        countNode.textContent = String(lastCount);
        resultLabel.textContent = lastCount === 1 ? 'Potential enquiry match' : 'Potential enquiry matches';
        resultPanel.hidden = false;
        requestButton.disabled = !lastRunId || lastCount < 1;
        status.textContent = lastCount
          ? 'Discovery completed. The full source-linked results are securely held for Admin review.'
          : 'Discovery completed. No qualifying public enquiry matches were found for this search. Try another location or requirement.';
      } catch (err) {
        status.textContent = 'Discovery could not be completed: ' + (err?.message || String(err));
      } finally {
        searching = false;
        discoverButton.disabled = false;
        discoverButton.textContent = 'Discover Leads';
      }
    });

    requestButton.addEventListener('click', async () => {
      if (requesting || !lastRunId || lastCount < 1) return;
      requesting = true;
      requestButton.disabled = true;
      requestButton.textContent = 'Submitting request…';
      requestStatus.textContent = 'Sending your report request to MYDIGI Admin…';
      const waTab = window.open('about:blank', '_blank');
      try {
        const { data, error } = await ctx.db.functions.invoke('lead-generation-agent', {
          body: { action: 'request_report', discovery_run_id: lastRunId }
        });
        if (error) throw new Error(error.message || 'Request could not be submitted.');
        if (!data || data.success !== true) throw new Error(data?.error || 'Request could not be submitted.');

        const service = form.elements.service_interest.value;
        const location = form.elements.location.value.trim();
        const message = [
          'MYDIGI Lead Discovery Report Request',
          'Request ID: ' + (data.request_id || 'submitted'),
          'Company: ' + (ctx.companyName || 'MYDIGI customer'),
          'Service: ' + (SERVICES[service] || service),
          'Location: ' + location,
          'Matching enquiry count: ' + lastCount,
          'Please review and share the detailed report.'
        ].join('\n');
        requestStatus.textContent = 'Request recorded in the Admin Panel. Opening WhatsApp to notify MYDIGI Admin…';
        const waUrl = 'https://wa.me/' + ADMIN_WHATSAPP + '?text=' + encodeURIComponent(message);
        if (waTab) {
          waTab.location.href = waUrl;
        } else {
          requestStatus.textContent = 'Request recorded in the Admin Panel. Please allow pop-ups to open WhatsApp and send the notification.';
        }
        requestButton.textContent = 'Request Submitted';
      } catch (err) {
        if (waTab) waTab.close();
        requestStatus.textContent = 'Request failed: ' + (err?.message || String(err));
        requestButton.disabled = false;
        requestButton.textContent = 'Request Details on WhatsApp';
      } finally {
        requesting = false;
      }
    });
  }

  window.MYDIGILeadGeneration.init = init;
  window.MYDIGILeadGeneration.__discoveryWrapped = true;
})();
