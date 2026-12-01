import { Link } from 'react-router-dom';
import { BUILDATHON_URL } from './banner-config';
import './banner.css';

export function Banner() {
  return (
    <div className="buildathon" aria-label="Buildathon entry">
      <div className="buildathon__wide">
        <a className="buildathon__event" href={BUILDATHON_URL} target="_blank" rel="noreferrer">Reactive Omni Buildathon</a>
        <span className="buildathon__track">Set It and Forget It</span>
        <Link className="buildathon__link" to="/plan/demo">Try the demo</Link>
      </div>
    </div>
  );
}
