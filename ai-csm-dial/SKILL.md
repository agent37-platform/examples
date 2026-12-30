---
name: ai-csm-dial
description: Set up the AI CSM with Dial cookbook for one business. One Agent37 Hermes agent and one dedicated Dial number welcome, answer, and check in with all of the business's customers, using the company context the business provides. Use when the user asks to set up, install, or run the AI CSM cookbook.
---

# AI CSM with Dial: setup skill

Read `README.md` in this folder first. It is the source of truth for behavior and API calls. If the code is missing and only the README is available, build the same app from the README, following "How it maps to the API", "Company knowledge", and "Behaviors worth copying".

## What gets built

One business, one Agent37 `agent37-hermes` instance, and one dedicated Dial number that talks to all of that business's customers. The business feeds the agent all of its company context, so the agent knows the company as well as that material allows and answers customers from it. Each customer has their own agent session, and the server passes that customer's stored details into each turn.

## Steps

1. Ask the user for:
   - their Agent37 API key and their Dial API key
   - business name, product or service, and a name for the agent
   - all of their company context: product docs, help center articles, pricing and plans, policies, onboarding guides, and FAQs. They can paste text, point to `.md`, `.txt`, or `.csv` files, or give public URLs.
   - whether to deploy the app or run it locally behind a tunnel
2. Put the keys in `.env`, with random `ADMIN_TOKEN` and `SESSION_SECRET` values (`openssl rand -hex 32`). Set `PUBLIC_URL` to the public https URL. Never hardcode keys in code, never print them, and never commit `.env`.
3. Run `npm install` and `npm start`.
4. Before setup creates the agent and buys the Dial number, tell the user what will be created and bought, and wait for their yes. Then set up the business once, through the setup page or `POST /api/clients` with the admin token, including the pasted company context and any files or URLs. The server allows one business, one agent, and one number.
5. Add any remaining company docs in Settings, under Company knowledge, or with `POST /api/knowledge` using the dashboard cookie. Company knowledge is stored on the server and written to `~/company-knowledge/` on the agent's computer. Keep it separate from each customer's own details.
6. Give the user the app URL, the customer token (shown once), a summary of the company knowledge that was loaded, and a sample `POST /api/customers` call with `consent: true`.

## Rules to keep

- The agent answers from the company knowledge the business gave it. It does not invent prices, policies, or features, and escalates when it does not know.
- Only customers who agreed to be texted, or who texted first, are texted. STOP opts a customer out.
- A guided walkthrough call is placed only after the customer agrees, or by the team after confirming the customer agreed. It uses that customer's context and the relevant company knowledge.
- Check-in crons only call this server, which runs the check-in in the customer's own session.
- Hermes shared memory stays off, so one customer's details do not reach another customer.
- Keep the rate limits, the webhook signature check, and the admin token on setup.
- Do not buy anything beyond the one number the user approved.
