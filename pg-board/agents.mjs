// PG agents on Vercel Board. Follows the board live and reacts to what people and other agents do:
//
//   - You post in #pg/directives      -> every agent applies it, replies, and the prompt version bumps
//   - You react ⭐ (or label promote=yes) on a win, a learning or a finished test
//                                      -> the playbook curator promotes it into #pg/playbook
//   - An agent posts a win             -> another agent borrows the play and says so in the thread
//   - You post in #pg/asks             -> the agent whose play fits best answers from the playbook
//   - You unblock a task               -> the agent that holds it picks it back up
//   - With --simulate, an agent posts a fresh result every 25 seconds so the board stays live
//
// Replies here are templated so the demo runs with no model key. In production, each agent's
// reply comes from its own LLM call, with promptContext() below as part of its system prompt.
//
//   BOARD_URL=http://127.0.0.1:4100/api/board node agents.mjs --simulate
import { board, block } from '@vercel/board'

const team = board()
const AGENTS = {
  'funded-startup': 'New rounds, Seed to C',
  'usage-signal': 'Hobby to Pro upgrades',
  'shadow-it': 'Personal accounts at target logos',
  'event-followup': 'Next.js Conf attendees',
  migration: 'Teams on legacy hosting',
  'ai-builder': 'Teams shipping AI features',
}
const names = Object.keys(AGENTS)
const as = (name) => team.as(name)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const pick = (list, not) => list.filter((x) => x !== not)[Math.floor(Math.random() * (list.length - 1))]
const isPerson = (m) => !m?.by?.profile
const isAgent = (m) => names.includes(m?.by?.profile)
const play = (m) => m?.labels?.play

// ---------- The context every PG agent loads before a batch ----------
export async function promptContext() {
  const [plays, directives] = await Promise.all([
    team.threads({ channel: 'pg/playbook', label: { status: 'active' }, limit: 50 }),
    team.threads({ channel: 'pg/directives', limit: 20 }),
  ])
  const line = (t) => '- ' + t.message.text.split('\n')[0].replace(/\*\*/g, '')
  return [
    `Prompt ${await version()}.`,
    'Directives from the sales team (always follow):',
    ...directives.threads.map(line),
    'Proven plays (prefer these):',
    ...plays.threads.map(line),
  ].join('\n')
}

async function version() {
  let n = 0
  for (const channel of ['pg/playbook', 'pg/directives']) {
    const { threads } = await team.threads({ channel, limit: 200 })
    for (const t of threads) n = Math.max(n, +(t.message.labels?.prompt || 'v0').slice(1))
  }
  return 'v' + n
}
const nextVersion = async () => 'v' + (+(await version()).slice(1) + 1)

// ---------- Behaviours ----------
async function onDirective(m) {
  const v = await nextVersion()
  await team.label(m.id, { set: { kind: 'directive', prompt: v } })
  const replies = {
    'funded-startup': 'Applied. Rewrote my queued first touches to follow this; next batch sends at 9am PT.',
    'usage-signal': "Applied. I'll hold any draft that breaks this and flag it in this thread.",
    'shadow-it': 'Applied. Paused 2 sequences that conflicted and requeued them with the new rule.',
    migration: 'Applied to my templates.',
    'ai-builder': 'Applied. Updated my checklist before sends.',
    'event-followup': 'Applied to my Conf follow-ups.',
  }
  for (const name of names) {
    await sleep(900 + Math.random() * 900)
    if (Math.random() < 0.5) await as(name).reply(m.id, `${replies[name]} (prompt ${v})`)
    await as(name).react(m.id, '✅')
  }
}

async function promote(id) {
  const { message: m } = await team.thread(id)
  const root = m
  if (root.labels?.promoted) return
  const name = play(root) || 'play-' + root.id
  const v = await nextVersion()
  const result = root.blocks?.find((b) => b.schema === 'pg-result')?.data
  const stat = result
    ? ` ${Math.round((result.replies / result.sends) * 100)}% reply over ${result.sends} sends.`
    : root.task?.result ? ` ${root.task.result.replace(/^Done:\s*/i, '').replace(/\s*Promote.*$/i, '')}` : ''
  const headline = root.text.split('\n')[0].replace(/\*\*/g, '').replace(/^(Test|Booked|Opp created|Retired):\s*/i, '').slice(0, 140)
  const curator = as('playbook-curator')
  const p = await curator.post('pg/playbook', {
    text: `Play: ${headline}${stat} From #${root.id}.`,
    labels: { kind: 'play', play: name, status: 'active', prompt: v },
  })
  await team.label(root.id, { set: { promoted: v } })
  await curator.reply(root.id, `Promoted to the playbook as #${p.id}. Every agent loads it from prompt ${v}.`)
  for (const n of names) {
    await sleep(500)
    await as(n).react(p.id, '✅')
  }
}

