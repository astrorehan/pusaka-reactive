import { Link } from 'react-router-dom';
import { DocsLink } from '../../components/DocsLink';
import { Logo } from '../../components/Logo';
import { BASE } from '../../lib/asset';
import { networks } from '../../lib/pusaka/chains';
import { BUILDATHON_URL, REPO_URL } from '../../lib/links';
import './home-footer.css';

export function HomeFooter({ scene = false }: { scene?: boolean }) {
  return (
    <footer className={`hfoot${scene ? ' hfoot--scene' : ''}`}>
      <div className={scene ? 'hfoot__page' : 'hfoot__inner'}>
        <div className="hfoot__brand">
          <Link to="/" className="hfoot__logo" aria-label="Pusaka home"><Logo size={24} /><span>Pusaka</span></Link>
          <p className="hfoot__tag">One inheritance plan across chains.</p>
        </div>
        <nav className="hfoot__cols" aria-label="Footer">
          <div className="hfoot__col">
            <p className="hfoot__label">Plans</p>
            <Link to="/new">Create a plan</Link>
            <Link to="/plan">Find a plan</Link>
            <Link to="/demo">Try the demo</Link>
            <Link to="/help">Help and glossary</Link>
          </div>
          <div className="hfoot__col">
            <p className="hfoot__label">Project</p>
            <DocsLink>Docs</DocsLink>
            <a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a>
            <a href={BUILDATHON_URL} target="_blank" rel="noreferrer">Reactive Omni Buildathon</a>
          </div>
          <div className="hfoot__col">
            <p className="hfoot__label">Explorers</p>
            <a href={networks.base.explorer} target="_blank" rel="noreferrer">Base Sepolia</a>
            <a href={networks.unichain.explorer} target="_blank" rel="noreferrer">Unichain Sepolia</a>
            <a href={networks.lasna.explorer} target="_blank" rel="noreferrer">Reactscan Lasna</a>
          </div>
        </nav>
      </div>
      {scene && (
        <div className="hfoot__meadow">
          <img
            className="hfoot__img hfoot__img--day"
            src={`${BASE}landing/footer-terraces-1600.webp`}
            srcSet={`${BASE}landing/footer-terraces-1600.webp 1600w, ${BASE}landing/footer-terraces.webp 2400w`}
            sizes="100vw" alt="" width={2400} height={800} loading="lazy" decoding="async"
          />
          <img
            className="hfoot__img hfoot__img--night"
            src={`${BASE}landing/footer-terraces-night-1600.webp`}
            srcSet={`${BASE}landing/footer-terraces-night-1600.webp 1600w, ${BASE}landing/footer-terraces-night.webp 2400w`}
            sizes="100vw" alt="" width={2400} height={800} loading="lazy" decoding="async"
          />
        </div>
      )}
    </footer>
  );
}
