import { Link } from 'react-router-dom';
import { ArrowRight, Link2 } from 'lucide-react';
import { Button, ButtonLink } from '../../components/Button';
import { FAUCET_URL, helpPath } from '../../lib/links';
import { SplitWords } from './motion';
import { useInView } from './useInView';
import { BASE } from '../../lib/asset';
import { HEIRS } from './payoutHeirs';

const CTA_TITLE = 'Leave your family a plan.';

export function HeirBand({ onOpenLink }: { onOpenLink: () => void }) {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  return (
    <section ref={ref} className="lp-section hb" aria-labelledby="hb-title">
      <div className={`hb-card fade-up${seen ? ' is-seen' : ''}`}>
        <div className="hb-copy">
          <h2 id="hb-title" className="hb-title">Someone made you an heir?</h2>
          <p className="lp-sub">
            Open your link to see how much you’ll receive and when. Your share is sent straight to your wallet: nothing to sign,
            no fees (gas). No wallet yet? <Link to={helpPath('wallet')}>See how to get one</Link>.
          </p>
          <Button type="button" size="lg" icon={<Link2 />} className="hb-btn pill-fx" onClick={onOpenLink}>
            Open a plan link
          </Button>
        </div>
        <div className="hb-art water-box" aria-hidden>
          <div className="hb-link glass-lite"><Link2 /> <span>Link to your inheritance share</span></div>
          <div className="hb-share glass-lite">
            <span className="hb-share__who"><span className="hb-share__dot" />{HEIRS[0].name}’s share</span>
            <strong className="num">{HEIRS[0].eth} ETH</strong>
            <span className="hb-share__when">Sent to your wallet after review</span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ClosingCta() {
  const [ref, seen] = useInView<HTMLElement>(0.08);
  return (
    <section ref={ref} className="cta" aria-labelledby="cta-title">
      <div className="cta__inner">
        <div className="cta__copy">
          <h2 id="cta-title" className="lp-display" aria-label={CTA_TITLE}><SplitWords text={CTA_TITLE} seen={seen} /></h2>
          <p className={`lp-sub rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: '380ms' }}>
            Start with the interactive demo, or create a plan with test ETH on Base Sepolia. Test ETH is{' '}
            <a href={FAUCET_URL} target="_blank" rel="noreferrer">free from a faucet</a> and has no real value.
          </p>
          <div className={`cta__btns rise-in${seen ? ' is-seen' : ''}`} style={{ animationDelay: '480ms' }}>
            <ButtonLink to="/new" size="lg" className="pill-fx btn--gold-shine">
              Create a plan <span className="home-cta__dot" aria-hidden><ArrowRight /></span>
            </ButtonLink>
            <ButtonLink to="/demo" variant="secondary" size="lg" className="pill-fx">Try the demo</ButtonLink>
          </div>
        </div>
      </div>
      <div className={`cta__art${seen ? ' is-seen' : ''}`} aria-hidden>
        <div className="cta__float">
          <span className="cta__shadow" />
          <img src={`${BASE}landing/cta-bloom.webp`} alt="" width={1156} height={1022} loading="lazy" decoding="async" />
        </div>
      </div>
    </section>
  );
}
