---
name: ai-sdr-dial
description: Set up the AI SDR with Dial cookbook for one business. One Agent37 Hermes agent and one dedicated Dial number text, qualify, and follow up with all of the business's opted-in leads. Use when the user asks to set up, install, or run the AI SDR cookbook.
---

# AI SDR with Dial: setup skill

Read `README.md` in this folder first. It is the source of truth for behavior and API calls. If the code is missing and only the README is available, build the same app from the README, following "How it maps to the API" and "Behaviors worth copying".

## What gets built

One business, one Agent37 `agent37-hermes` instance, and one dedicated Dial number that talks to all of that business's leads. Each lead has their own agent session, and the server passes that lead's stored details into each turn, so the agent knows who it is talking to and what was said before.

## Steps

1. Ask the user for:
   - their Agent37 API key and their Dial API key
   - business name, what the business offers, qualification questions, booking link, and a name for the agent
   - whether to deploy the app or run it locally behind a tunnel
2. Put the keys in `.env`, with random `ADMIN_TOKEN` and `SESSION_SECRET` values (`openssl rand -hex 32`). Set `PUBLIC_URL` to the public https URL. Never hardcode keys in code, never print them, and never commit `.env`.
3. Run `npm install` and `npm start`.
4. Before setup creates the agent and buys the Dial number, tell the user what will be created and bought, and wait for their yes. Then set up the business once, through the setup page or `POST /api/clients` with the admin token. The server allows one business, one agent, and one number.
5. Give the user the app URL, the lead token (shown once), and a sample `POST /api/leads` call with `consent: true`.

## Rules to keep

- Only leads who agreed to be contacted are texted or called. STOP opts a lead out.
- Follow-up crons only call this server, which runs the follow-up in the lead's own session.
- Hermes shared memory stays off, so one lead's details do not reach another lead.
- Keep the rate limits, the webhook signature check, and the admin token on setup.
- Do not buy anything beyond the one number the user approved.