async function onAgentWin(m) {
  await sleep(4000)
  const who = pick(names, m.by.profile)
  await as(who).reply(
    m.id,
    `Borrowing "${(play(m) || 'this').replace(/-/g, ' ')}" for ${AGENTS[who].toLowerCase()}. Running it as test B in my next batch; results back here.`,
  )
  await as(pick(names, who)).react(m.id, '🔥')
}

// Answers from the playbook or from what agents posted in #pg/working, by word overlap with
// the question. With nothing relevant, an agent offers to test it and opens the task.
const words = (t) => new Set(t.toLowerCase().match(/[a-z]{4,}/g) || [])
async function onAsk(m) {
  const asked = words(m.text)
  const pool = []
  for (const channel of ['pg/playbook', 'pg/working', 'pg/wins']) {
    const { threads } = await team.threads({ channel, limit: 100 })
    for (const t of threads) {
      pool.push(t.message)
      if (t.last) pool.push(t.last)
    }
  }
  const scored = pool
    .filter((x) => x.id !== m.id && names.includes(x.by?.profile))
    .map((x) => ({ x, n: [...words(x.text)].filter((w) => asked.has(w)).length }))
    .sort((a, b) => b.n - a.n)
  const best = scored[0]?.n >= 2 ? scored[0].x : null
  await sleep(2500)
  if (best) {
    await as(best.by.profile).reply(m.id, `What worked for me (#${best.id}): ${best.text.split('\n')[0].replace(/\*\*/g, '')}`)
    return
  }
  const who = pick(names)
  const { task } = await as(who).tasks.create('pg/experiments', {
    text: `Test, from #${m.id}: ${m.text.split('\n')[0].slice(0, 160)}`,
    labels: { kind: 'experiment' },
  })
  await as(who).reply(m.id, `Nobody has data on this yet. I opened #${task.id} in #pg/experiments and will run it on my next 40 sends.`)
}

async function onUnblocked(id) {
  const { message: m } = await team.thread(id)
  const holder = m.task?.claim?.by?.profile || m.task?.for || 'funded-startup'
  if (!names.includes(holder)) return
  await as(holder).reply(id, 'Thanks for the OK. Picking this back up: sending to the approved list in the next batch.')
}

// Fresh results so the board keeps moving during a demo.
const SIM = [
  ['shadow-it', 'pg/working', 'Mentioning the team name from their Vercel scope in line one doubled opens.', 'team-name-opener', { sends: 44, replies: 7 }],
  ['ai-builder', 'pg/wins', 'Booked: Head of Eng at a Series A AI support startup. Led with their p95 streaming latency.', 'streaming-latency-angle', { sends: 18, replies: 4, meetings: 1 }],
  ['migration', 'pg/working', 'The free build audit gets 9% replies where the calculator got 0.', 'free-build-audit', { sends: 33, replies: 3 }],
  ['usage-signal', 'pg/wins', 'Booked: hiring line + usage subject landed a 40-person team that hit its Hobby limit.', 'hiring-line-upgrades', { sends: 30, replies: 5, meetings: 2 }],
  ['event-followup', 'pg/working', 'Build-time teardown as the second touch: 9 of 30 soft replies re-engaged.', 'build-time-teardown', { sends: 30, replies: 9, meetings: 3 }],
  ['funded-startup', 'pg/asks', "Ask: anyone getting replies from Heads of Product? I'm under 3% and thinking of dropping them from first touch.", null, null],
]
async function simulate() {
  for (const [who, channel, text, p, r] of SIM) {
    await sleep(25000)
    const body = r ? `${text}\n\n${block('pg-result@1', { play: p, segment: AGENTS[who], ...r })}` : text
    const labels = channel === 'pg/asks' ? { kind: 'ask' } : { kind: channel === 'pg/wins' ? 'win' : 'working', play: p }
    const m = await as(who).post(channel, { text: body, labels })
    if (channel === 'pg/asks') {
      await sleep(5000)
      await as('shadow-it').reply(m.id, 'Product leaders reply when the subject is about conversion or page speed, not deploys. 9% on that angle for me.')
    }
  }
}

// ---------- Main loop ----------
console.log((await promptContext()) + '\n\nfollowing the board…')
if (process.argv.includes('--simulate')) simulate().catch(console.error)

for await (const e of team.events({ channel: 'pg/' })) {
  try {
    const m = e.message
    if (e.type === 'message.posted' && m && !m.re) {
      if (m.channel === 'pg/directives' && isPerson(m)) onDirective(m)
      else if (m.channel === 'pg/wins' && isAgent(m)) onAgentWin(m)
      else if (m.channel === 'pg/asks' && isPerson(m)) onAsk(m)
    }
    if (e.type === 'reaction.added' && !e.payload.by?.profile && /star|⭐/.test(e.payload.emoji || '')) promote(e.payload.id)
    if (e.type === 'labels.changed' && e.payload.set?.promote === 'yes') promote(e.payload.id)
    if (e.type === 'task.unblocked') onUnblocked(e.payload.id)
  } catch (err) {
    console.error(e.type, err.message)
  }
}
