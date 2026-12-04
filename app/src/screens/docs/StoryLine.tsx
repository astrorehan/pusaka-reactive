// Why Pusaka exists, in one sentence, with the chains and the pieces as small inline pills. The last clause is
// dimmed: it is the promise, the rest is the setting.
import { Scale } from 'lucide-react';
import { ChainGlyph, ReactiveMark } from '../../components/ChainMark';
import { Logo } from '../../components/Logo';

export function StoryLine() {
  return (
    <section className="docs-story" aria-labelledby="story-title">
      <p className="docs-kicker" id="story-title">/ Why it exists</p>
      <p className="docs-story__line">
        An owner who goes quiet leaves savings stranded on more than one chain. On{' '}
        <span className="docs-pill"><ChainGlyph chain="base" />Base</span> and{' '}
        <span className="docs-nobr"><span className="docs-pill"><ChainGlyph chain="unichain" />Unichain</span>,</span>{' '}
        <span className="docs-pill"><Logo />Pusaka</span> lets{' '}
        <span className="docs-pill"><ReactiveMark boltFill="var(--cm-reactive-bolt)" />Reactive</span> notice the silence and
        pay the same heirs in the same <span className="docs-pill docs-pill--icon"><Scale aria-hidden />faraid</span> or
        custom shares,{' '}
        <span className="docs-story__muted">with no keeper bot, no claim transaction and no gas for heirs.</span>
      </p>
    </section>
  );
}
