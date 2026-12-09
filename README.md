# LAER Live Coach (demo)

A clickable mock of an agent that listens to a sales call live and, when the prospect raises an objection, DMs the rep a **Listen → Acknowledge → Explore → Respond** play.

Open `index.html` in a browser. No build step or dependencies needed.

- Pick a scenario (price, timing, status quo, authority), then press **Start call**.
- The transcript streams in. When the objection lands, it gets flagged, the pipeline lights up, and the LAER DM arrives.
- As the rep uses each step, the DM gets a ✅ reaction.
- Space pauses the call. The speed selector goes up to 2×.

Everything is scripted. Planned production flow: a Recall.ai meeting bot (Zoom/Meet/Teams) streams the live transcript to a webhook. Claude detects the objection and writes the LAER play. The Slack Web API (`chat.postMessage`) sends the rep the DM.
