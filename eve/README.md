# eve

A [Vercel Eve](https://eve.dev) agent whose sandbox runs on [Agent37](https://www.agent37.com/docs). Eve runs the agent and calls the model. Every session gets its own Agent37 instance, where the agent runs commands, writes files, and serves what it builds.

What it shows:

- **One adapter file.** [`agent/lib/agent37-sandbox.ts`](./agent/lib/agent37-sandbox.ts) connects Eve to Agent37. Copy it into your own Eve project; there is no package to install.
- **Servers that survive a pause.** Five minutes after a session goes idle, its instance sleeps and bills disk alone. The next message wakes it with its files in place and its processes still running.
- **Links to what the agent builds.** The agent starts a web server in its sandbox and hands you a link that opens in your browser.

## Run it

You need Node.js 24 or later, an Agent37 [API key](https://www.agent37.com/dashboard/cloud/api-keys) with a funded [wallet](https://www.agent37.com/dashboard/cloud/billing), and a [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) key for the model.

```bash
npm install
cp .env.example .env.local   # fill in both keys
npm run dev
```

Ask for something you can open:

```text
Simulate a year of daily sales for three coffee shops, chart the monthly totals, and put the chart on a web page I can open.
```

The first message takes about 30 seconds, while Eve installs pandas and matplotlib and saves the result as a template. After that, a new session has a working sandbox in a few seconds.

## How it works

| File | What it does |
|---|---|
| `agent/sandbox.ts` | Picks Agent37 as the sandbox and lists what to install in it |
| `agent/lib/agent37-sandbox.ts` | The adapter: creates, wakes, sleeps, and deletes instances, runs commands, and moves files |
| `agent/tools/preview_url.ts` | A tool that turns a port in the sandbox into a link |
| `agent/instructions.md` | Tells the agent to serve what it builds and send the link |

When a session ends, Eve deletes its instance. Closing `npm run dev` ends its sessions.

Setup for an existing project, instance sizes, network rules, and deploying to Vercel are in the [guide](https://www.agent37.com/docs/agents-api/eve).
