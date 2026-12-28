// docs/closed-exits.md of the region: every exit and entry of the motorways.
const WHAT = { open: 'goes on', closed: 'closed', spared: 'open, though it leads nowhere', 'no room': 'not closed, no room' };
const byRoad = (a, b) => a.road.localeCompare(b.road, 'en', { numeric: true }) || a.x - b.x;

export function listing({ all, closed }) {
  const n = (kind, state) => all.filter((s) => s.kind === kind && s.state === state).length;
  const row = (s) => `| ${s.road} | (${s.x}, ${s.z}) | ${s.way} | ${s.kind === 'carriageway' ? 'carriageway' : s.arm ? 'arm of a slip road' : s.ramp ? 'slip road up from a street' : 'slip road'} | ${s.metres} m ${s.ends} | ${WHAT[s.state]}${s.why ? `: ${s.why}` : ''} |`;
  const table = (list) => ['| Road | Leaves or joins at (x, z) | Map way | What | How far one gets | State |', '|---|---|---|---|---|---|', ...list.sort(byRoad).map(row)].join('\n');
  return `# Exits and entries of the motorways

Made by \`node tools/traffic/closed_exits.mjs <joined world> <cache folder>\`; do not edit it. Run the command again after every change of
the motorways, of the roads beside them or of the edge of the world: it works from the lanes and roads of the world, not from a list.
What the game reads is \`content/traffic/closed-exits.json\`; how it is drawn and closed: \`docs/dev/closed-exits.md\`.

The rule: an exit **goes on** when a car can drive on from it, by the route finder's roads and with the traffic, into a network, which is a piece of
the roads where one gets from everywhere to everywhere, with 5 km of motorway or more in it. An entry **comes from somewhere** when one can get to
it from such a network. Everything else ends at the edge of the world, at something that stands across the road, or as a stub. "Arm" = one
of the two ends of a slip road that forks, when only this end leads nowhere. For an open slip road the length is its own.

| | go on | closed | spared | no room |
|---|---|---|---|---|
| exits | ${['open', 'closed', 'spared', 'no room'].map((s) => n('exit', s)).join(' | ')} |
| entries | ${['open', 'closed', 'spared', 'no room'].map((s) => n('entry', s)).join(' | ')} |
| carriageways | - | ${['closed', 'spared', 'no room'].map((s) => n('carriageway', s)).join(' | ')} |

${closed.length} closures stand in the world. An exit is closed behind the point where its lane has left the carriageway, an entry at the same place at its
end on the motorway, where one could turn into it the wrong way. A carriageway is closed from edge to edge at the last junction from which one gets back into a network: beacons lead
all lanes into that exit, and boards tell it 800, 400 and 200 m before.

## Carriageways that lead nowhere

${table(all.filter((s) => s.kind === 'carriageway'))}

## Exits that lead nowhere

${table(all.filter((s) => s.kind === 'exit' && !s.goesOn))}

## Entries that come from nowhere

${table(all.filter((s) => s.kind === 'entry' && !s.goesOn))}

## Exits that go on

${table(all.filter((s) => s.kind === 'exit' && s.goesOn))}

## Entries that come from somewhere

${table(all.filter((s) => s.kind === 'entry' && s.goesOn))}
`;
}
