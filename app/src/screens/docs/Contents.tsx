// The contents: the five parts of the reader, each with its sections. The intro column stays in view on wide
// screens while the list scrolls past.
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { CHAPTERS } from './chapters';

export function Contents() {
  return (
    <section className="docs-contents" aria-labelledby="contents-title">
      <div className="docs-contents__intro">
        <p className="docs-kicker">/ Contents</p>
        <h2 className="docs-heading" id="contents-title">5 parts. Start anywhere.</h2>
        <p>
          The guide, how the three chains work together, tokens and fees, the safety rules and the on-chain evidence
          are all on this page. Search them below, or copy any part as Markdown.
        </p>
        <Link className="docs-quicklink" to={{ hash: '#reader' }}>Jump to the reader <ArrowRight aria-hidden /></Link>
      </div>

      <ol className="docs-contents__list">
        {CHAPTERS.map((chapter) => (
          <li key={chapter.id} className="docs-part">
            <Link className="docs-part__head" to={{ hash: `#part-${chapter.id}` }}>
              <span className="docs-part__num">{chapter.num}</span>
              <span className="docs-part__title">{chapter.title}</span>
              <span className="docs-part__count">{chapter.sections.length} sections</span>
              <span className="docs-part__desc">{chapter.blurb}</span>
            </Link>
            <ul className="docs-part__links" aria-label={`${chapter.title} sections`}>
              {chapter.sections.map((section) => (
                <li key={section.id}><Link to={{ hash: `#${section.id}` }}>{section.title}</Link></li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
