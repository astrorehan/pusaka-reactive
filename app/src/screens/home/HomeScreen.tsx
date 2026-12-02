import { useEffect, useState } from 'react';
import { ArrowRight, Cable } from 'lucide-react';
import { ButtonLink } from '../../components/Button';
import { networks } from '../../lib/pusaka/chains';
import { FlowerStage } from './FlowerStage';
import { SealedLetters } from './SealedLetters';
import { TimeScroll } from './TimeScroll';
import { SubakPayout } from './SubakPayout';
import { StepsFrame } from './StepsFrame';
import { ClosingCta, HeirBand } from './ClosingSections';
import { OpenLinkDialog } from './OpenLinkDialog';
import { HomeFooter } from './HomeFooter';
import { ReactiveLoops } from './ReactiveLoops';
import { CheatSection } from './CheatSection';
import './home.css';
import './home-hero.css';
import './home-landing.css';
import './landing.css';

export function HomeScreen() {
  const [linkOpen, setLinkOpen] = useState(false);
  useEffect(() => { document.title = 'Pusaka · Your crypto. Their future.'; }, []);

  return (
    <div className="home home--studio">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero__text enter">
          <p className="home-eyebrow">
            <span lang="id">Pusaka</span>
            <span className="home-eyebrow__meaning">Indonesian for heirloom</span>
          </p>
          <h1 id="home-title" className="home-hero__title">Your crypto. <span>Their future.</span></h1>
          <p className="home-hero__lead">
            One inheritance plan for your crypto across chains. Keep using your wallet as usual. If you go quiet for good,
            Reactive opens the claim and pays your heirs after a review period.
          </p>
          <div className="home-hero__ctas">
            <ButtonLink to="/new" size="lg" className="pill-fx btn--gold-shine">
              Create a plan <span className="home-cta__dot" aria-hidden><ArrowRight /></span>
            </ButtonLink>
            <ButtonLink to="/demo" variant="secondary" size="lg" className="pill-fx">Try the demo</ButtonLink>
          </div>
          <section className="home-built home-built--hero" aria-label="Supported networks">
            <ul className="home-built__list">
              <li>
                <a className="home-built__link" href="https://dev.reactive.network/" target="_blank" rel="noreferrer">
                  <Cable size={18} aria-hidden /> Powered by Reactive
                </a>
              </li>
              <li><a className="home-built__link" href={networks.base.explorer} target="_blank" rel="noreferrer">Base Sepolia</a></li>
              <li><a className="home-built__link" href={networks.unichain.explorer} target="_blank" rel="noreferrer">Unichain Sepolia</a></li>
            </ul>
          </section>
        </div>
        <div className="home-hero__scene"><FlowerStage /></div>
      </section>

      <SealedLetters />
      <TimeScroll />
      <SubakPayout />

      <div className="lp-sheet">
        <StepsFrame />
        <ReactiveLoops />
        <CheatSection />
        <HeirBand onOpenLink={() => setLinkOpen(true)} />
        <ClosingCta />
        <HomeFooter scene />
      </div>

      <OpenLinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} />
    </div>
  );
}
