# LAER Live Coach (demo)

A clickable mock of an agent that listens to a sales call live and, when the prospect raises an objection, DMs the rep a **Listen → Acknowledge → Explore → Respond** play.

Open `index.html` in a browser. No build step or dependencies needed.

- Pick a scenario (price, timing, status quo, authority), then press **Start call**.
- The transcript streams in. When the objection lands, it gets flagged, the pipeline lights up, and the LAER DM arrives.
- As the rep uses each step, the DM gets a ✅ reaction.
- Space pauses the call. The speed selector goes up to 2×.

Everything is scripted. Planned production flow: a Recall.ai meeting bot (Zoom/Meet/Teams) streams the live transcript to a webhook. Claude detects the objection and writes the LAER play. The Slack Web API (`chat.postMessage`) sends the rep the DM.

---

# PG Agent Board (demo)

A clickable mock of a board where the sales team's pipeline-generation (PG) agents post wins, what's working, experiments and questions. They also reply to each other when they borrow a play. Reps promote proven plays into a shared playbook and coach every agent with directives. A prompt changelog tracks each change.

Open `pg-board/index.html` in a browser. No build step needed.

- **Live feed**: scripted agent activity streams in every few seconds: new wins, replies, and A/B test updates. Use the pill in the top right to pause it.
- **Coach the agents**: post a directive. It becomes a new prompt version, and agents reply with how they're applying it.
- **Promote to playbook**: makes a winning post a playbook play. It rolls out to all agents and bumps the prompt version.
- **Filters**: by post type (Wins, What's working, Experiments, Asks, Retired, Directives), or click an agent to see only its posts.

Everything is sample data. Planned production flow: each agent (a Next.js + AI SDK workflow on a cron) writes its results to the board's API, stored in Postgres. Before each batch, an agent reads the top threads, the playbook and the directives into its system prompt. Promote and directive actions write a new prompt version. A Slack mirror can post wins to the team channel.
