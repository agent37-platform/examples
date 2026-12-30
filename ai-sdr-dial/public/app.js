// The dashboard: leads and their threads, scheduled follow-ups, the test card, settings.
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
  leads: ['Leads', 'Opted-in leads from the website, the CRM, or a text to the number.'],
  followups: ['Follow-ups', 'Texts scheduled for leads who went quiet.'],
  test: ['Test line', 'Text this number to see what a lead sees.'],
  settings: ['Settings', 'Business details, the lead token, and deleting the setup.'],
};

function showView(name) {
  if (!VIEWS[name]) name = 'leads';
  for (const pane of document.querySelectorAll('[data-pane]')) pane.classList.toggle('hidden', pane.dataset.pane !== name);
  for (const link of document.querySelectorAll('.nav a')) link.classList.toggle('on', link.dataset.view === name);
  $('view-title').textContent = VIEWS[name][0];
  $('view-sub').textContent = VIEWS[name][1];
  if (name === 'leads') loadLeads();
  if (name === 'followups') loadFollowUps();
  if (name === 'test') renderTestCard($('test-body'), me);
}

window.addEventListener('hashchange', () => showView(location.hash.slice(1)));

const when = (at) => (at ? new Date(at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

const STATUS = {
  new: 'New',
  contacted: 'Contacted',
  in_conversation: 'In conversation',
  qualifying: 'Qualifying',
  qualified: 'Qualified',
  booked: 'Booked',
  handed_off: 'With the team',
  not_interested: 'Not interested',
  opted_out: 'Opted out',
};

const STATUS_TONE = { contacted: 'active', in_conversation: 'active', qualifying: 'active', qualified: 'active', booked: 'positive', handed_off: 'attention', opted_out: 'danger' };

async function loadLeads() {
  const { data } = await api('/leads');
  $('leads').innerHTML = data.length
    ? data
        .map((lead) => {
          const last = lead.lastMessage ? `${lead.lastMessage.direction === 'in' ? '' : 'Agent: '}${lead.lastMessage.body}` : '';
          const followUp = lead.followUpAt ? ` · follow-up ${when(lead.followUpAt)}` : '';
          return `<div class="row lead-row" data-phone="${escapeHtml(lead.phone)}" style="padding: 10px 0; border-top: 1px solid var(--hair); cursor: pointer; gap: 12px">
            <div style="flex: 1; min-width: 0">
              <div>${escapeHtml(lead.name || formatPhone(lead.phone))} <span class="faint">${escapeHtml(formatPhone(lead.phone))}</span></div>
              <div class="faint" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${escapeHtml(last)}</div>
            </div>
            <div class="faint" style="text-align: right"><span class="status ${escapeHtml(STATUS_TONE[lead.status] || '')}">${escapeHtml(STATUS[lead.status] || lead.status)}</span><br />${escapeHtml(lead.source || '')}${escapeHtml(followUp)}</div>
          </div>`;
        })
        .join('')
    : '<p class="muted">No leads yet. Add one above, or text the number.</p>';
  for (const row of document.querySelectorAll('.lead-row')) row.addEventListener('click', () => openThread(row.dataset.phone));
}

async function openThread(phone) {
  const lead = await api(`/leads/${encodeURIComponent(phone)}`);
  $('thread').classList.remove('hidden');
  $('thread').dataset.phone = lead.phone;
  $('thread-title').textContent = `${lead.name || formatPhone(lead.phone)} · ${STATUS[lead.status] || lead.status}`;
  $('thread-messages').innerHTML = lead.messages
    .map((message) => {
      const label = message.kind === 'call' || message.kind === 'outbound_call' ? 'Call transcript' : message.kind === 'call_placed' ? 'Call' : message.kind === 'stop' ? 'Opt-out' : message.direction === 'in' ? 'Lead' : 'Agent';
      return `<div class="msg ${message.direction === 'in' ? 'user' : 'assistant'}" style="white-space: pre-wrap"><div class="faint" style="font-size: 11px">${label} · ${escapeHtml(when(message.at))}</div>${escapeHtml(message.body)}</div>`;
    })
    .join('');
}

$('thread-booked').addEventListener('click', async () => {
  const phone = $('thread').dataset.phone;
  if (!phone) return;
  await api(`/leads/${encodeURIComponent(phone)}/status`, { method: 'POST', body: JSON.stringify({ status: 'booked' }) });
  await openThread(phone);
  loadLeads();
});

$('thread-call').addEventListener('click', async () => {
  const phone = $('thread').dataset.phone;
  if (!phone) return;
  const result = await api(`/leads/${encodeURIComponent(phone)}/call`, { method: 'POST', body: JSON.stringify({}) }).catch((err) => ({ placed: false, reason: err.message }));
  alert(result.placed ? 'Call placed.' : 'Call not placed: ' + result.reason);
  openThread(phone);
});

$('leads-refresh').addEventListener('click', loadLeads);

$('lead-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  $('lead-error').textContent = '';
  try {
    await api('/dashboard/leads', {
      method: 'POST',
      body: JSON.stringify({ name: $('lead-name').value, phone: $('lead-phone').value, context: $('lead-context').value, source: 'dashboard', consent: $('lead-consent').checked }),
    });
    $('lead-form').reset();
    setTimeout(loadLeads, 1500);
  } catch (err) {
    $('lead-error').textContent = err.message;
  }
});

async function loadFollowUps() {
  const { data } = await api('/followups');
  $('followups').innerHTML = data.length
    ? data
        .map((cron) => `<div class="row" style="padding: 10px 0; border-top: 1px solid var(--hair); gap: 12px">
          <div style="flex: 1">
            <div>${escapeHtml(cron.lead ? cron.lead.name || formatPhone(cron.lead.phone) : cron.name || cron.id)}</div>
            <div class="faint">${cron.next_run ? `Next: ${escapeHtml(when(cron.next_run * 1000))}` : 'Not scheduled'}${cron.lead ? ` · ${cron.lead.followUps} sent so far` : ''}</div>
          </div>
          <button class="ghost" data-cancel="${escapeHtml(cron.id)}" type="button">Cancel</button>
        </div>`)
        .join('')
    : '<p class="muted">No follow-ups scheduled.</p>';
  for (const button of document.querySelectorAll('[data-cancel]')) {
    button.addEventListener('click', async () => {
      await api(`/followups/${button.dataset.cancel}`, { method: 'DELETE' });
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
        bookingUrl: $('set-booking').value,
        qualification: $('set-qualification').value,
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
  const { leadToken } = await api('/lead-token', { method: 'POST' });
  $('new-token').textContent = leadToken;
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
  $('token-hint').textContent = me.leadTokenHint || '';
}

me = await api('/me');
if (me.setup.step !== 'ready') location.href = '/start';
fillHeader();
$('set-business').value = me.businessName || '';
$('set-agent').value = me.agentName || '';
$('set-offer').value = me.offer || '';
$('set-booking').value = me.bookingUrl || '';
$('set-qualification').value = me.qualification || '';
$('set-persona').value = me.persona || '';
showView(location.hash.slice(1));
loadNotifications();
setInterval(() => {
  if (location.hash.slice(1) === 'leads' || !location.hash) loadLeads().catch(() => {});
  loadNotifications().catch(() => {});
}, 10000);
