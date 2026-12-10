/* MYDIGI Lead Discovery add-on
 * Loads after lead-generation-workspace.js and preserves the existing enquiry pipeline.
 * Searches public, indexed pages for expressed requests; never treats directories as leads.
 */
(function () {
  'use strict';
  if (!window.MYDIGILeadGeneration || window.MYDIGILeadGeneration.__discoveryWrapped) return;
  const originalInit = window.MYDIGILeadGeneration.init;
  const SERVICES = {
    payment_follow_up: 'Payment Follow-up',
    angad_follow_up: 'ANGAD Business Follow-up',
    mydigi_site: 'MYDIGI SITE',
    home_maintenance: 'Home Maintenance Management (3-week pilot)'
  };
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const cleanPhone = v => String(v || '').replace(/[^0-9+]/g, '').slice(0, 24);

  function mount(ctx) {
    const root = ctx.root;
    if (!root || root.querySelector('[data-mydigi-discovery]')) return;
    const existingForm = root.querySelector('form[data-add]');
    const host = document.createElement('section');
    host.className = 'panel';
    host.setAttribute('data-mydigi-discovery', '1');
    host.innerHTML = `
      <div class="eyebrow">AI-ASSISTED PUBLIC ENQUIRY SEARCH</div>
      <h3>Discover Leads</h3>
      <p class="small">Choose a MYDIGI service. Search public pages for people or businesses who have openly expressed a relevant need. Review the source before saving anyone.</p>
      <form data-discover-form>
        <div class="grid2">
          <label>MYDIGI service<select name="service">${Object.entries(SERVICES).map(([k,v])=>`<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
          <label>City / target location<input name="location" maxlength="100" placeholder="e.g. Bhubaneswar"></label>
        </div>
        <label>Extra search focus (optional)<input name="focus" maxlength="160" placeholder="e.g. kitchen wardrobe, overdue invoices, site progress"></label>
        <div class="actions"><button type="submit" data-search-button>Discover Leads</button></div>
      </form>
      <div class="notice" data-discovery-status role="status"></div>
      <div data-discovery-results></div>
      <p class="small">Important: these are public-page candidates, not verified customers. Google/other search engines cannot identify anonymous searchers. Save only a genuine enquiry after checking its source. Contact permission remains unconfirmed until you verify it.</p>`;
    if (existingForm && existingForm.closest('.panel')) existingForm.closest('.panel').before(host);
    else root.prepend(host);

    const form = host.querySelector('[data-discover-form]');
    const status = host.querySelector('[data-discovery-status]');
    const resultsBox = host.querySelector('[data-discovery-results]');
    form.addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(form);
      const service = String(fd.get('service') || '');
      const location = String(fd.get('location') || '').trim();
      const focus = String(fd.get('focus') || '').trim();
      const button = host.querySelector('[data-search-button]');
      button.disabled = true;
      button.textContent = 'Searching public enquiries…';
      status.textContent = 'Searching for publicly expressed customer needs. This may take a moment.';
      resultsBox.innerHTML = '';
      try {
        const { data, error } = await ctx.db.functions.invoke('lead-generation-agent', {
          body: { action: 'discover', company_id: ctx.companyId, service_interest: service, location, focus, limit: 12 }
        });
        if (error) throw new Error(error.message || 'Search request failed');
        if (!data || data.success !== true) throw new Error(data?.error || 'No search results returned');
        const items = Array.isArray(data.results) ? data.results : [];
        status.textContent = items.length ? `${items.length} public enquiry candidates found. Check each source before saving.` : 'No matching public enquiry posts were found. Try a nearby location or a different search focus.';
        resultsBox.innerHTML = items.map((item, i) => `
          <article class="record" data-candidate="${i}">
            <div class="topline"><strong>${esc(item.title || 'Public enquiry post')}</strong><span class="pill">Unverified</span></div>
            <p class="small">${esc(item.description || '')}</p>
            <div class="meta">Source: ${esc(item.domain || 'Public webpage')} · Date: ${esc(item.date || 'Not shown')}${item.location ? ' · Location: '+esc(item.location) : ''}</div>
            <p><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Open original source</a></p>
            ${item.public_phone ? `<div class="small">Public number shown in search snippet: ${esc(item.public_phone)}</div>` : ''}
            <label>Actual customer's name (verify from source) *<input data-customer-name maxlength="120" placeholder="Enter the person's/business contact name"></label>
            <label>Phone (only if publicly provided and relevant)<input data-customer-phone maxlength="30" value="${esc(item.public_phone || '')}" inputmode="tel"></label>
            <label><input type="checkbox" data-confirm-genuine> I checked the source: this is a genuine expressed enquiry, not a directory listing.</label>
            <div class="actions"><button type="button" data-save-candidate="${i}" disabled>Save to my collection</button></div>
            <div class="small" data-save-status></div>
          </article>`).join('');
        items.forEach((item, i) => {
          const card = resultsBox.querySelector(`[data-candidate="${i}"]`);
          const check = card.querySelector('[data-confirm-genuine]');
          const name = card.querySelector('[data-customer-name]');
          const save = card.querySelector('[data-save-candidate]');
          const sync = () => { save.disabled = !(check.checked && name.value.trim()); };
          check.addEventListener('change', sync);
          name.addEventListener('input', sync);
          save.addEventListener('click', async () => {
            save.disabled = true;
            save.textContent = 'Saving…';
            const customerName = name.value.trim();
            const phone = cleanPhone(card.querySelector('[data-customer-phone]').value);
            const need = `${item.title || ''}. ${item.description || ''}`.trim().slice(0, 1200);
            const row = {
              company_id: ctx.companyId,
              created_by: ctx.user.id,
              assigned_to: ctx.user.id,
              full_name: customerName,
              business_name: null,
              city: location || null,
              phone: phone || null,
              need_summary: need || 'See original public enquiry source',
              source: 'manual',
              service_interest: service,
              lead_temperature: 'warm',
              stage: 'new',
              permission_status: 'unknown',
              message_touches: 0,
              next_follow_up: null,
              notes: 'Public source candidate. Verify enquiry and contact permission before outreach. Original source: ' + item.url,
              extra_data: {
                record_type: 'public_enquiry_candidate',
                discovery_source: 'public_web_search',
                source_url: item.url,
                source_title: item.title || null,
                source_domain: item.domain || null,
                source_date: item.date || null,
                source_snippet: item.description || null,
                customer_permission_status: 'unknown',
                captured_by_user_id: ctx.user.id,
                source_verified_by_user: true
              }
            };
            const { data: saved, error: saveError } = await ctx.db.from('lead_generation_leads').insert(row).select().single();
            const label = card.querySelector('[data-save-status]');
            if (saveError) {
              label.textContent = 'Could not save: ' + saveError.message;
              save.disabled = false;
              save.textContent = 'Try saving again';
              return;
            }
            await ctx.db.from('lead_generation_events').insert({
              company_id: ctx.companyId, lead_id: saved.id, created_by: ctx.user.id,
              event_type: 'lead_discovered', summary: 'Public enquiry candidate saved after source review',
              payload: { source_url: item.url, service_interest: service, permission_status: 'unknown' }
            });
            label.textContent = 'Saved to your MYDIGI collection. Contact permission is still unconfirmed.';
            save.textContent = 'Saved';
          });
        });
      } catch (err) {
        status.textContent = 'Discovery could not run: ' + (err?.message || String(err));
      } finally {
        button.disabled = false;
        button.textContent = 'Discover Leads';
      }
    });
  }

  window.MYDIGILeadGeneration.init = function (ctx) {
    originalInit(ctx);
    const observer = new MutationObserver(() => {
      if (ctx.root && ctx.root.querySelector('form[data-add]') && !ctx.root.querySelector('[data-mydigi-discovery]')) mount(ctx);
    });
    observer.observe(ctx.root, { childList: true, subtree: true });
    if (ctx.root.querySelector('form[data-add]')) mount(ctx);
  };
  window.MYDIGILeadGeneration.__discoveryWrapped = true;
})();
