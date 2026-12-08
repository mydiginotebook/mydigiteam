
/*
  MYDIGI Payment Follow-up - Free Reminder add-on
  No paid AI API required.
*/
(() => {
  'use strict';

  if (typeof db === 'undefined' || typeof $ === 'undefined' ||
      typeof loadCustomerCases !== 'function') {
    console.error('MYDIGI reminder add-on: main app not found.');
    return;
  }

  const originalLoadCustomerCases = loadCustomerCases;

  function make(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function getValue(record, keys) {
    for (const key of keys) {
      if (record[key] !== undefined && record[key] !== null &&
          String(record[key]).trim() !== '') {
        return String(record[key]).trim();
      }
    }
    return '';
  }

  function makeReminder(record, tone) {
    const name = getValue(record, [
      'debtor_name', 'payer_name', 'customer_name', 'debtor'
    ]) || 'Customer';

    const invoice = getValue(record, [
      'invoice_reference', 'invoice_number', 'invoice_ref'
    ]);

    const amount = getValue(record, [
      'amount_due', 'amount', 'pending_amount'
    ]);

    const dueDate = getValue(record, [
      'due_date', 'payment_due_date'
    ]);

    const caseNumber = getValue(record, ['case_number']);

    const details = [
      invoice ? 'Invoice: ' + invoice : '',
      amount ? 'Amount due: ₹' + amount : '',
      dueDate ? 'Due date: ' + dueDate : '',
      caseNumber ? 'Reference: ' + caseNumber : ''
    ].filter(Boolean).join('\n');

    if (tone === 'firm') {
      return `Dear ${name},

Our records indicate that the payment below is still pending.

${details}

We request you to arrange the payment at the earliest and share the payment confirmation once completed.

If you have already made the payment, kindly share the details so we can update our records.

Regards,
Accounts Team`;
    }

    return `Dear ${name},

This is a gentle reminder regarding the pending payment.

${details}

Kindly let us know when we can expect the payment. If the payment has already been made, please share the confirmation so we can update our records.

Thank you for your cooperation.

Regards,
Accounts Team`;
  }

  async function attachReminderPanels() {
    const companyId = $('company').value;
    const host = $('customerCases');

    if (!companyId || !host) return;

    const { data: rows, error } = await db
      .from('payment_followup_cases')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('MYDIGI reminder add-on:', error.message);
      return;
    }

    const cards = host.querySelectorAll('.case');

    (rows || []).slice(0, cards.length).forEach((record, index) => {
      const card = cards[index];

      if (!card || card.querySelector('.mydigi-ai-reminder')) return;

      const panel = make('section', 'mydigi-ai-reminder');
      panel.style.cssText =
        'margin-top:16px;padding:13px;border:1px solid #dbe4f0;border-radius:10px;background:#f8faff;';

      const heading = make('h4', '', 'Payment Reminder');
      heading.style.cssText =
        'margin:0 0 5px;font-size:15px;color:#142b49;';
      panel.appendChild(heading);

      const help = make('p', 'muted',
        'Create a free editable payment reminder. Review it before sharing.');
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

      const generate = make('button', '', 'Generate reminder');
      generate.type = 'button';
      generate.style.marginTop = '10px';
      panel.appendChild(generate);

      const draftLabel = make('label', '', 'Editable reminder draft');
      draftLabel.style.marginTop = '12px';
      panel.appendChild(draftLabel);

      const draft = make('textarea');
      draft.rows = 8;
      draft.placeholder = 'Your reminder will appear here...';
      draft.style.cssText =
        'width:100%;padding:10px;border:1px solid #d5dce7;border-radius:8px;resize:vertical;';
      panel.appendChild(draft);

      const message = make('div', 'notice hidden');
      message.setAttribute('role', 'status');
      panel.appendChild(message);

      // Copy Reminder button
      const copyButton = make('button', '', 'Copy Reminder');
      copyButton.type = 'button';
      copyButton.style.cssText =
        'margin-top:10px;margin-right:8px;padding:10px 14px;';
      panel.appendChild(copyButton);

      copyButton.addEventListener('click', async () => {
        if (!draft.value.trim()) {
          message.className = 'notice error';
          message.textContent = 'Generate a reminder first.';
          return;
        }

        try {
          await navigator.clipboard.writeText(draft.value);
          message.className = 'notice success';
          message.textContent = 'Reminder copied successfully.';
        } catch (err) {
          message.className = 'notice error';
          message.textContent =
            'Copy unavailable. Please select and copy the message manually.';
        }
      });

      // WhatsApp button
      const whatsappButton = make('button', '', 'Share on WhatsApp');
      whatsappButton.type = 'button';
      whatsappButton.style.cssText =
        'margin-top:10px;margin-right:8px;padding:10px 14px;background:#16834a;color:white;';
      panel.appendChild(whatsappButton);

      // SMS button
      const smsButton = make('button', '', 'Send SMS');
      smsButton.type = 'button';
      smsButton.style.cssText =
        'margin-top:10px;padding:10px 14px;background:#2463a5;color:white;';
      panel.appendChild(smsButton);
      copyButton.style.display = 'inline-block';
whatsappButton.style.display = 'inline-block';
smsButton.style.display = 'inline-block';
      // Read debtor's phone number from the case record
      function getDebtorPhone() {
        return getValue(record, [
          'debtor_phone',
          'contact_phone',
          'phone',
          'mobile',
          'mobile_number'
        ]).replace(/\D/g, '');
      }

      // WhatsApp sharing
      whatsappButton.addEventListener('click', () => {
        if (!draft.value.trim()) {
          message.className = 'notice error';
          message.textContent = 'Generate a reminder first.';
          return;
        }

        const phone = getDebtorPhone();

        if (!phone) {
          message.className = 'notice error';
          message.textContent = 'No debtor mobile number found.';
          return;
        }

        const number =
          phone.length === 10 ? '91' + phone :
          phone.length === 11 && phone.startsWith('0')
            ? '91' + phone.slice(1)
            : phone;

        const url = 'https://wa.me/' + number +
          '?text=' + encodeURIComponent(draft.value);

        window.open(url, '_blank');
      });

      // SMS sharing
      smsButton.addEventListener('click', () => {
        if (!draft.value.trim()) {
          message.className = 'notice error';
          message.textContent = 'Generate a reminder first.';
          return;
        }

        const phone = getDebtorPhone();

        if (!phone) {
          message.className = 'notice error';
          message.textContent = 'No debtor mobile number found.';
          return;
        }

        const number =
          phone.length === 10 ? '+91' + phone :
          phone.length === 11 && phone.startsWith('0')
            ? '+91' + phone.slice(1)
            : '+' + phone;

        window.location.href =
          'sms:' + number + '?body=' + encodeURIComponent(draft.value);
      });

      // Generate reminder
      generate.addEventListener('click', () => {
        draft.value = makeReminder(record, tone.value);
        message.className = 'notice success';
        message.textContent =
          'Reminder created. Please review and edit it before sharing. No message has been sent.';
      });

      card.appendChild(panel);
    });
  }

  // Connect reminder panels with the existing customer case loader
  loadCustomerCases = async function () {
    await originalLoadCustomerCases();
    await attachReminderPanels();
  };
})();

