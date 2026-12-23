// Draws assets/oss-card-{dark,light}.svg: my open source PRs and reviews as a flow chart.
// Run: GITHUB_TOKEN=... node .github/scripts/oss-card.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const LOGIN = 'njagan04';
const SKIP = ['sudhan2261004/s8-project', 'pragathish07/sales-dashboard']; // college projects, not open source

async function search(q) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: `query($q:String!){search(query:$q,type:ISSUE,first:100){nodes{... on PullRequest{
        state isDraft repository{nameWithOwner name stargazerCount isPrivate}}}}}`,
      variables: { q },
    }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data.search.nodes;
}

const repos = new Map();
const repo = (r) =>
  repos.get(r.nameWithOwner) ??
  repos.set(r.nameWithOwner, { full: r.nameWithOwner, name: r.name, stars: r.stargazerCount, merged: 0, open: 0, reviews: 0 }).get(r.nameWithOwner);
const keep = (pr) => !pr.repository.isPrivate && !SKIP.includes(pr.repository.nameWithOwner);

for (const pr of await search(`is:pr author:${LOGIN} -user:${LOGIN}`)) {
  if (!keep(pr) || pr.isDraft) continue;
  if (pr.state === 'MERGED') repo(pr.repository).merged++;
  else if (pr.state === 'OPEN') repo(pr.repository).open++;
}
for (const pr of await search(`is:pr reviewed-by:${LOGIN} -author:${LOGIN} -user:${LOGIN}`)) {
  if (keep(pr)) repo(pr.repository).reviews++;
}

const list = [...repos.values()]
  .filter((r) => r.merged + r.open + r.reviews)
  .sort((a, b) => b.merged - a.merged || b.reviews - a.reviews || b.stars - a.stars);
const total = (k) => list.reduce((n, r) => n + r[k], 0);

const kfmt = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : `${n}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const stats = (r) =>
  [`★${kfmt(r.stars)}`, r.merged && `${r.merged} merged`, r.open && `${r.open} open`, r.reviews && plural(r.reviews, 'review')]
    .filter(Boolean)
    .join(' · ');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const width = (title, sub) => Math.max(150, title.length * 8.5, sub.length * 6.7) + 32; // ponytail: estimated text width, no font metrics

const THEMES = {
  // GitHub's own dark palette (Primer), so the card sits flush on the profile page
  dark: { bg: '#0d1117', box: '#161b22', edge: '#30363d', line: '#3d444d', title: '#e6edf3', text: '#8b949e', accent: '#2bc4ab' },
  light: { bg: '#ffffff', box: '#f3f6fa', edge: '#d0d7de', line: '#c3ccd6', title: '#1f2328', text: '#57606a', accent: '#0f9d8a' },
};

function card(t) {
  const W = 980, ROW = 92, TOP = 70, BOX_H = 56;
  const left = list.filter((_, i) => i % 2 === 0);
  const right = list.filter((_, i) => i % 2 === 1);
  const H = TOP + Math.max(left.length, right.length, 1) * ROW + 30;
  const cx = W / 2, cy = TOP + (H - TOP - 30) / 2;
  const hubSub = [plural(total('merged'), 'merged PR'), total('open') && `${total('open')} open`, total('reviews') && plural(total('reviews'), 'review')]
    .filter(Boolean)
    .join(' · ');
  const hubW = width(LOGIN, hubSub);

  const box = (x, y, w, title, sub, hub = false) => `
  <g transform="translate(${x},${y})">
    <rect width="${w}" height="${BOX_H}" rx="4" fill="${t.box}" stroke="${hub ? t.accent : t.edge}" ${hub ? 'filter="url(#glow)"' : ''}/>
    <text x="${w / 2}" y="24" class="t">${esc(title)}</text>
    <text x="${w / 2}" y="42" class="s">${esc(sub)}</text>
  </g>`;

  let edges = '', boxes = '';
  const side = (items, isLeft) => {
    const y0 = cy - ((items.length - 1) * ROW) / 2;
    items.forEach((r, i) => {
      const sub = stats(r), w = width(r.name, sub);
      const y = y0 + i * ROW, x = isLeft ? 60 : W - 60 - w;
      const ex = isLeft ? x + w : x, hx = isLeft ? cx - hubW / 2 : cx + hubW / 2;
      const mx = (ex + hx) / 2;
      const d = `M${ex},${y} C${mx},${y} ${mx},${cy} ${hx},${cy}`;
      const live = r.merged > 0;
      edges += `\n  <path d="${d}" class="${live ? 'l' : 'l o'}"/>`;
      if (live) edges += `\n  <path d="${d}" pathLength="1000" class="p" style="animation-delay:-${(i * 0.9).toFixed(1)}s"/>`;
      boxes += box(x, y - BOX_H / 2, w, r.name, sub);
    });
  };
  side(left, true);
  side(right, false);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="-apple-system,Segoe UI,Helvetica,Arial,sans-serif">
  <title>Open source contributions by ${LOGIN}</title>
  <style>
    .t { fill: ${t.title}; font-size: 14px; font-weight: 600; text-anchor: middle }
    .s { fill: ${t.accent}; font: 11px ui-monospace,SFMono-Regular,Consolas,monospace; text-anchor: middle }
    .h { fill: ${t.title}; font-size: 16px; font-weight: 600 }
    .l { fill: none; stroke: ${t.line}; stroke-width: 1.5 }
    .o { stroke-dasharray: 4 5 }
    .p { fill: none; stroke: ${t.accent}; stroke-width: 2; stroke-linecap: round; stroke-dasharray: 90 910; animation: flow 3.2s linear infinite }
    @keyframes flow { from { stroke-dashoffset: 1000 } to { stroke-dashoffset: 0 } }
    @media (prefers-reduced-motion: reduce) { .p { animation: none } }
  </style>
  <defs><filter id="glow" x="-30%" y="-50%" width="160%" height="200%"><feDropShadow dx="0" dy="0" stdDeviation="6" flood-color="${t.accent}" flood-opacity="0.45"/></filter></defs>
  <rect width="100%" height="100%" rx="8" fill="${t.bg}"/>
  <text x="32" y="40" class="h">Open source contributions</text>${edges}${boxes}${box(cx - hubW / 2, cy - BOX_H / 2, hubW, LOGIN, hubSub, true)}
</svg>
`;
}

mkdirSync('assets', { recursive: true });
for (const [name, t] of Object.entries(THEMES)) writeFileSync(`assets/oss-card-${name}.svg`, card(t));

// README images can't hold links, so each repo gets a text link under the card: its PRs, filtered to mine.
const links = list
  .map((r) => `<a href="https://github.com/${r.full}/pulls?q=is%3Apr+author%3A${LOGIN}">${esc(r.name)}</a>`)
  .join(' · ');
const readme = readFileSync('README.md', 'utf8');
writeFileSync(
  'README.md',
  readme.replace(
    /(<!-- oss-links:start -->)[\s\S]*?(<!-- oss-links:end -->)/,
    `$1\n<p align="center">My pull requests in ${links}</p>\n$2`,
  ),
);
console.log(list.map((r) => `${r.name}: ${stats(r)}`).join('\n'));
