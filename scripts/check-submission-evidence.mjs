import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const source = new URL('app/src/lib/pusaka/recordedDemo.ts', root).href;
// Node 22.12 supports type stripping with this flag, without app dependencies.
const { recordedLoops, recordedPlan } = JSON.parse(execFileSync(process.execPath, [
  '--experimental-strip-types', '--disable-warning=ExperimentalWarning', '--input-type=module', '--eval',
  `import { recordedLoops, recordedPlan } from ${JSON.stringify(source)};
   process.stdout.write(JSON.stringify({ recordedLoops, recordedPlan }));`,
], { encoding: 'utf8' }));

const chains = {
  base: { id: 84532, name: 'Base Sepolia (84532)', explorers: ['https://sepolia.basescan.org', 'https://base-sepolia.blockscout.com'] },
  lasna: { id: 5318007, name: 'Reactive Lasna (5318007)', explorers: ['https://lasna.reactscan.net'] },
  unichain: { id: 1301, name: 'Unichain Sepolia (1301)', explorers: ['https://unichain-sepolia.blockscout.com'] },
};

const deployment = [
  ['PusakaRegistry', 'base', '0x0BCC409C825232318e24e9cA5203E3D64BD10832', 'VITE_REGISTRY_ADDRESS'],
  ['PlanDeployer', 'base', '0xe56DF942bb24D2E257207F5fcE5D61FE1f3DB9d4'],
  ['PusakaPlan', 'base', recordedPlan],
  ['SatelliteFactory', 'unichain', '0xd0727F792300c8Bd25a29fd00A181297CEcE94E5', 'VITE_SATELLITE_FACTORY_ADDRESS'],
  ['SatelliteVault', 'unichain', '0xCCBF89B88eFd5975D809408Cc4C7b62BbD1d109D'],
  ['PusakaReactive', 'lasna', '0xE6d902B18B6F2De6063b54af308F0B4b6AD53538', 'VITE_REACTIVE_ADDRESS'],
];

const loops = [
  { kind: 'vault', table: 'Vault on Unichain', deck: 'Vault on Unichain' },
  { kind: 'heartbeat', table: 'Proof of life', deck: 'Proof of life' },
  { kind: 'claim', table: 'Claim', deck: 'Inactivity claim' },
  { kind: 'payout', table: 'Payout', deck: 'Payout on Base' },
  { kind: 'satellite', table: 'Cross-chain payout', deck: 'Payout continues on Unichain' },
].map((loop) => ({
  ...loop,
  legs: ['origin', 'reactive', 'callback'].map((role) => ({
    ...recordedLoops[loop.kind][role],
    role,
  })),
}));

const legs = loops.flatMap((loop) => loop.legs);
const hashes = new Set(legs.map(({ hash }) => hash.toLowerCase()));
assert.equal(hashes.size, 14, 'The recorded run must contain 14 distinct transactions');
assert.deepEqual(recordedLoops.payout.callback, recordedLoops.satellite.origin,
  'The Base payout callback must also be the Unichain payout origin');

// The demo film shows a second plan, run live in one take on 4 Dec 2026 (Preparation/demo-video-script.md).
const videoDuration = '2 min 38 sec';
const videoUrl = 'https://youtu.be/yb8kCEI-mPE';
const filmRun = {
  plan: '0x89e16785fD3C3E38f873caEC5BDcDf0170e4190a',
  legs: [
    ['Plan registered and funded', 'base', '0xa517c31e64e49d0e144dbad0e939fe66a94d1489e79c834b4030ec68b28951fa'],
    ['Vault built by Reactive', 'unichain', '0xc1d9a9179af74f14e572b8bb3d2f97f3dfbe34279632cccb825bfd352a6ff842'],
    ['USDC pledged', 'unichain', '0xe6f499dcef2644e0adca15a97e45623150f7de64727489d6a7310e21de32e392'],
    ['0.5 USDC sent to Account 2', 'unichain', '0xfd934ad0e60df4ef0f9d133aa3530b00ed745ad1f054994ab08c40cea93760ab'],
    ['Clock restarted by Reactive', 'base', '0x2f120f7c236fb38ac61fa91144a1250358a9f4fab995f9aaaadb27ab1958fd68'],
    ['Claim opened by Reactive', 'base', '0x423e64a675e27eb874613bc6de5e5fc63f9b278a780d10af5bcea3db61b7b110'],
    ['Heirs paid on Base', 'base', '0x73a77a1028152df04315df7040b5087eafee8a0db20d7ff256df64481aec5322'],
    ['Reactive\'s reaction to the Base payout', 'lasna', '0x3dd86a2c57068af59f549068098c4abb2ff1dfc65bb1bfcb87078a244a3d449e'],
    ['Heirs paid on Unichain', 'unichain', '0x7fa34effd1762cea324d28a3b84ac91c2eccff3bcadd4b6595cd814a0c6ea974'],
  ].map(([role, chain, hash]) => ({ role, chain, hash })),
};
const filmHashes = new Set(filmRun.legs.map(({ hash }) => hash.toLowerCase()));
assert.equal(filmHashes.size, filmRun.legs.length, 'The film run must list distinct transactions');
assert(![...filmHashes].some((hash) => hashes.has(hash)), 'The film run and the recorded run must not share transactions');

