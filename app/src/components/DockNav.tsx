import { NavLink } from 'react-router-dom';

export function DockNav() {
  return (
    <nav className="header__links" aria-label="Main">
      <NavLink to="/how-it-works"><span>How it works</span></NavLink>
      <NavLink to="/demo"><span>Demo</span></NavLink>
      <NavLink to="/plan"><span>Find a plan</span></NavLink>
      <NavLink to="/for-me"><span>Plans for me</span></NavLink>
    </nav>
  );
}
