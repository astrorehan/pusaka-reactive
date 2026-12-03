import { useEffect } from 'react';
import { Activity, ArrowRight, Boxes, Clock3, GitBranch, Send } from 'lucide-react';
import { ButtonLink } from '../../components/Button';
import { addressUrl, networks, reactiveContract } from '../../lib/pusaka/chains';
import { loops, proofOfLifeNote } from '../../lib/pusaka/loops';
import { HomeFooter } from './HomeFooter';
import { HeroFlower } from './HeroFlower';
import './how-it-works.css';

const ICONS = { vault: Boxes, heartbeat: Activity, claim: Clock3, payout: Send, satellite: GitBranch };

export function HowItWorksScreen() {
  useEffect(() => { document.title = 'How it works · Pusaka'; }, []);
  return (
    <div className="hiw">
      <header className="hiw__hero enter">
        <div className="hiw__intro">
          <h1>How Pusaka works</h1>
          <p className="hiw__lead">
            Choose who inherits and how much they receive. Split equally, set custom shares, or use the Islamic faraid template.
            Name three trusted contacts, set your waiting and review periods, and create the plan on Base Sepolia.
            The same transaction can set up a linked vault on Unichain Sepolia, which Reactive then creates with the same split.
          </p>
        </div>
        <HeroFlower />
      </header>
      <article className="hiw__col">
        <section className="hiw-section" aria-labelledby="hiw-lifecycle">
          <h2 id="hiw-lifecycle" className="sr-only">From wallet activity to inheritance</h2>
          <ol className="timeline">
            {loops.map(({ kind, title, description }) => {
              const Icon = ICONS[kind];
              return (
                <li key={kind} className="timeline__step">
                  <span className="timeline__icon" aria-hidden><Icon /></span>
                  <div>
                    <h3>{title}</h3>
                    <p>{description}</p>
                    {kind === 'heartbeat' && <p>{proofOfLifeNote} Fee top-ups from the owner count too.</p>}
                    {kind === 'claim' && <p>The owner can check in to stop the claim during review. An eligible token transfer can also stop it when Reactive’s callback arrives before review ends.</p>}
                    {kind === 'satellite' && <p>Heirs receive funds at their specified addresses. They need no gas, wallet connection or claim transaction. If a transfer to an heir fails, the vault records it and the heir can withdraw it later.</p>}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
        <section className="hiw-section hiw-tech" aria-labelledby="hiw-chain">
          <h2 id="hiw-chain">Follow the transactions</h2>
          <p className="hiw-section__lead">
            Each loop starts with an on-chain event, runs on Reactive Lasna, and sends a callback to the destination chain.
            The plan page shows the transaction links and the seconds between their block timestamps when the trace is available.
          </p>
          <ul className="tech-links">
            <li><a className="hiw-ext" href={networks.base.explorer} target="_blank" rel="noreferrer">Base Sepolia</a></li>
            <li><a className="hiw-ext" href={networks.unichain.explorer} target="_blank" rel="noreferrer">Unichain Sepolia</a></li>
            <li><a className="hiw-ext" href={reactiveContract ? addressUrl('lasna', reactiveContract) : networks.lasna.explorer} target="_blank" rel="noreferrer">Reactscan Lasna</a></li>
          </ul>
        </section>
        <section className="hiw-cta" aria-labelledby="hiw-try">
          <h2 id="hiw-try">See a plan in action</h2>
          <div className="hiw-cta__btns">
            <ButtonLink to="/demo" icon={<ArrowRight />}>Try the one-minute demo</ButtonLink>
            <ButtonLink to="/new" variant="secondary">Create a plan</ButtonLink>
          </div>
        </section>
      </article>
      <HomeFooter />
    </div>
  );
}
