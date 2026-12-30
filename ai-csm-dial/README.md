# Build your own AI CSM, with Dial

Give your business an AI customer success manager that welcomes new customers by text, answers their questions, checks in on a schedule and before renewals, and brings in a person when a customer is unhappy. Your business runs one Hermes agent on its own computer on [Agent37](https://www.agent37.com/docs) and one dedicated [Dial](https://getdial.ai/?utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial) phone number, and that one number talks to all of your customers. You feed the agent all of your company context, such as product docs, help center articles, pricing and plans, policies, onboarding guides, and FAQs, so it knows the company inside out and answers customers from it. When a customer is stuck, the agent can call and walk them through the task, one step at a time. It also keeps each customer's context separately, so it knows who it is talking to and what was said before. Express server, vanilla JS frontend, no build step.

## Quick install

Want a coding agent to set this up for you? Paste this prompt, followed by the rest of this guide, into Claude Code, Cursor, Codex, or a similar tool, in the folder where you want the app:

```text
Set up the "AI CSM with Dial" cookbook: one business, one Agent37 Hermes agent, and one dedicated Dial phone number that looks after all of that business's customers.

1. If this folder has the ai-csm-dial code (server.js, public/, package.json), use it as is. If not, build the same app from the guide below: an Express server with a small vanilla JS frontend, following "How it maps to the API", "Company knowledge", and "Behaviors worth copying". Agent37 API reference: https://www.agent37.com/docs/llms-full.txt. Dial API docs: https://docs.getdial.ai/?utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial
2. Ask me for my Agent37 API key, my Dial API key, and my business details: business name, product or service, and a name for the agent. Put the keys and two random secrets (ADMIN_TOKEN, SESSION_SECRET) in .env only. Never hardcode keys in code, never print them, and never commit .env.
3. Ask me for all of my company context: product docs, help center articles, pricing and plans, policies, onboarding guides, and FAQs. I can paste text, point to .md, .txt, or .csv files, or give public URLs. Store it as the agent's company knowledge, separate from each customer's own details.
4. Ask me whether to deploy the app or run it locally behind a tunnel, and set PUBLIC_URL to that https URL.
5. Install and start the server. Before setup creates the agent and buys the Dial number, tell me what will be created and bought, and wait for my yes.
6. Keep the rules in the guide below: one agent and one number for the business, each customer in their own session with their stored details, consent and STOP handling, check-ins through the callback route, escalation, and the rate limits.
7. When it runs, give me the app URL, the customer token, a summary of the company knowledge that was loaded, and how to add a test customer.
```

To use this guide as a skill instead, save the whole guide as `SKILL.md` in a folder named `ai-csm-dial` inside your coding agent's skills folder, and add these lines at the very top:

```yaml
---
name: ai-csm-dial
description: Set up the AI CSM with Dial cookbook. Use when asked to install or run the AI CSM.
---
```

Then ask your coding agent to set up the AI CSM. The code folder also comes with a shorter `SKILL.md`.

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

4. Open the app, click **Set up your AI CSM**, and fill in one form: business name, product, and your company context, pasted or as files and public pages. The app creates the agent and buys the Dial number, which takes about a minute.
5. Point your CRM at `POST /api/customers` with the customer token.

Plan on roughly 15 minutes for setup. Gathering your company context for the agent takes extra time and depends on how much material you have.

## What the business gets

- One agent and one number for the whole business. New customers get a welcome text from that number, with an easy way to ask for help.
- The agent is fed all of your company context: product docs, help center, pricing and plans, policies, onboarding guides, and FAQs. It answers customers from that knowledge.
- The agent keeps each customer's context separately: each customer has their own conversation, and the server passes in that customer's stored details, such as company, plan, renewal date, and health.
- Customers who are stuck on setup, a feature, or billing settings can get a phone call that walks them through it like a patient friend, at their own pace.
- Health check-ins go out every 30 days, and a renewal check-in goes out 30 days before the renewal date.
- Customers who are unhappy, mention cancelling, or ask for a person are flagged to the team, and their check-ins pause until the team marks it resolved.
- A dashboard shows every customer, the thread, scheduled check-ins, and notifications.

## Example conversations

Sample conversations that show the flow. Your agent writes its own replies.

Maya is a new customer:

```
Agent: Hi Maya, welcome to Northwind! Were you able to get your account set up?
Maya:  Yes, but how do I change my plan?
Agent: You can change it under Settings, then Billing. Want me to send the steps?
Maya:  No, found it. Thanks!
Agent: Glad that worked. Text me here any time.
       (a few weeks later)
Maya:  This is not working for us and we are thinking about cancelling.
Agent: Sorry to hear that. I've asked someone from our team to reach out to you directly.
       (the team gets "At risk: Maya", and Maya's check-ins pause)
```

Rin's annual plan renews in 20 days:

```
Agent: Hi Rin, your Annual plan renews on the 18th. Anything you'd like to go over before then?
Rin:   Can we add two more seats?
Agent: Yes, you can add seats under Settings, then Team. They'll be included in the renewal.
```

Omar is stuck connecting his bank:

```
Omar:  I keep trying to connect my bank and I can't figure it out.
Agent: Let's sort it out. Want me to call you and walk you through it?
Omar:  Yes please.
       (Dial's AI voice calls Omar)
Voice: Open Setup and tell me what you see. Take your time.
Omar:  I don't see a Setup menu.
Voice: No problem. Look at the menu on the left. It's near the bottom, under Reports.
Omar:  Found it. Okay, the bank says connected now.
       (after the call)
Agent: Glad your bank is connected. Next time, open Setup from the left menu and choose Bank.
```

## Company knowledge

Give the agent all of your company context: product docs, help center articles, pricing and plans, policies, onboarding guides, FAQs, and anything else customers ask about. The server stores it and gives it to the agent as company knowledge, and the agent answers customers from it. It only knows what you give it, so add new material when something changes.

Add it at setup or later in Settings, under **Company knowledge**:

- Paste notes into **Company context**.
- Upload `.md`, `.txt`, or `.csv` files.
- Give public URLs, such as help center or pricing pages. The server reads each page once and stores its text. Only public `http` and `https` pages are read.

The server saves everything in `data/store.json` and writes it to the agent's computer in `~/company-knowledge/`, one file per document plus an `INDEX.md` that lists them. If the whole knowledge base is 12,000 characters or less, it is also copied into `SOUL.md`, so the agent has it in every turn. If it is larger, `SOUL.md` lists the files and tells the agent to read `INDEX.md` and look up the files that fit the question before answering. When you add or remove a document, the server updates the files and `SOUL.md`.

Company knowledge is about the business and is the same for every customer. Each customer's own details, such as their plan, renewal date, health, and conversation, stay in that customer's record and session. `SOUL.md` tells the agent to keep the two apart and never share one customer's details with another.

The agent knows what you give it. If a question is not covered, it says the team will follow up and escalates. Update the knowledge when your docs, prices, or policies change. Pages added by URL are read once, so add them again after the page changes.

Add documents from the command line, with the dashboard cookie:

```bash
curl -X POST https://your-app.example.com/api/knowledge \
  -H "Content-Type: application/json" -b "<dashboard cookie>" \
  -d '{ "files": [{ "name": "pricing.md", "content": "Starter is $19 a month..." }], "urls": ["https://example.com/help/faq"] }'
```

## What it does

- **One agent, one number.** Setting up the business creates one `agent37-hermes` instance, buys one Dial number, and points a Dial webhook for that number at this server. Setup needs the admin token, so a stranger cannot create an agent or buy a number, and the server refuses a second setup.
- **Onboarding check-ins.** Your CRM posts a customer to `POST /api/customers` with the customer token and `consent: true`. A customer with stage `onboarding` (the default) gets a welcome check-in from the agent.
- **Answers questions.** A customer who texts the number gets an answer from the agent, based on the company knowledge the business gave it. `SOUL.md` tells the agent not to invent prices, policies, or features, and to escalate when it does not know.
- **Guided walkthrough calls.** When a customer is stuck on a task, the agent offers to call and walk them through it. The server places the call only after the customer agrees. The team can also start one from the customer's thread with **Guided walkthrough**. Dial's AI voice gets the customer's context, the task, and the matching sections of the company knowledge. It gives one step at a time, waits for the customer, and checks that the task worked before ending. If the task is still unsolved, it tells the customer a person will follow up, and the server flags the customer to the team. After the call, the transcript goes into that customer's session and the agent texts a short recap. Walkthrough calls default to 15 minutes (`WALKTHROUGH_CALL_SECONDS`), while other calls default to 5. Dial allows 60 to 3,600 seconds; before a walkthrough, the server checks the account's limit, which is 5 minutes on a free account. Walkthrough calls use the same consent, STOP, and daily call limits as other calls.
- **Health and renewal check-ins.** Each customer has one Agent37 cron for the next check-in: a health check-in every 30 days by default, or a renewal check-in 30 days before `renewalDate` if that comes first. A cron runs on a fresh session, so its prompt only tells the agent to call `POST /api/agent-checkin` with its agent token. The server then runs the turn in that customer's own session, where the earlier conversation is, and sends the check-in the agent writes. A health check-in is skipped if the customer texted in the last 7 days. Check-ins pause while a customer is escalated.
- **Updates from the CRM.** `POST /api/customers/:phone/update` accepts the dashboard cookie or the customer token as a Bearer token, so a CRM can update a renewal date, plan, or stage, or mark an escalation resolved.
- **Escalates at-risk customers.** When a customer is unhappy, mentions cancelling, or asks for a person, the agent calls the escalate route. The customer is marked at risk, the team gets a notification, and check-ins pause until the team marks the escalation resolved.
- **Calls.** Calls to the number are answered by Dial's AI voice, using the number's `inboundInstruction`. When a transcript is ready, the server passes it to the agent in that customer's session, and the agent follows up by text. The agent or the team can also place an outbound call, which Dial's AI voice handles. `SOUL.md` tells the agent to check the answer from `POST /api/agent-call` and only promise a call when `placed` is `true`. The Agent37 agent does not handle the live call. Outbound calls are capped at one per customer per day.
- **One conversation per customer.** Each customer gets its own Agent37 session. Hermes keeps `USER.md` and `MEMORY.md` in `~/.hermes/memories/` for the whole instance, shared by every session. During setup the server turns that memory off in `~/.hermes/config.yaml` (`memory.memory_enabled: false` and `memory.user_profile_enabled: false`). If that fails, it clears both files before each agent turn instead. Each turn also carries the details the server stores for that customer, such as company, plan, renewal date, and health. Agent turns run one at a time, and `SOUL.md` tells the agent to keep each customer to their own conversation and not to write customer details to those files.
- **Consent and opt-outs.** The server only texts customers who were added with `consent: true` or who texted the number first. A caller who did neither is not texted; the call shows up as a notification for the team. STOP and similar opt-out words stop all texts and calls to that customer and cancel check-ins. START opts back in. A bare "cancel" counts as an opt-out word.
- **Limits.** The server keeps the number inside Dial's iMessage limits: at most 50 new conversations per rolling 24 hours, 100 messages per rolling hour, 5,500 per rolling 24 hours, and no more than 3 messages in a row to one customer without a reply. The agent's routes can only reach the business's known customers.
- **Dashboard.** Customers (list, thread, add a customer, mark resolved, call with Dial, start a guided walkthrough), Check-ins (scheduled crons, cancel), Test line (a QR card that opens Messages to the number), Settings (business details, company context, company knowledge files and pages, customer token, delete setup), and notifications for at-risk customers and calls from people who can't be texted.

## Run it

You need an Agent37 [API key](https://www.agent37.com/dashboard/cloud/api-keys) with credit in your [wallet](https://www.agent37.com/dashboard/cloud/billing), and a Dial account with a Dial API key.

[Sign up for Dial with this link](https://getdial.ai/onboarding?coupon=AGENT37&utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial) and the Agent37 discount is applied: $150/month for a dedicated iMessage number for its first 3 months, one number per account. If you sign up another way, use the code AGENT37.

Agents call this server back, and Dial sends webhooks to it, so `PUBLIC_URL` must be a public `https://` URL. Deploy the app, or for local dev open a quick tunnel:

```bash
# terminal 1: a public URL for this server (prints https://<something>.trycloudflare.com)
cloudflared tunnel --url http://localhost:3105

# terminal 2
npm install
cp .env.example .env   # AGENT37_API_KEY, DIAL_API_KEY, ADMIN_TOKEN, SESSION_SECRET, PUBLIC_URL
npm start
```

Open [http://localhost:3105](http://localhost:3105), click **Set up your AI CSM**, and enter the admin token with the business details. Copy the customer token shown after setup; it is shown once. The agent's `SOUL.md` carries the `PUBLIC_URL` it calls, so if a quick tunnel gets a new URL, save the business details once (Settings, **Save**) to rewrite it. Dial webhooks keep the URL they were created with.

Add a customer from your CRM:

```bash
curl -X POST https://your-app.example.com/api/customers \
  -H "Authorization: Bearer <customer token>" \
  -H "Content-Type: application/json" \
  -d '{ "name": "Maya", "phone": "+14155550123", "company": "Maya Studio", "plan": "Growth", "stage": "onboarding", "renewalDate": "2027-06-30", "consent": true }'
```

Update a renewal date from the CRM, with the same customer token:

```bash
curl -X POST https://your-app.example.com/api/customers/+14155550123/update \
  -H "Authorization: Bearer <customer token>" \
  -H "Content-Type: application/json" \
  -d '{ "renewalDate": "2028-06-30" }'
```

## How it maps to the API

| Step | Call |
| --- | --- |
| The agent | Agent37 `POST /v1/instances` with `template: "agent37-hermes"`, `auto_sleep: true`, a `budget.credit_micros`, `metadata.client`, and an agent token in `env` |
| The phone number | Dial `POST /api/v1/numbers` with `capabilities: ["sms", "call", "imessage"]` (or the default for a Virtual number), `inboundInstruction`, and `explicitProgrammaticConsent`, then `PATCH /api/v1/numbers/{id}` with a `nickname` |
| Number ready | Dial `GET /api/v1/numbers/{id}` until `setupStatus` is `ready` |
| Inbound events | Dial `POST /api/v1/webhooks` with `targetUrl` set to `PUBLIC_URL/api/dial/webhook`, `eventTypes: ["message.received", "call.transcribed"]`, and `phoneNumberIds: [<number id>]` |
| Business instructions | Agent37 `PUT /v1/files/content?path=~/.hermes/SOUL.md` on the instance URL |
| Company knowledge | Agent37 `PUT /v1/files/content?path=~/company-knowledge/<file>` on the instance URL, one file per document plus `INDEX.md`; small knowledge bases are also copied into `SOUL.md` |
| Keep customers apart | Agent37 `GET` and `PUT /v1/files/content` for `~/.hermes/config.yaml`, turning off `memory.memory_enabled` and `memory.user_profile_enabled`; if that fails, `PUT` empty `~/.hermes/memories/USER.md` and `MEMORY.md` before each turn |
| Run the agent for a customer | Agent37 `POST /v1/responses` with `stream: false` and the customer's `session_id`; the answer is `output_text` |
| Text a customer | Dial `POST /api/v1/messages` with `to`, `fromNumberId` set to the business's number, and `body` |
| Call a customer | Dial `POST /api/v1/calls` with `to`, `fromNumber`, `outboundInstruction`, and `maxCallDurationSeconds`, plus an `Idempotency-Key` header |
| Guided walkthrough | Agent calls this server's `POST /api/agent-walkthrough`; dashboard calls `POST /api/customers/:phone/walkthrough`. The server reads `GET /api/v1/account` for the call limit, then places a Dial call with the task and relevant company knowledge in `outboundInstruction` |
| Call transcript | Dial `GET /api/v1/calls/{id}` |
| Check-ins | Agent37 `POST /v1/instances/{id}/crons`, `GET /v1/instances/{id}/crons`, `DELETE /v1/instances/{id}/crons/{cronId}`; the cron calls this server's `POST /api/agent-checkin` |
| Delete the setup | Agent37 `DELETE /v1/instances/{id}`, Dial `DELETE /api/v1/webhooks/{id}` and `DELETE /api/v1/numbers/{id}` |

Behaviors worth copying:

- **The Dial key stays on this server.** No agent holds it. When the agent wants to send a check-in, escalate a customer, record health, or place a call, it calls this server with its agent token, and this server checks the customer belongs to this business.
- **Crons call back instead of writing.** A cron turn has no view of the customer's conversation. Letting it only call this server puts the check-in in the customer's own session, next to what was said before.
- **Admin token for setup.** `POST /api/clients` and `GET /api/admin/clients` need `ADMIN_TOKEN`, and the server allows one setup, so a stranger who finds the URL cannot create instances or buy numbers.
- **Signature check on raw bytes.** `X-Dial-Signature` is `t=<unix-seconds>,v1=<hex-hmac>`, an HMAC-SHA256 over the timestamp, a dot, and the raw body, with the webhook's secret. Deliveries older than 5 minutes are rejected.
- **Duplicates.** Dial retries deliveries, so the server skips an `X-Dial-Event-ID` it has already handled.
- **One webhook per number.** The webhook is limited to the business's number with `phoneNumberIds`, and every text and call goes out from that number.

## Deliberately left out

- **Real auth.** A signed cookie maps a browser to the business setup in `data/store.json`. Swap in real auth before production; the [starter-kit](https://github.com/agent37-platform/starter-kit) has it.
- **Usage data.** Health check-ins go out on a schedule. The app does not read product usage, so connect your own signals by updating the customer or escalating from your systems.
- **WhatsApp.** A Dial iMessage number can add WhatsApp. This example does not turn it on. WhatsApp lines default to inbound first, so the business can only message people who messaged that line first.
- **Purchases.** The agent never pays for anything.

Full API reference: [agent37.com/docs](https://www.agent37.com/docs). For coding agents: [agent37.com/docs/llms-full.txt](https://www.agent37.com/docs/llms-full.txt). Dial docs: [docs.getdial.ai](https://docs.getdial.ai/?utm_source=agent37&utm_medium=partner_docs&utm_campaign=agent37_dial).
