// What hangs on the pinboard, and the work history on the laptop.
// BOARD: hackathon builds first (group 'hack', oldest first), then contest pieces (group 'contest'). Every link was
// opened signed out on 13 Dec 2026. `result` says how far a piece got in its event: "Submitted" and "Entered" are the
// ones that were sent in; "Built", "In build" and "Template" are pieces made for an event and NOT submitted (his own
// word on 13 Dec 2026: "It was built but didn't submit"), so they must never be labelled as entries. `tone` picks the
// label colour: Top (a placing; `won: true` marks one that judges awarded), Entered, Review (still in build), Made (built, not sent in). `ar` is the cover's width over its height; `clip: false` marks a piece with no clip, and
// `card: true` one with no picture either (it hangs as a typed index card). `kind: 'film'` marks a film. `tag` is the
// event's short name for the caption under a print; a contest piece shows its `set` there.
window.BOARD = [
  { slug: 'nova-memory', group: 'hack', tag: 'Qwen Cloud', name: 'Nova Memory', event: 'Global AI Hackathon Series with Qwen Cloud', when: 'Jul 2026', result: 'Built', tone: 'Made', ar: 16 / 9,
    line: 'A brain-inspired memory engine for AI agents, shown through a small game whose station AI remembers you across days.',
    url: 'https://youtu.be/87sElchZMHo', cta: 'Watch the demo' },
  { slug: 'tally', group: 'hack', tag: 'Nebius × NVIDIA', name: 'Tally', event: 'Nebius × NVIDIA Global AI Hackathon', when: 'Sep 2026', result: 'Built', tone: 'Made', ar: 16 / 9,
    line: 'Cost-aware evaluation for coding agents: the same ranking for a fraction of the tokens, with the receipt.',
    url: 'https://jrkrishh.github.io/tally/', cta: 'Open the live demo' },
  { slug: 'classiq', group: 'hack', name: 'Logo phase oracle', event: 'Classiq Quantum Circuit Challenge', when: 'Sep 2026', result: '6th', tone: 'Top', clip: false, card: true,
    line: 'A phase oracle for a 64 by 64 logo on 12 qubits, ranked by circuit depth: depth 109, sixth on the board, one tiebreak outside the five prizes.',
    url: null },
  { slug: 'biohub', group: 'hack', name: 'Cell tracking in 3D', event: 'Kaggle: Biohub cell tracking', when: 'Sep 2026', result: '121 of 4,019', tone: 'Top', clip: false, card: true,
    line: 'A 3D cell-tracking competition: 121st of 4,019 on the final public leaderboard.',
    url: null },
  { slug: 'nexq', group: 'hack', tag: 'Lovable', name: 'Nexq', event: 'Lovable Challenge on Contra', when: 'Oct 2026', result: 'Submitted', tone: 'Entered', ar: 16 / 9,
    line: 'Walk in or book: a barbershop booking page and queue that answers "can I book with you?" from the real diary, so the owner keeps cutting.',
    url: 'https://nexq.lovable.app', cta: 'Open Nexq' },
  { slug: 'teamloop', group: 'hack', tag: 'neatHack', name: 'TeamLoop', event: 'neatHack by Neatlogs', when: 'Oct 2026', result: 'Built', tone: 'Made', ar: 16 / 9,
    line: 'A crew of AI bots that runs multi-step chores on your laptop, on free models, and asks before it acts as you. Built over one weekend by a team of two.',
    url: 'https://x.com/Boopathiraja/status/2109654881942569421', cta: 'See the demo post on X' },
  { slug: 'super-agents', group: 'hack', tag: 'Nebius × NVIDIA', name: 'Super Agents', event: 'Nebius × NVIDIA Global AI Hackathon', when: 'Oct 2026', result: 'In build', tone: 'Review', ar: 16 / 9,
    line: "Your team's AI coding agents on one page: every Claude Code and Codex session becomes live progress per task.",
    url: 'https://teamloop.vercel.app', cta: 'Open the site' },
  { slug: 'mise', group: 'hack', tag: 'Base44', name: 'Mise', event: 'Base44 Challenge on Contra', when: 'Oct 2026', result: 'Built', tone: 'Made', ar: 16 / 9, clip: false,
    line: 'A recipe app for half-folded phones: paste a recipe and it becomes a cooking ticket with steps, timers and a shopping list.',
    url: 'https://countertop-cook-b3a616c4.base44.app', cta: 'Open Mise' },
  { slug: 'hack-shield', group: 'hack', name: 'Hack Shield', event: 'White Circle Halo Competition', when: 'Dec 2026', result: '2nd place', tone: 'Top', won: true, clip: false, card: true,
    line: 'A small open model, fine-tuned to allow or block each action an AI agent proposes. 2nd place in the Hugging Face post-training track, by a team of two.',
    url: 'https://huggingface.co/spaces/NotoriousYang/hackshield-writeup', cta: 'Read the writeup' },

  { slug: 'cloth-room', group: 'contest', set: 'Squarespace', name: 'Cloth Room', event: 'Squarespace × Contra: Build the Future', when: 'Dec 2026', result: 'Entered', tone: 'Entered', ar: 16 / 9, big: true,
    line: 'A concept clothing shop on Squarespace where every garment hangs on a rail as live cloth, cut from a flat product photo.',
    url: 'https://contra.com/community/HZELW7pW', cta: 'See the entry on Contra' },
  { slug: 'take-47', group: 'contest', set: 'Figma Weave', kind: 'film', name: 'TAKE 47', event: 'Figma Weave Challenge on Contra', when: 'Dec 2026', result: 'Entered', tone: 'Entered', ar: 16 / 9,
    line: 'A ball of clay on a tiny clay film set has one direction: roll. It keeps turning into blockbusters instead.',
    url: 'https://contra.com/community/eeMLE8uD-take-47-a-clay-balls-chaotic', cta: 'Watch on Contra' },
  { slug: 'from-clay', group: 'contest', set: 'Figma Weave', kind: 'film', name: 'FROM CLAY', event: 'Figma Weave Challenge on Contra', when: 'Dec 2026', result: 'Entered', tone: 'Entered', ar: 16 / 9,
    line: 'One ball of clay, one patch of ground, four billion years: a locked-camera time-lapse.',
    url: 'https://contra.com/community/mCXyMWsj-from-clay-a-locked-camera-ai-time-lapse', cta: 'Watch on Contra' },
  { slug: 'mann', group: 'contest', set: 'Figma Weave', kind: 'film', name: 'MANN', event: 'Figma Weave Challenge on Contra', when: 'Dec 2026', result: 'Entered', tone: 'Entered', ar: 16 / 9,
    line: "A clay pot's journey from the wheel to the market, broken, and back to earth.",
    url: 'https://contra.com/community/Hf9FkpK3-mann-a-clay-pots-journey-from', cta: 'Watch on Contra' },
  ...[
    ['event-ticket', 'Event Ticket', 1, 'A ticket that flips, tears along its perforation and takes an ADMITTED stamp.'],
    ['vinyl-release', 'Vinyl Release', 1, 'An "out now" card with a turntable deck and a spinning record.'],
    ['now-playing', 'Now Playing', 0.8, 'A music-player card: colour floods in and the waveform rises.'],
    ['paper-invite', 'Paper Invitation', 0.8, 'A wedding invitation that folds open into a paper pop-up.'],
    ['just-listed', 'Just Listed', 0.8, 'A property card in a house-shaped frame.'],
    ['year-in-review', 'Year in Review', 0.5625, 'A five-scene vertical recap of a product year.'],
    ['match-day', 'Match Day', 0.8, 'A football fixture poster under floodlights.', 'Entered'],
    ['starting-soon', 'Starting Soon', 16 / 9, 'A retro CRT "starting soon" screen for streamers, in six channel versions.'],
    ['order-tracker', 'Order Tracker', 250 / 542, 'A food-delivery order tracker: the rider moves along the map as the stages tick over.'],
    ['isometric-hero', 'Isometric Hero', 16 / 9, 'A seamless isometric data-factory loop for a website hero.'],
    ['kolam-greeting', 'Kolam Greeting', 0.8, 'One unbroken line draws a kolam for a festival greeting.'],
    ['snow-globe', 'Snow Globe', 0.8, 'A papercut snow-globe diorama for the season.'],
    ['drink-can', 'Drink Can Ad', 0.8, 'A drink-can advert whose label wraps round the can as it spins.'],
  ].map(([slug, name, ar, line, result]) => ({ slug, group: 'contest', set: 'SVGator', name, event: 'Contra × SVGator Challenge', when: 'Oct 2026',
    result: result || 'Template', tone: result ? 'Entered' : 'Made', ar, small: true, line: line + ' An animated template made in SVGator.', url: null })),
];
// Contract work, newest first. Both are still on: his word on 13 Dec 2026 was that the project is done and he is
// waiting for the next one. So each shows the month it began, and `status` says where it stands now.
window.HISTORY = [
  { org: 'Handshake AI', role: 'AI Evaluation Engineer, coding-agent benchmarks', terms: 'Contract', when: 'Since Jul 2026', status: 'between projects',
    line: 'Hard command-line benchmark tasks for Terminal-Bench 2 (Harbor) that measure what coding agents can really do: the task spec, a reference solution and an independent verifier in Python, Docker and pytest, with difficulty measured over repeated agent runs.' },
  { org: 'AfterQuery', role: 'SWE Expert and Reviewer', terms: 'Contract', when: 'Since Aug 2026', status: 'between projects',
    line: "Bug-fix tasks for AI coding agents, built from small web apps: the bug report, hidden tests and a reference fix. Later reviewed other experts' tasks." },
];
