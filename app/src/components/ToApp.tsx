import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { APP_ORIGIN } from '../lib/site';

/** On docs.pusaka.space, a path other than "/" is a link into the app: open it on pusaka.space, section anchor included. */
export function ToApp() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => { window.location.replace(APP_ORIGIN + pathname + search + hash); }, [pathname, search, hash]);
  return null;
}
