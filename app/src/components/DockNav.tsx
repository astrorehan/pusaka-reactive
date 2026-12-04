import { NavLink } from 'react-router-dom';
import { DocsLink } from './DocsLink';

export function DockNav() {
  return (
    <nav className="header__links" aria-label="Main">
      <DocsLink nav><span>Docs</span></DocsLink>
      <NavLink to="/demo"><span>Demo</span></NavLink>
      <NavLink to="/plan"><span>Find a plan</span></NavLink>
      <NavLink to="/for-me"><span>Plans for me</span></NavLink>
    </nav>
  );
}
