import { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { ButtonLink } from '../../components/Button';
import { BASE } from '../../lib/asset';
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
import { SplitEngine } from './SplitEngine';
import { SetAndForget, StallFallbacks } from './Capabilities';
import { OnChainEvidence } from './OnChainEvidence';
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
          <h1 id="home-title" className="home-hero__title">Your crypto. <span>Their future.</span></h1>
          <p className="home-hero__lead">
            One inheritance plan for Base and Unichain, set up in one transaction. Outgoing WETH or USDC transfers, vault
            deposits and check-ins show you are still here. If they stop for your whole waiting time, Reactive opens a claim
            and pays your heirs after a review period.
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
                <a className="home-built__link" href="https://dev.reactive.network/" target="_blank" rel="noreferrer" aria-label="Powered by Reactive">
                  <span>Powered by</span>
                  <img className="home-built__logo home-built__logo--light" src={`${BASE}brand/reactive-logotype-light.svg`} alt="" width={99} height={20} />
                  <img className="home-built__logo home-built__logo--dark" src={`${BASE}brand/reactive-logotype-dark.svg`} alt="" width={99} height={20} />
                </a>
              </li>
              <li>
                <a className="home-built__link" href={networks.base.explorer} target="_blank" rel="noreferrer" aria-label={networks.base.label}>
                  <img className="home-built__logo home-built__logo--light" src={`${BASE}brand/base-lockup-light.svg`} alt="" width={63} height={16} />
                  <img className="home-built__logo home-built__logo--dark" src={`${BASE}brand/base-lockup-dark.svg`} alt="" width={63} height={16} />
                  <span>Sepolia</span>
                </a>
              </li>
              <li>
                <a className="home-built__link" href={networks.unichain.explorer} target="_blank" rel="noreferrer" aria-label={networks.unichain.label}>
                  <img className="home-built__logo" src={`${BASE}brand/unichain-lockup.svg`} alt="" width={83} height={20} />
                  <span>Sepolia</span>
                </a>
              </li>
            </ul>
          </section>
        </div>
        <div className="home-hero__scene"><FlowerStage /></div>
      </section>

      <SealedLetters />
      <SplitEngine />
      <TimeScroll />
      <SubakPayout />

      <div className="lp-sheet">
        <StepsFrame />
        <SetAndForget />
        <ReactiveLoops />
        <OnChainEvidence />
        <CheatSection />
        <StallFallbacks />
        <HeirBand onOpenLink={() => setLinkOpen(true)} />
        <ClosingCta />
        <HomeFooter scene />
      </div>

      <OpenLinkDialog open={linkOpen} onClose={() => setLinkOpen(false)} />
    </div>
  );
}
