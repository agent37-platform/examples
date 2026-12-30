// The dashboard: customers and their threads, scheduled check-ins, the test card, settings.
import { formatPhone, renderTestCard } from '/testcard.js';

const $ = (id) => document.getElementById(id);
const escapeHtml = (text) => String(text ?? '').replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

async function api(path, init = {}) {
  const res = await fetch(`/api${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  const body = await res.json().catch(() => null);
  if (res.status === 401) {
    location.href = '/start';
    throw new Error('Not signed in.');
  }
  if (!res.ok) throw new Error(body?.error?.message || `HTTP ${res.status}`);
  return body;
}

let me = null;

const VIEWS = {
  customers: ['Customers', 'Customers added by the CRM or the dashboard, and people who texted the number.'],
  checkins: ['Check-ins', 'Health and renewal check-ins scheduled for each customer.'],
  test: ['Test line', 'Text this number to see what a customer sees.'],
  settings: ['Settings', 'Business details, the customer token, and deleting the setup.'],
};

function showView(name) {
  if (!VIEWS[name]) name = 'customers';
  for (const pane of document.querySelectorAll('[data-pane]')) pane.classList.toggle('hidden', pane.dataset.pane !== name);
  for (const link of document.querySelectorAll('.nav a')) link.classList.toggle('on', link.dataset.view === name);
  $('view-title').textContent = VIEWS[name][0];
  $('view-sub').textContent = VIEWS[name][1];
  if (name === 'customers') loadLeads();
  if (name === 'checkins') loadFollowUps();
  if (name === 'test') renderTestCard($('test-body'), me);
}

window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

const when = (at) => (at ? new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

const STATUS = {
  healthy: 'Healthy',
  neutral: 'Neutral',
  at_risk: 'At risk',
  escalated: 'Escalated',
  opted_out: 'Opted out',
};

const STATUS_TONE = { healthy: 'positive', at_risk: 'danger', escalated: 'danger' };

async function loadLeads() {
  const { data } = await api('/customers');
  $('customers').innerHTML = data.length
    ? data
        .map((lead) => {
          const last = lead.lastMessage ? `${lead.lastMessage.direction === 'in' ? '' : 'Agent: '}${lead.lastMessage.body}` : '';
          const followUp = lead.checkinAt ? ` · ${lead.checkinKind} check-in ${when(lead.checkinAt)}` : '';
          return `<div class="row lead-row" data-phone="${escapeHtml(lead.phone)}" style="padding: 10px 0; border-top: 1px solid var(--hair); cursor: pointer; gap: 12px">
            <div style="flex: 1; min-width: 0">
              <div>${escapeHtml(lead.name || formatPhone(lead.phone))} <span class="faint">${escapeHtml(formatPhone(lead.phone))}</span></div>
              <div class="faint" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${escapeHtml(last)}</div>
            </div>
            <div class="faint" style="text-align: right"><span class="status ${escapeHtml(STATUS_TONE[lead.health] || '')}">${escapeHtml(STATUS[lead.health] || lead.health)}</span><br />${escapeHtml([lead.stage, lead.plan, lead.renewalDate ? 'renews ' + lead.renewalDate : ''].filter(Boolean).join(' · '))}${escapeHtml(followUp)}</div>
          </div>`;
        })
        .join('')
    : '<p class="muted">No customers yet. Add one above.</p>';
  for (const row of document.querySelectorAll('.lead-row')) row.addEventListener('click', () => openThread(row.dataset.phone));
}

async function openThread(phone) {
  const lead = await api(`/customers/${encodeURIComponent(phone)}`);
  $('thread').classList.remove('hidden');
  $('thread').dataset.phone = lead.phone;
  $('thread-title').textContent = `${lead.name || formatPhone(lead.phone)} · ${STATUS[lead.health] || lead.health}`;
  $('thread-messages').innerHTML = lead.messages
    .map((message) => {
      const label = message.kind === 'call' || message.kind === 'outbound_call' ? 'Call transcript' : message.kind === 'call_placed' ? 'Call' : message.kind === 'walkthrough_recap' ? 'Call recap' : message.kind === 'stop' ? 'Opt-out' : message.direction === 'in' ? 'Customer' : 'Agent';
      return `<div class="msg ${message.direction === 'in' ? 'user' : 'assistant'}" style="white-space: pre-wrap"><div class="faint" style="font-size: 11px">${label} · ${escapeHtml(when(message.at))}</div>${escapeHtml(message.body)}</div>`;
    })
    .join('');
}

$('thread-booked').addEventListener('click', async () => {
  const phone = $('thread').dataset.phone;
  if (!phone) return;
  await api(`/customers/${encodeURIComponent(phone)}/update`, { method: 'POST', body: JSON.stringify({ resolved: true }) });
  await openThread(phone);
  loadLeads();
});

$('thread-walkthrough').addEventListener('click', async () => {
  const phone = $('thread').dataset.phone;
  if (!phone) return;
  const task = prompt('What is this customer stuck on?');
  if (!task || !task.trim()) return;
  if (!confirm('Has this customer agreed to a guided walkthrough call now?')) return;
  const result = await api('/customers/' + encodeURIComponent(phone) + '/walkthrough', { method: 'POST', body: JSON.stringify({ task: task.trim(), agreed: true }) }).catch((err) => ({ placed: false, reason: err.message }));
  alert(result.placed ? 'Guided walkthrough call placed.' : 'Call not placed: ' + result.reason);
  openThread(phone);
});

$('thread-call').addEventListener('click', async () => {
  const phone = $('thread').dataset.phone;
  if (!phone) return;
  const result = await api(`/customers/${encodeURIComponent(phone)}/call`, { method: 'POST', body: JSON.stringify({}) }).catch((err) => ({ placed: false, reason: err.message }));
  alert(result.placed ? 'Call placed.' : 'Call not placed: ' + result.reason);
  openThread(phone);
});

$('leads-refresh').addEventListener('click', loadLeads);

$('lead-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('lead-error').textContent = '';
  try {
    await api('/dashboard/customers', {
      method: 'POST',
      body: JSON.stringify({ name: $('lead-name').value, phone: $('lead-phone').value, plan: $('lead-plan').value, renewalDate: $('lead-renewal').value, stage: $('lead-onboarding').checked ? 'onboarding' : 'active', consent: $('lead-consent').checked }),
    });
    $('lead-form').reset();
    setTimeout(loadLeads, 1500);
  } catch (err) {
    $('lead-error').textContent = err.message;
  }
});

async function loadFollowUps() {
  const { data } = await api('/checkins');
  $('followups').innerHTML = data.length
    ? data
        .map((cron) => `<div class="row" style="padding: 10px 0; border-top: 1px solid var(--hair); gap: 12px">
          <div style="flex: 1">
            <div>${escapeHtml(cron.customer ? cron.customer.name || formatPhone(cron.customer.phone) : cron.name || cron.id)}</div>
            <div class="faint">${cron.next_run ? `Next: ${escapeHtml(when(cron.next_run * 1000))}` : 'Not scheduled'}${cron.customer ? ` · ${cron.customer.kind} check-in` : ''}</div>
          </div>
          <button class="ghost" data-cancel="${escapeHtml(cron.id)}" type="button">Cancel</button>
        </div>`)
        .join('')
    : '<p class="muted">No check-ins scheduled.</p>';
  for (const button of document.querySelectorAll('[data-cancel]')) {
    button.addEventListener('click', async () => {
      await api(`/checkins/${button.dataset.cancel}`, { method: 'DELETE' });
      loadFollowUps();
    });
  }
}

$('followups-refresh').addEventListener('click', loadFollowUps);

// Notifications: leads ready to book, calls from people who can't be texted.
async function loadNotifications() {
  const { data } = await api('/notifications');
  const unread = data.filter((note) => !note.read).length;
  $('badge').textContent = unread;
  $('badge').classList.toggle('hidden', !unread);
  $('panel').innerHTML = data.length
    ? data.map((note) => `<div style="padding: 8px 0; border-top: 1px solid var(--hair)"><b>${escapeHtml(note.title)}</b><div class="muted">${escapeHtml(note.body)}</div><div class="faint">${escapeHtml(when(note.created))}</div></div>`).join('')
    : '<p class="muted">Nothing yet.</p>';
}

$('bell').addEventListener('click', async () => {
  $('panel').classList.toggle('hidden');
  if ($('panel').classList.contains('hidden')) return;
  await loadNotifications();
  await api('/notifications/read', { method: 'POST' });
  $('badge').classList.add('hidden');
});

$('business-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('business-note').textContent = 'Saving...';
  try {
    me = await api('/business', {
      method: 'PUT',
      body: JSON.stringify({
        businessName: $('set-business').value,
        agentName: $('set-agent').value,
        offer: $('set-offer').value,
        helpUrl: $('set-help').value,
        knowledge: $('set-knowledge').value,
        persona: $('set-persona').value,
      }),
    });
    $('business-note').textContent = 'Saved.';
    fillHeader();
  } catch (err) {
    $('business-note').textContent = err.message;
  }
});

$('rotate-token').addEventListener('click', async () => {
  if (!confirm('The old token stops working. Continue?')) return;
  const { customerToken } = await api('/customer-token', { method: 'POST' });
  $('new-token').textContent = customerToken;
  $('new-token').classList.remove('hidden');
});

$('delete-client').addEventListener('click', async () => {
  if (!confirm('Delete this setup, its agent, and its phone number?')) return;
  await api('/clients', { method: 'DELETE' });
  location.href = '/';
});

function fillHeader() {
  $('business-name').textContent = me.businessName;
  $('business-initial').textContent = (Array.from((me.businessName || '').trim())[0] || '').toUpperCase();
  $('agent-name').textContent = `Agent: ${me.agentName}`;
  $('client-number').textContent = formatPhone(me.number);
  $('token-hint').textContent = me.customerTokenHint || '';
}

me = await api('/me');
if (me.setup.step !== 'ready') location.href = '/start';
fillHeader();
$('set-business').value = me.businessName || '';
$('set-agent').value = me.agentName || '';
$('set-offer').value = me.offer || '';
$('set-help').value = me.helpUrl || '';
$('set-knowledge').value = me.knowledge || '';
loadKnowledge();
$('set-persona').value = me.persona || '';
showView(location.hash.slice(1));
loadNotifications();
setInterval(() => {
  if (location.hash.slice(1) === 'customers' || !location.hash) loadLeads().catch(() => {});
  loadNotifications().catch(() => {});
}, 10000);


// Company knowledge: documents and pages the business gives the agent.
async function loadKnowledge() {
  const kb = await api('/knowledge');
  const list = $('kb-list');
  list.innerHTML = '';
  for (const d of kb.docs) {
    const li = document.createElement('li');
    li.textContent = d.name + ' (' + (d.source === 'url' ? d.url : 'file') + ', ' + d.chars.toLocaleString() + ' characters) ';
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.textContent = 'Remove';
    rm.addEventListener('click', async () => {
      await api('/knowledge/' + d.id, { method: 'DELETE' });
      loadKnowledge();
    });
    li.appendChild(rm);
    list.appendChild(li);
  }
  const parts = [];
  if (kb.pastedChars) parts.push('pasted notes: ' + kb.pastedChars.toLocaleString() + ' characters');
  parts.push(kb.docs.length + (kb.docs.length === 1 ? ' document' : ' documents'));
  parts.push(kb.totalChars.toLocaleString() + ' characters in total');
  $('kb-summary').textContent = parts.join(', ') + '. ' + (kb.inline ? 'Small enough to sit in the agent\'s instructions.' : 'Stored as files on the agent\'s computer; the agent looks them up before answering.');
}

$('knowledge-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('kb-note').textContent = 'Adding...';
  try {
    const files = await Promise.all([...$('kb-files').files].map(async (f) => ({ name: f.name, content: await f.text() })));
    const out = await api('/knowledge', { method: 'POST', body: JSON.stringify({ files, urls: $('kb-urls').value }) });
    $('kb-note').textContent = (out.added.length ? 'Added: ' + out.added.join(', ') + '. ' : '') + (out.errors.length ? out.errors.join(' ') : out.added.length ? '' : 'Nothing to add.');
    $('kb-files').value = '';
    $('kb-urls').value = '';
    loadKnowledge();
  } catch (err) {
    $('kb-note').textContent = err.message;
  }
});
