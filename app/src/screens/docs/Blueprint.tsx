// "Who touches what": the whole system on one dotted sheet. Wide screens get a 1080 × 560 drawing with the three
// chains side by side; narrow ones get a tall drawing with the same pieces stacked, so nothing scrolls sideways.
// Colours come from the theme tokens. The numbered legend below repeats every step in plain text.
import { useId } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { ChainGlyph } from '../../components/ChainMark';
import type { Network } from '../../lib/pusaka/types';

/** `at`: where the label starts, when lines would cross it at the default spot. */
interface Zone { x: number; y: number; w: number; h: number; label: string; chain?: Network; at?: number }
interface Box { x: number; y: number; w: number; h: number; title: string; sub: string; sub2?: string; tone?: 'key' | 'pay' }
type EdgeKind = 'flow' | 'watch' | 'pay' | 'thin';
interface Edge { d: string; kind: EdgeKind }
interface Note { x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end'; tone?: 'pay' }
/** `begin`: how far into its loop a bead already is, so the beads never start together or from the corner. */
interface Bead { path: string; kind: 'flow' | 'pay'; dur: number; begin?: number }

interface Layout {
  wide: boolean; w: number; h: number; title: string; type: { title: number; sub: number; zone: number };
  zones: Zone[]; boxes: Box[]; edges: Edge[]; notes: Note[]; steps: [number, number, number][]; beads: Bead[];
}

const WIDE: Layout = {
  wide: true, w: 1080, h: 560, title: 'FIG · WHO TOUCHES WHAT — ONE PLAN, THREE CHAINS',
  type: { title: 15.5, sub: 11.5, zone: 11.5 },
  zones: [
    { x: 24, y: 60, w: 206, h: 428, label: 'YOU & FAMILY' },
    { x: 256, y: 60, w: 264, h: 428, label: 'BASE SEPOLIA', chain: 'base' },
    { x: 546, y: 60, w: 220, h: 428, label: 'REACTIVE LASNA', chain: 'lasna' },
    { x: 792, y: 60, w: 264, h: 428, label: 'UNICHAIN SEPOLIA', chain: 'unichain' },
  ],
  boxes: [
    { x: 44, y: 118, w: 166, h: 64, title: 'Owner wallet', sub: 'signs once' },
    { x: 44, y: 240, w: 166, h: 64, title: 'Trusted contacts', sub: '2 of 3 open a claim' },
    { x: 44, y: 370, w: 166, h: 64, title: 'Heirs', sub: 'paid on both chains', tone: 'pay' },
    { x: 276, y: 118, w: 224, h: 64, title: 'PusakaRegistry', sub: 'createPlan()' },
    { x: 276, y: 236, w: 224, h: 72, title: 'PusakaPlan + vault', sub: 'the rules · ETH, WETH, USDC', tone: 'key' },
    { x: 276, y: 370, w: 224, h: 64, title: 'Callback proxy', sub: 'fee reserve pays callbacks' },
    { x: 566, y: 118, w: 180, h: 190, title: 'PusakaReactive', sub: 'subscriptions', sub2: 'one callback per event' },
    { x: 566, y: 370, w: 180, h: 64, title: 'Lasna cron', sub: 'every 2 min to 3 h' },
    { x: 812, y: 118, w: 224, h: 64, title: 'SatelliteFactory', sub: 'deployFor()' },
    { x: 812, y: 236, w: 224, h: 72, title: 'SatelliteVault', sub: 'same split · payout()' },
    { x: 812, y: 370, w: 224, h: 64, title: 'Callback proxy', sub: 'fee reserve pays callbacks' },
  ],
  edges: [
    { d: 'M210 150H270', kind: 'flow' },
    { d: 'M388 182V230', kind: 'thin' },
    { d: 'M210 272H270', kind: 'thin' },
    { d: 'M500 150H560', kind: 'watch' },
    { d: 'M500 262H560', kind: 'watch' },
    { d: 'M812 262H752', kind: 'watch' },
    { d: 'M566 290C536 290 534 402 506 402', kind: 'flow' },
    { d: 'M388 370V314', kind: 'flow' },
    { d: 'M656 370V314', kind: 'thin' },
    { d: 'M746 290C776 290 778 402 806 402', kind: 'flow' },
    { d: 'M924 370V314', kind: 'flow' },
    { d: 'M924 182V230', kind: 'thin' },
    { d: 'M276 296C244 296 246 402 216 402', kind: 'pay' },
    { d: 'M1036 272H1046V522H127V440', kind: 'pay' },
  ],
  notes: [
    { x: 396, y: 211, text: 'deploys' },
    { x: 932, y: 211, text: 'creates' },
    { x: 664, y: 346, text: 'ticks' },
    { x: 240, y: 262, text: 'confirm', anchor: 'middle' },
    { x: 388, y: 462, text: 'heartbeat · trigger · finalize', anchor: 'middle' },
    { x: 924, y: 462, text: 'deployFor · payout', anchor: 'middle' },
    { x: 586, y: 514, text: 'THE SAME SHARES, PAID ON UNICHAIN', anchor: 'middle', tone: 'pay' },
  ],
  steps: [[1, 240, 150], [2, 530, 150], [3, 533, 346], [4, 779, 346], [5, 247, 349]],
  beads: [
    { path: 'M210 150H388V236', kind: 'flow', dur: 3.2 },
    { path: 'M566 290C536 290 534 402 506 402H388V308', kind: 'flow', dur: 3.6, begin: 0.8 },
    { path: 'M746 290C776 290 778 402 806 402H924V308', kind: 'flow', dur: 3.6, begin: 2 },
    { path: 'M276 296C244 296 246 402 216 402', kind: 'pay', dur: 2.6, begin: 1.2 },
    { path: 'M1036 272H1046V522H127V440', kind: 'pay', dur: 6.5, begin: 2.4 },
  ],
};

const TALL: Layout = {
  wide: false, w: 360, h: 744, title: 'FIG · WHO TOUCHES WHAT',
  type: { title: 13.5, sub: 10.5, zone: 10.5 },
  zones: [
    { x: 8, y: 40, w: 332, h: 92, label: 'YOU & FAMILY' },
    { x: 8, y: 164, w: 332, h: 106, label: 'BASE SEPOLIA', chain: 'base', at: 110 },
    { x: 8, y: 356, w: 332, h: 96, label: 'REACTIVE LASNA', chain: 'lasna', at: 78 },
    { x: 8, y: 520, w: 332, h: 106, label: 'UNICHAIN SEPOLIA', chain: 'unichain', at: 72 },
  ],
  boxes: [
    { x: 22, y: 74, w: 144, h: 48, title: 'Owner wallet', sub: 'signs once' },
    { x: 182, y: 74, w: 144, h: 48, title: 'Trusted contacts', sub: '2 of 3 open a claim' },
    { x: 22, y: 198, w: 144, h: 52, title: 'PusakaRegistry', sub: 'createPlan()' },
    { x: 182, y: 198, w: 144, h: 52, title: 'PusakaPlan + vault', sub: 'the rules', tone: 'key' },
    { x: 22, y: 390, w: 304, h: 50, title: 'PusakaReactive', sub: 'subscriptions + cron ticks' },
    { x: 22, y: 554, w: 144, h: 52, title: 'SatelliteFactory', sub: 'deployFor()' },
    { x: 182, y: 554, w: 144, h: 52, title: 'SatelliteVault', sub: 'same split · payout()' },
    { x: 22, y: 676, w: 304, h: 52, title: 'Heirs', sub: 'the same shares on both chains', tone: 'pay' },
  ],
  edges: [
    { d: 'M94 122V192', kind: 'flow' },
    { d: 'M166 224H176', kind: 'thin' },
    { d: 'M254 122V192', kind: 'thin' },
    { d: 'M60 250V384', kind: 'watch' },
    { d: 'M254 390V256', kind: 'flow' },
    { d: 'M300 554V446', kind: 'watch' },
    { d: 'M174 440V486H56V548', kind: 'flow' },
    { d: 'M174 486H240V548', kind: 'flow' },
    { d: 'M166 580H176', kind: 'thin' },
    { d: 'M254 606V670', kind: 'pay' },
    { d: 'M326 224H350V702H332', kind: 'pay' },
  ],
  notes: [
    { x: 238, y: 310, text: 'heartbeat · trigger ·', anchor: 'end' },
    { x: 238, y: 324, text: 'finalize', anchor: 'end' },
    { x: 66, y: 508, text: 'deployFor' },
    { x: 248, y: 508, text: 'payout' },
  ],
  steps: [[1, 94, 148], [2, 60, 313], [3, 254, 313], [4, 174, 486], [5, 254, 641]],
  beads: [
    { path: 'M94 122V198', kind: 'flow', dur: 2.4 },
    { path: 'M254 390V250', kind: 'flow', dur: 2.6, begin: 0.8 },
    { path: 'M174 440V486H240V554', kind: 'flow', dur: 2.8, begin: 1.6 },
    { path: 'M254 606V676', kind: 'pay', dur: 2.2, begin: 1.2 },
    { path: 'M326 224H350V702H326', kind: 'pay', dur: 5, begin: 2.2 },
  ],
};

const LEGEND = [
  'Owner signs once: createPlan() on Base registers the plan, deploys its vault and fixes the Unichain vault’s address.',
  'Reactive watches both chains: plan events, the Unichain vault’s OwnerActive and the owner’s WETH and USDC transfers.',
  'Callbacks into the Base plan: heartbeat, trigger and finalize, each checked by the plan against its own clock.',
  'Satellite payout on Unichain: deployFor creates the vault, and payout runs once Base has distributed.',
  'Heirs are paid on both chains, the same shares from both vaults, with no claim transaction.',
];

const SUMMARY = 'Pusaka system diagram. The owner signs createPlan once on Base Sepolia, where PusakaRegistry deploys the plan and its vault. '
  + 'PusakaReactive on Reactive Lasna watches Base and Unichain and runs a cron. Its callbacks reach the Base plan through the callback proxy '
  + '(heartbeat, trigger, finalize) and the Unichain SatelliteFactory and SatelliteVault (deployFor, payout). Trusted contacts can confirm a claim on Base. '
  + 'Heirs are paid the same shares from both vaults.';

function Drawing({ layout, className }: { layout: Layout; className: string }) {
  const id = `bp${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const ref = (name: string) => `url(#${id}-${name})`;
  const { type } = layout;
  return (
    <svg className={className} viewBox={`0 0 ${layout.w} ${layout.h}`} role="img" aria-label={SUMMARY}>
      <defs>
        {(['flow', 'watch', 'pay', 'thin'] as const).map((kind) => (
          <marker key={kind} id={`${id}-${kind}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7"
            orient="auto-start-reverse">
            <path d="M1 1L9 5L1 9" className={`bp-arrow bp-arrow--${kind}`} />
          </marker>
        ))}
      </defs>
      <text x={layout.wide ? 28 : 16} y={layout.wide ? 38 : 26} className="bp-fig" fontSize={type.zone}>{layout.title}</text>

      {layout.zones.map((zone) => (
        <g key={zone.label} className={`bp-zone${zone.chain ? ` bp-zone--${zone.chain}` : ''}`}>
          <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} rx={layout.wide ? 24 : 18} />
          {zone.chain && (
            <g transform={`translate(${zone.at ?? zone.x + 16} ${zone.y + 14})`}>
              <ChainGlyph chain={zone.chain} size={16} boltFill="var(--cm-reactive-bolt)" />
            </g>
          )}
          <text x={(zone.at ?? zone.x + 16) + (zone.chain ? 24 : 2)} y={zone.y + 27} className="bp-zone__label" fontSize={type.zone}>
            {zone.label}
          </text>
        </g>
      ))}

      {layout.edges.map((edge) => (
        <path key={edge.d} d={edge.d} className={`bp-edge bp-edge--${edge.kind}`} markerEnd={ref(edge.kind)} />
      ))}

      <g className="bp-beads" aria-hidden>
        {layout.beads.map((bead) => (
          <circle key={bead.path} r={bead.kind === 'pay' ? 4.5 : 5} className={`bp-bead bp-bead--${bead.kind}`}>
            <animateMotion dur={`${bead.dur}s`} begin={`${-(bead.begin ?? 0)}s`} repeatCount="indefinite" path={bead.path} />
          </circle>
        ))}
      </g>

      {layout.boxes.map((box) => {
        const middle = box.y + box.h / 2;
        const lines = box.sub2 ? 2 : 1;
        const top = middle - (lines === 2 ? 14 : 5);
        return (
          <g key={`${box.title}-${box.x}`} className={`bp-box${box.tone ? ` bp-box--${box.tone}` : ''}`}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={layout.wide ? 16 : 12} />
            <text x={box.x + box.w / 2} y={top} className="bp-box__title" fontSize={type.title} textAnchor="middle">{box.title}</text>
            <text x={box.x + box.w / 2} y={top + type.sub + 8} className="bp-box__sub" fontSize={type.sub} textAnchor="middle">{box.sub}</text>
            {box.sub2 && (
              <text x={box.x + box.w / 2} y={top + 2 * (type.sub + 7)} className="bp-box__sub" fontSize={type.sub} textAnchor="middle">{box.sub2}</text>
            )}
          </g>
        );
      })}

      {layout.notes.map((note) => (
        <text key={note.text} x={note.x} y={note.y} className={`bp-note${note.tone ? ` bp-note--${note.tone}` : ''}`}
          fontSize={type.sub - 0.5} textAnchor={note.anchor ?? 'start'}>{note.text}</text>
      ))}

      {layout.steps.map(([n, x, y]) => (
        <g key={n} className="bp-step">
          <circle cx={x} cy={y} r={layout.wide ? 12 : 11} />
          <text x={x} y={y + 4.2} textAnchor="middle" fontSize={layout.wide ? 12 : 11}>{n}</text>
        </g>
      ))}
    </svg>
  );
}

export function Blueprint() {
  return (
    <section className="docs-blueprint" aria-labelledby="blueprint-title">
      <div className="docs-blueprint__head">
        <div>
          <p className="docs-kicker">/ Who touches what</p>
          <h2 className="docs-heading" id="blueprint-title">The plan on Base keeps the rules. Reactive keeps both chains in step.</h2>
        </div>
        <Link className="docs-quicklink" to={{ hash: '#part-built' }}>How it’s built <ArrowRight aria-hidden /></Link>
      </div>
      <figure className="bp">
        <div className="bp-frame">
          <Drawing layout={WIDE} className="bp-svg bp-svg--wide" />
          <Drawing layout={TALL} className="bp-svg bp-svg--tall" />
        </div>
        <figcaption>
          <ol className="bp-legend">
            {LEGEND.map((text, index) => (
              <li key={text}><span className="bp-legend__num" aria-hidden>{index + 1}</span>{text}</li>
            ))}
          </ol>
        </figcaption>
      </figure>
    </section>
  );
}
