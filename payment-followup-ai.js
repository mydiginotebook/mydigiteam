/*
  MYDIGI Payment Follow-up - Customer AI Reminder add-on
  Load this file AFTER the existing payment-followup.html inline application script.
  It adds a reminder panel to each customer case and calls the secured
  Supabase Edge Function: mydigi-ai-agent.
*/
(() => {
  'use strict';

  // The existing page defines these as top-level bindings in its main script.
  if (typeof db === 'undefined' || typeof $ === 'undefined' ||
      typeof loadCustomerCases !== 'function') {
    console.error('MYDIGI AI add-on: the main Payment Follow-up app was not found.');
    return;
  }

  const originalLoadCustomerCases = loadCustomerCases;

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  async function attachReminderPanels() {
    const companyId = $('company').value;
    const host = $('customerCases');
    if (!companyId || !host) return;

    // Match the same company and ordering used by the customer case list.
    const { data: rows, error } = await db
      .from('payment_followup_cases')
      .select('id,case_number')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('MYDIGI AI add-on: could not load case IDs:', error.message);
      return;
    }

    const cards = host.querySelectorAll('.case');
    (rows || []).slice(0, cards.length).forEach((record, index) => {
      const card = cards[index];
      if (!card || card.querySelector('.mydigi-ai-reminder')) return;

      const panel = make('section', 'mydigi-ai-reminder');
      panel.style.cssText =
        'margin-top:16px;padding:13px;border:1px solid #dbe4f0;border-radius:10px;background:#f8faff;';

      const heading = make('h4', '', 'AI Payment Reminder');
      heading.style.cssText = 'margin:0 0 5px;font-size:15px;color:#142b49;';
      panel.appendChild(heading);

      const help = make('p', 'muted',
        'Generate an editable reminder for this payment case. Review it before sharing.');
      help.style.margin = '0 0 8px';
      panel.appendChild(help);

      const toneLabel = make('label', '', 'Reminder tone');
      panel.appendChild(toneLabel);

      const tone = make('select');
      tone.style.cssText =
        'width:100%;padding:10px;border:1px solid #d5dce7;border-radius:8px;background:#fff;';
      [['gentle', 'Gentle'], ['firm', 'Firm']].forEach(([value, label]) => {
        const option = make('option', '', label);
        option.value = value;
        tone.appendChild(option);
      });
      panel.appendChild(tone);

      const generate = make('button', '', 'Generate with AI');
      generate.type = 'button';
      generate.style.marginTop = '10px';
      panel.appendChild(generate);

      const draftLabel = make('label', '', 'Editable reminder draft');
      draftLabel.style.marginTop = '12px';
      panel.appendChild(draftLabel);

      const draft = make('textarea');
      draft.rows = 5;
      draft.placeholder = 'Your AI-generated reminder will appear here…';
      draft.style.cssText =
        'width:100%;padding:10px;border:1px solid #d5dce7;border-radius:8px;resize:vertical;';
      panel.appendChild(draft);

      const message = make('div', 'notice hidden');
      message.setAttribute('role', 'status');
      panel.appendChild(message);

      generate.addEventListener('click', async () => {
        generate.disabled = true;
        generate.textContent = 'Generating…';
        message.className = 'notice';
        message.textContent = 'Preparing your reminder…';

        try {
          const { data, error: invokeError } = await db.functions.invoke(
            'mydigi-ai-agent',
            { body: { case_id: record.id, tone: tone.value } }
          );

          if (invokeError) throw invokeError;

          const generated =
            data?.draft ||
            data?.reminder ||
            data?.message ||
            data?.output;

          if (typeof generated !== 'string' || !generated.trim()) {
            throw new Error('The AI service returned no reminder text. Please try again.');
          }

          draft.value = generated.trim();
          message.className = 'notice success';
          message.textContent =
            'Reminder generated. Please review and edit it before sharing. No message has been sent.';
        } catch (err) {
          message.className = 'notice error';
          message.textContent =
            'AI reminder unavailable: ' + (err?.message || 'Please try again later.');
        } finally {
          generate.disabled = false;
          generate.textContent = 'Generate with AI';
        }
      });

      card.appendChild(panel);
    });
  }

  // Keep the existing case loading, progress timeline, and evidence display.
  loadCustomerCases = async function () {
    await originalLoadCustomerCases();
    await attachReminderPanels();
  };
})();
