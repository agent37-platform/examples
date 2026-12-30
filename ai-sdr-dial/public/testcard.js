// The "Text to test your line" card, shared by setup and the dashboard. It shows the
// business's own Dial number, a QR code that opens Messages with a first text drafted, and an
// sms: link for phones.

export function formatPhone(e164) {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164 || '');
  return match ? `+1 (${match[1]}) ${match[2]}-${match[3]}` : e164 || '';
}

const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function renderTestCard(container, me) {
  const connect = me.connect;
  if (!connect) {
    container.innerHTML = '<p class="muted">The number appears once setup finishes.</p>';
    return;
  }
  container.innerHTML = `
    <p class="muted">Text to test your line:</p>
    <div class="qr-card">
      <img src="${escapeHtml(connect.qr)}" alt="QR code that opens Messages to ${escapeHtml(connect.number)}" />
      <div>
        <div class="big-number">${escapeHtml(formatPhone(connect.number))}</div>
        <p>Scan with a phone camera. Messages opens with the number and a first text ready.</p>
        <div class="mobile-only"><a class="button primary" href="${escapeHtml(connect.smsLink)}">Open Messages</a></div>
      </div>
    </div>
    <p class="muted" style="margin-top: 12px">Anyone who texts this number becomes a lead and gets an answer from ${escapeHtml(me.businessName)}. Calls to it are answered by Dial's AI voice, and the agent follows up by text from the transcript.</p>`;
}
