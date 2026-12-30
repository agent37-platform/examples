# Build your own AI SDR, with Dial

Give your business an AI sales development rep that texts new leads soon after they opt in, asks the qualifying questions, follows up when a lead goes quiet, and gets the meeting booked. Your business runs one Hermes agent on its own computer on [Agent37](https://www.agent37.com/docs) and one dedicated [Dial](https://getdial.ai/?utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial) phone number, and that one number talks to all of your leads. The agent keeps each lead's context separately, so it knows who it is talking to and what was said before. Hot leads go to a person on the team. Express server, vanilla JS frontend, no build step.

## Quick install

Want a coding agent to set this up for you? Paste this prompt, followed by the rest of this guide, into Claude Code, Cursor, Codex, or a similar tool, in the folder where you want the app:

```text
Set up the "AI SDR with Dial" cookbook: one business, one Agent37 Hermes agent, and one dedicated Dial phone number that texts all of that business's opted-in leads.

1. If this folder has the ai-sdr-dial code (server.js, public/, package.json), use it as is. If not, build the same app from the guide below: an Express server with a small vanilla JS frontend, following "How it maps to the API" and "Behaviors worth copying". Agent37 API reference: https://www.agent37.com/docs/llms-full.txt. Dial API docs: https://docs.getdial.ai/?utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial
2. Ask me for my Agent37 API key, my Dial API key, and my business details: business name, what we offer, qualification questions, booking link, and a name for the agent. Put the keys and two random secrets (ADMIN_TOKEN, SESSION_SECRET) in .env only. Never hardcode keys in code, never print them, and never commit .env.
3. Ask me whether to deploy the app or run it locally behind a tunnel, and set PUBLIC_URL to that https URL.
4. Install and start the server. Before setup creates the agent and buys the Dial number, tell me what will be created and bought, and wait for my yes.
5. Keep the rules in the guide below: one agent and one number for the business, each lead in their own session with their stored details, opted-in leads only, STOP handling, follow-ups through the callback route, and the rate limits.
6. When it runs, give me the app URL, the lead token, and how to send a test lead.
```

To use this guide as a skill instead, save the whole guide as `SKILL.md` in a folder named `ai-sdr-dial` inside your coding agent's skills folder, and add these lines at the very top:

```yaml
---
name: ai-sdr-dial
description: Set up the AI SDR with Dial cookbook. Use when asked to install or run the AI SDR.
---
```

Then ask your coding agent to set up the AI SDR. The code folder also comes with a shorter `SKILL.md`.

## Setup in a few steps

Setup is a handful of commands, plus one form:

1. Get an Agent37 API key and a Dial API key.
2. Deploy the app, or for local dev open a tunnel, and set `PUBLIC_URL` to that https URL.
3. Install, configure, and start the server:

```bash
npm install
cp .env.example .env   # AGENT37_API_KEY, DIAL_API_KEY, ADMIN_TOKEN, SESSION_SECRET, PUBLIC_URL
npm start
```

4. Open the app, click **Set up your AI SDR**, and fill in one form: business name, offer, qualification questions, and booking link. The app creates the agent and buys the Dial number, which takes about a minute.
5. Point your website form or CRM at `POST /api/leads` with the lead token.

Plan on roughly 15 minutes for setup.

## What the business gets

- One agent and one number for the whole business. Every opted-in lead gets a text from that number soon after they come in, at any hour.
- The agent keeps each lead's context separately: each lead has their own conversation, and the server passes in that lead's stored details, such as name, source, status, and qualification notes.
- Leads are qualified in the conversation, and qualified leads get the booking link.
- Leads who go quiet get up to two follow-ups, and the follow-ups stop as soon as the lead replies.
- Hot leads, like someone asking for team pricing or for a person, go to the team with a notification.
- Leads can ask for a call, and Dial's AI voice calls them from the same number.
- A dashboard shows every lead, the thread, scheduled follow-ups, and notifications.

## Example conversations

Sample conversations that show the flow. Your agent writes its own replies.

Dana asks for a demo on the website:

```
Agent: Hi Dana, this is Alex from Bright Clinics. Thanks for asking about a demo. What are you hoping to solve?
Dana:  We have 3 locations and still book by phone. Hoping to start next month.
Agent: Got it. You can pick a demo time here: https://example.com/book
Dana:  Booked for Thursday at 2.
Agent: Great, see you Thursday.
       (the team gets "Dana booked a meeting")
```

Sam asks for a person:

```
Sam:   Can someone walk me through pricing for our 5 clinics?
Agent: Of course. Someone from our team will reach out to you today.
       (the team gets "Hot lead: Sam", and Sam's follow-ups stop)
```

Lee goes quiet:

```
Agent: Hi Lee, this is Alex from Bright Clinics. Thanks for reaching out. What are you hoping to solve?
       (a day later, no reply)
Agent: Hi Lee, following up on my last text. Is this still on your list?
```

## What it does

- **One agent, one number.** Setting up the business creates one `agent37-hermes` instance, buys one Dial number, and points a Dial webhook for that number at this server. Setup needs the admin token, so a stranger cannot create an agent or buy a number, and the server refuses a second setup.
- **Opted-in leads only.** Your website or CRM posts a lead to `POST /api/leads` with the lead token and `consent: true`, and the agent writes the first text. Someone who texts the number first is treated as asking for a reply.
- **Qualifies and books.** The agent asks the business's qualification questions one at a time, records where the lead stands (`qualifying`, `qualified`, `booked`, `not_interested`), and sends the booking link.
- **Hands hot leads to a person.** The agent calls the handoff route, the lead is marked as with the team, follow-ups stop, and later texts from that lead go to the team as notifications.
- **Follow-ups when a lead goes quiet.** After each text that waits for an answer, the server schedules an Agent37 cron. A cron runs on a fresh session, so its prompt only tells the agent to call `POST /api/agent-followup` with its agent token. The server then runs the turn in that lead's own session, where the earlier conversation is, and sends the follow-up the agent writes. A reply from the lead cancels the pending follow-up. Follow-ups are capped (two by default, after 1 day and after 3 days).
- **Calls.** Calls to the number are answered by Dial's AI voice, using the number's `inboundInstruction`. The agent can ask this server to place an outbound call, which Dial's AI voice handles with a goal the agent writes. `SOUL.md` tells the agent to check the answer from `POST /api/agent-call` and only promise a call when `placed` is `true`. When a transcript is ready, the server passes it to the agent in that lead's session, and the agent follows up by text. The team can also start a call from the dashboard. The Agent37 agent does not handle the live call. Outbound calls are capped at one per lead per day.
- **One conversation per lead.** Each lead gets its own Agent37 session. Hermes keeps `USER.md` and `MEMORY.md` in `~/.hermes/memories/` for the whole instance, shared by every session. During setup the server turns that memory off in `~/.hermes/config.yaml` (`memory.memory_enabled: false` and `memory.user_profile_enabled: false`). If that fails, it clears both files before each agent turn instead. Each turn also carries the details the server stores for that lead, such as name, source, status, and qualification notes. Agent turns run one at a time, and `SOUL.md` tells the agent to keep each lead to their own conversation and not to write lead details to those files.
- **Consent and opt-outs.** A caller who never agreed to texts and never texted first is not texted; the call shows up as a notification for the team. STOP and similar opt-out words stop all texts and calls to that lead and cancel its follow-ups. START opts back in.
- **Limits.** The server keeps the number inside Dial's iMessage limits: at most 50 new conversations per rolling 24 hours, 100 messages per rolling hour, 5,500 per rolling 24 hours, and no more than 3 messages in a row to one lead without a reply. The agent's routes can only reach the business's known leads.
- **Dashboard.** Leads (list, thread, add a lead, mark booked, call with Dial), Follow-ups (scheduled crons, cancel), Test line (a QR card that opens Messages to the number), Settings (business details, qualification questions, lead token, delete setup), and notifications for hot leads, bookings, and calls from people who can't be texted.

## Run it

You need an Agent37 [API key](https://www.agent37.com/dashboard/cloud/api-keys) with credit in your [wallet](https://www.agent37.com/dashboard/cloud/billing), and a Dial account with a Dial API key.

[Sign up for Dial with this link](https://getdial.ai/onboarding?coupon=AGENT37&utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial) and the Agent37 discount is applied: $150/month for a dedicated iMessage number for its first 3 months, one number per account. If you sign up another way, use the code AGENT37.

Agents call this server back, and Dial sends webhooks to it, so `PUBLIC_URL` must be a public `https://` URL. Deploy the app, or for local dev open a quick tunnel:

```bash
# terminal 1: a public URL for this server (prints https://<something>.trycloudflare.com)
cloudflared tunnel --url http://localhost:3104

# terminal 2
npm install
cp .env.example .env   # AGENT37_API_KEY, DIAL_API_KEY, ADMIN_TOKEN, SESSION_SECRET, PUBLIC_URL
npm start
```

Open [http://localhost:3104](http://localhost:3104), click **Set up your AI SDR**, and enter the admin token with the business details. Copy the lead token shown after setup; it is shown once. The agent's `SOUL.md` carries the `PUBLIC_URL` it calls, so if a quick tunnel gets a new URL, save the business details once (Settings, **Save**) to rewrite it. Dial webhooks keep the URL they were created with.

Send an opted-in lead from your website or CRM:

```bash
curl -X POST https://your-app.example.com/api/leads \
  -H "Authorization: Bearer <lead token>" \
  -H "Content-Type: application/json" \
  -d '{ "name": "Dana", "phone": "+14155550123", "source": "website form", "context": "Demo request", "consent": true }'
```

See the business set up on the server:

```bash
curl https://your-app.example.com/api/admin/clients -H "Authorization: Bearer <admin token>"
```

## How it maps to the API

| Step | Call |
| --- | --- |
| The agent | Agent37 `POST /v1/instances` with `template: "agent37-hermes"`, `auto_sleep: true`, a `budget.credit_micros`, `metadata.client`, and an agent token in `env` |
| The phone number | Dial `POST /api/v1/numbers` with `capabilities: ["sms", "call", "imessage"]` (or the default for a Virtual number), `inboundInstruction`, and `explicitProgrammaticConsent`, then `PATCH /api/v1/numbers/{id}` with a `nickname` |
| Number ready | Dial `GET /api/v1/numbers/{id}` until `setupStatus` is `ready` |
| Inbound events | Dial `POST /api/v1/webhooks` with `targetUrl` set to `PUBLIC_URL/api/dial/webhook`, `eventTypes: ["message.received", "call.transcribed"]`, and `phoneNumberIds: [<number id>]` |
| Business instructions | Agent37 `PUT /v1/files/content?path=~/.hermes/SOUL.md` on the instance URL |
| Keep leads apart | Agent37 `GET` and `PUT /v1/files/content` for `~/.hermes/config.yaml`, turning off `memory.memory_enabled` and `memory.user_profile_enabled`; if that fails, `PUT` empty `~/.hermes/memories/USER.md` and `MEMORY.md` before each turn |
| Run the agent for a lead | Agent37 `POST /v1/responses` with `stream: false` and the lead's `session_id`; the answer is `output_text` |
| Text a lead | Dial `POST /api/v1/messages` with `to`, `fromNumberId` set to the business's number, and `body` |
| Call a lead | Dial `POST /api/v1/calls` with `to`, `fromNumber`, `outboundInstruction`, and `maxCallDurationSeconds`, plus an `Idempotency-Key` header |
| Call transcript | Dial `GET /api/v1/calls/{id}` |
| Follow-ups | Agent37 `POST /v1/instances/{id}/crons`, `GET /v1/instances/{id}/crons`, `DELETE /v1/instances/{id}/crons/{cronId}`; the cron calls this server's `POST /api/agent-followup` |
| Delete the setup | Agent37 `DELETE /v1/instances/{id}`, Dial `DELETE /api/v1/webhooks/{id}` and `DELETE /api/v1/numbers/{id}` |

Behaviors worth copying:

- **The Dial key stays on this server.** No agent holds it. When the agent wants to text a lead, place a call, record a status, or hand off a lead, it calls this server with its agent token, and this server checks the lead belongs to this business.
- **Crons call back instead of writing.** A cron turn has no view of the lead's conversation. Letting it only call this server puts the follow-up in the lead's own session, next to what was said before.
- **Admin token for setup.** `POST /api/clients` and `GET /api/admin/clients` need `ADMIN_TOKEN`, and the server allows one setup, so a stranger who finds the URL cannot create instances or buy numbers.
- **Signature check on raw bytes.** `X-Dial-Signature` is `t=<unix-seconds>,v1=<hex-hmac>`, an HMAC-SHA256 over the timestamp, a dot, and the raw body, with the webhook's secret. Deliveries older than 5 minutes are rejected.
- **Duplicates.** Dial retries deliveries, so the server skips an `X-Dial-Event-ID` it has already handled.
- **One webhook per number.** The webhook is limited to the business's number with `phoneNumberIds`, and every text and call goes out from that number.

## Deliberately left out

- **Real auth.** A signed cookie maps a browser to the business setup in `data/store.json`. Swap in real auth before production; the [starter-kit](https://github.com/agent37-platform/starter-kit) has it.
- **Calendar booking.** The agent sends the booking link. The lead's "I booked" message or the dashboard's **Mark booked** button records the booking.
- **WhatsApp.** A Dial iMessage number can add WhatsApp. This example does not turn it on. WhatsApp lines default to inbound first, so the business can only message people who messaged that line first.
- **Cold lists.** Only leads who agreed to be contacted are texted or called. Check the consent and calling rules that apply to your business and region.
- **Purchases.** The agent never pays for anything.

Full API reference: [agent37.com/docs](https://www.agent37.com/docs). For coding agents: [agent37.com/docs/llms-full.txt](https://www.agent37.com/docs/llms-full.txt). Dial docs: [docs.getdial.ai](https://docs.getdial.ai/?utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial).
