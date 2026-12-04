import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CircleHelp } from 'lucide-react';
import { helpPath } from '../lib/links';
import { absolutePlanLink } from '../lib/pusaka/paths';
import './help-link.css';

type Topic = Parameters<typeof helpPath>[0];

/**
 * A small "what does this mean?" link to one answer on the help page. Inside a form with a draft, pass `newTab`, so
 * reading the answer never discards what someone has typed.
 */
export function HelpLink({ topic, children, newTab = false }: { topic: Topic; children: ReactNode; newTab?: boolean }) {
  const content = <><CircleHelp size={15} aria-hidden />{children}</>;
  return newTab
    ? <a className="help-link" href={absolutePlanLink(helpPath(topic))} target="_blank" rel="noreferrer">{content}</a>
    : <Link className="help-link" to={helpPath(topic)}>{content}</Link>;
}