const files = [
  ['README.md', 'table'],
  ['Preparation/dorahacks-build.md', 'table'],
  ['Preparation/demo-video-script.md', 'film'],
  ['Preparation/pitch-deck.md', 'deck'],
];

// Include abbreviated IDs so that a stale reference without a link is caught.
const superseded = /\b0x(?:7a1e755b|bf5c35ba|3f8433bd|d1c06f66|f3cdce43|81bb9d74|0874cc3f|737df50d|ea430095|ace4f13a|0d9e70d7|3a69416d|6958485c|7ea2fcfe|5ce2d7a6|e494417f|b88e8333|c811c6f5|29933022|84aefe04|64eb3b54|8e37aa11|1b11d5f9|a8abc097)/i;

function links(content) {
  return Array.from(content.matchAll(/\[([^\]\r\n]+)\]\((https?:\/\/[^\s)]+)\)/g), ([, label, href]) => ({
    label,
    url: new URL(href),
  }));
}

function txLinks(content) {
  return links(content).filter(({ url }) => url.pathname.startsWith('/tx/'));
}

function markdownSection(lines, title) {
  const start = lines.indexOf(`## ${title}`);
  assert(start >= 0, `Missing ${title} section`);
  const end = lines.findIndex((line, index) => index > start && line.startsWith('## '));
  return lines.slice(start + 1, end < 0 ? lines.length : end).join('\n');
}

function checkLeg({ url }, expected, context, explorers = chains[expected.chain].explorers) {
  const { hash, role } = expected;
  assert(explorers.includes(url.origin), `${context} ${role} must link to ${chains[expected.chain].name}`);
  assert.equal(url.pathname.toLowerCase(), `/tx/${hash.toLowerCase()}`,
    `${context} ${role} must link to ${hash}`);
}

function checkSequence(content, expected, title) {
  const actual = txLinks(content);
  assert.equal(actual.length, expected.length, `${title} must contain ${expected.length} transaction links`);
  actual.forEach((link, index) => checkLeg(link, expected[index], title));
}

function checkDeployment(lines, file) {
  for (const [role, chain, address, config] of deployment) {
    const rows = lines.filter((line) => line.startsWith(`| \`${role}\` |`));
    assert.equal(rows.length, 1, `Expected one deployment row for ${role}`);
    const [, , network, addressCell] = rows[0].split('|');
    assert.equal(network.trim(), chains[chain].name, `${role} must be on ${chains[chain].name}`);
    const primary = links(addressCell)[0];
    assert.equal(primary?.label.toLowerCase(), `\`${address.toLowerCase()}\``, `${role} must show ${address}`);
    for (const { url } of links(rows[0])) {
      const path = url.pathname.toLowerCase();
      const explorerLink = chains[chain].explorers.includes(url.origin) && path === `/address/${address.toLowerCase()}`;
      const sourcifyLink = url.origin === 'https://repo.sourcify.dev' && path === `/${chains[chain].id}/${address.toLowerCase()}`;
      assert(explorerLink || sourcifyLink, `${role} must link to ${address} on ${chains[chain].name}`);
    }
    if (file === 'README.md' && config) {
      const settings = lines.filter((line) => line.startsWith(`${config}=`));
      assert.deepEqual(settings.map((line) => line.toLowerCase()), [`${config}=${address}`.toLowerCase()],
        `${config} must be set to ${address}`);
    }
  }
}

function checkSubmissionChecklist(content, lines) {
  const section = markdownSection(lines, 'Submission checklist');
  const repository = 'https://github.com/astrorehan/pusaka-reactive';
  const replay = 'https://pusaka.space/demo';

  assert.match(section, /\*\*Public repository URL:\*\*/, 'Missing public repository checklist entry');
  assert(links(section).some(({ url }) => url.href === repository),
    `Submission checklist must link to ${repository}`);

  assert.match(section, /\*\*Deployed addresses:\*\*/, 'Missing deployed addresses checklist entry');
  for (const [role, chain, address] of deployment) {
    assert(section.toLowerCase().includes(address.toLowerCase()),
      `Submission checklist must show the ${role} address`);
    assert(links(section).some(({ url }) => chains[chain].explorers.includes(url.origin)
      && url.pathname.toLowerCase() === `/address/${address.toLowerCase()}`),
    `Submission checklist must link the ${role} address`);
  }

  assert.match(section, /\*\*Five loop transaction hashes:\*\*/,
    'Missing five loop transaction hashes checklist entry');
  for (const loop of loops) {
    const row = section.split(/\r?\n/).find((line) => line.includes(`| ${loop.table} |`));
    assert(row, `Submission checklist is missing the ${loop.table} loop`);
    assert.deepEqual(row.toLowerCase().match(/\b0x[\da-f]{64}\b/g), loop.legs.map(({ hash }) => hash.toLowerCase()),
      `${loop.table} checklist hashes must follow origin, reaction, and callback order`);
  }

  assert.match(section, /\*\*Demo video artifact and duration:\*\*/,
    'Missing demo video checklist entry');
  assert(section.includes(`](${videoUrl})`), 'Submission checklist must link the demo video on YouTube');
  assert(section.includes(videoDuration), `Submission checklist must state the demo duration (${videoDuration})`);

  assert.match(section, /\*\*Official deadline:\*\*/, 'Missing official deadline checklist entry');
  assert(section.includes('5 Dec 2026, 20:00 UTC (6 Dec 2026, 03:00 WIB)'),
    'Submission checklist must state the official deadline');

  assert.match(section, /\*\*Judge replay URL:\*\*/, 'Missing judge replay checklist entry');
  assert(links(section).some(({ url }) => url.href === replay),
    `Submission checklist must link to ${replay}`);
}

function checkVideoRow(lines) {
  const rows = lines.filter((line) => line.startsWith('| **Demo video** |'));
  assert.equal(rows.length, 1, 'Expected one demo video row');
  assert(rows[0].includes(`](${videoUrl})`), 'The demo video row must link the demo video on YouTube');
  assert(rows[0].includes(videoDuration), `The demo video row must state the duration (${videoDuration})`);
}

function checkDocument(content, file, layout) {
  const lines = content.split(/\r?\n/);
  const obsolete = content.match(superseded);
  assert(!obsolete, `Superseded run identifier ${obsolete?.[0]}`);
  assert(!/\bWETH payments\b/i.test(content), 'The recorded payouts were in native ETH');
  for (const [hash] of content.matchAll(/\b0x[\da-f]{64}\b/gi)) {
    assert(hashes.has(hash.toLowerCase()), `Transaction ${hash} is outside the recorded run`);
  }
  for (const [, address] of content.matchAll(/\/plan\/(0x[\da-f]{40})\b/gi)) {
    assert.equal(address.toLowerCase(), recordedPlan.toLowerCase(), `Plan links must point to ${recordedPlan}`);
  }

  for (const loop of loops) {
    const title = loop[layout];
    const prefix = layout === 'deck' ? `- **${title}.**` : `| ${title} |`;
    const group = lines.find((line) => line.startsWith(prefix));
    assert(group, `Missing ${title} evidence`);
    checkSequence(group, loop.legs, title);
  }
  assert.equal(txLinks(content).length, legs.length, 'Unexpected transaction links outside the five loops');
  if (layout === 'table') checkDeployment(lines, file);
  if (file === 'README.md') checkVideoRow(lines);
  if (file === 'Preparation/dorahacks-build.md') checkSubmissionChecklist(content, lines);
}

// The film's script cites the live run it shows, in the order it happens, and the same runtime as the README.
function checkFilmScript(content) {
  const obsolete = content.match(superseded);
  assert(!obsolete, `Superseded run identifier ${obsolete?.[0]}`);
  assert(content.includes(`**Runtime ${videoDuration}.**`), `The video script must state its runtime (${videoDuration})`);
  for (const [hash] of content.matchAll(/\b0x[\da-f]{64}\b/gi)) {
    assert(filmHashes.has(hash.toLowerCase()), `Transaction ${hash} is outside the filmed run`);
  }
  const plans = Array.from(content.matchAll(/\/plan\/(0x[\da-f]{40})\b/gi), ([, address]) => address.toLowerCase());
  assert(plans.length > 0, 'The video script must link the filmed plan');
  for (const address of plans) {
    assert.equal(address, filmRun.plan.toLowerCase(), `Plan links must point to ${filmRun.plan}`);
  }
  checkSequence(content, filmRun.legs, 'The filmed run');
}

for (const [file, layout] of files) {
  try {
    const content = readFileSync(new URL(file, root), 'utf8');
    if (layout === 'film') {
      checkFilmScript(content);
      console.log(`${file}: filmed run, ${filmRun.legs.length} transactions, runtime ${videoDuration}`);
      continue;
    }
    checkDocument(content, file, layout);
    const addresses = layout === 'table' ? `, ${deployment.length} deployment addresses` : '';
    console.log(`${file}: ${legs.length} legs, ${hashes.size} distinct transactions${addresses}`);
  } catch (error) {
    if (error.code === 'ENOENT' && file !== 'README.md') {
      console.log(`${file}: absent (local draft)`);
    } else {
      console.error(`${file}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}
