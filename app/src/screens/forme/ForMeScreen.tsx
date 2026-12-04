import { useEffect, useId, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useQueries } from '@tanstack/react-query';
import { ArrowRight, Gift, RefreshCw, Users } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Address } from 'viem';
import { useConnection } from 'wagmi';
import { Button, ButtonLink } from '../../components/Button';
import { WalletButton } from '../../components/WalletButton';
import { formatEth, shortAddress } from '../../lib/format';
import { PlanNotFound, readLivePlan } from '../../lib/pusaka/adapter';
import { addressFrom, addressProblem, demoDefault } from '../../lib/pusaka/chains';
import { readDemo } from '../../lib/pusaka/demo';
import { groupListings, mergeRoles, planRoles, registryStartBlock, scanListings, type ListedPlan, type Role } from '../../lib/pusaka/forMe';
import { unixNow } from '../../lib/pusaka/math';
import { heirPath, planPath } from '../../lib/pusaka/paths';
import type { Plan } from '../../lib/pusaka/types';
import { deadlineText, EXAMPLE_VIEWERS, formatDeadline, ROLE_LABEL, shareEstimate, statusText } from './forMeView';
import '../home/open-link-dialog.css';
import './forme.css';

/** Scan steps loaded without asking: about one day of Base Sepolia blocks. */
const AUTO_STEPS = 6;
const EXAMPLE_PATH = '/for-me?example=1';

function useNow() {
  const [now, setNow] = useState(unixNow);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(unixNow()), 1_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function ForMeScreen() {
  const [params] = useSearchParams();
  const { address, status } = useConnection();
  const example = demoDefault || params.get('example') === '1';
  const lookup = addressFrom(params.get('address') ?? undefined);
  return (
    <div className="pw-page fm enter">
      <header className="pw-heading">
        <div>
          <h1>Plans for me</h1>
          <p>
            Plans that name your wallet: as an heir, as the bequest recipient (someone left you a gift), or as a trusted contact
            (someone the owner trusts to confirm they can’t be reached).
          </p>
        </div>
      </header>
      {example ? <ExamplePlans canLeave={!demoDefault} />
        : lookup ? <LookupPlans wallet={lookup} />
          : address ? <WalletPlans key={address} wallet={address} />
            : <ConnectPrompt connecting={status === 'connecting' || status === 'reconnecting'} />}
    </div>
  );
}

function ConnectPrompt({ connecting }: { connecting: boolean }) {
  return (
    <section className="pw-card pw-empty" aria-label="Find plans that name your wallet">
      <span className="pw-symbol pw-symbol--accent"><Users size={21} aria-hidden /></span>
      <h2>Were you named in a plan?</h2>
      <p role={connecting ? 'status' : undefined}>
        {connecting ? 'Connecting your wallet…'
          : 'Connect the wallet you were named with, or paste its address below. Pusaka only reads the public plan registry on Base Sepolia. Nothing is signed or sent.'}
      </p>
      <WalletButton />
      <AddressLookup />
      <p className="pw-fine">Got a link from the plan’s owner? <Link to="/plan">Open it here</Link>.</p>
      <Link className="pw-link" to={EXAMPLE_PATH}>See an example</Link>
    </section>
  );
}

/** Looking up plans only reads public logs, so a pasted address works as well as a connected wallet. */
function AddressLookup() {
  const id = useId();
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    const wallet = addressFrom(value);
    if (wallet) void navigate(`/for-me?address=${wallet}`);
    else setError(addressProblem(value));
  }
  return (
    <form className="fm-lookup" onSubmit={submit} noValidate>
      <label className="olink__label" htmlFor={id}>Or check a wallet address</label>
      <div className="fm-lookup__row">
        <input className="olink__input mono" id={id} value={value} placeholder="0x…" autoCapitalize="off" autoComplete="off"
          spellCheck={false} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-error` : undefined}
          onChange={(event) => { setValue(event.target.value); setError(''); }} />
        <Button type="submit" variant="secondary">Check</Button>
      </div>
      {error && <p id={`${id}-error`} className="olink__error" role="alert">{error}</p>}
    </form>
  );
}

function LookupPlans({ wallet }: { wallet: Address }) {
  return (
    <>
      <p className="pw-fine fm-lookup-note">
        Showing plans that name <span className="mono" title={wallet}>{shortAddress(wallet)}</span>. Only public data is read.{' '}
        <Link to="/for-me">Check another address</Link>
      </p>
      <WalletPlans key={wallet} wallet={wallet} />
    </>
  );
}

function WalletPlans({ wallet }: { wallet: Address }) {
  const now = useNow();
  const [target, setTarget] = useState(AUTO_STEPS);
  const scan = useInfiniteQuery({
    queryKey: ['plans-for-me', wallet],
    queryFn: ({ pageParam }) => scanListings(wallet, pageParam),
    initialPageParam: undefined as bigint | undefined,
    getNextPageParam: (last) => last.reachedStart ? undefined : last.fromBlock - 1n,
    staleTime: 60_000,
    retry: 1,
  });
  const pages = scan.data?.pages ?? [];
  const { hasNextPage, isFetching, isFetchNextPageError, fetchNextPage } = scan;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isFetchNextPageError && pages.length < target) void fetchNextPage();
  }, [hasNextPage, isFetching, isFetchNextPageError, fetchNextPage, pages.length, target]);

  const listed = groupListings(pages.flatMap((page) => page.listings));
  const plans = useQueries({
    queries: listed.map(({ plan }) => ({
      queryKey: ['plan', plan],
      queryFn: () => readLivePlan(plan),
      refetchInterval: 30_000,
      retry: (attempt: number, error: Error) => !(error instanceof PlanNotFound) && attempt < 1,
    })),
  });

  if (scan.isPending) {
    return <p className="pw-card fm-scan" role="status"><RefreshCw className="fm-spin" size={16} aria-hidden />Searching the registry on Base Sepolia…</p>;
  }
  if (scan.isError) {
    return (
      <section className="pw-card pw-empty" aria-label="Search failed">
        <p role="status">Base Sepolia didn’t return the registry logs. Check your connection and try again.</p>
        <div className="fm-actions">
          <Button type="button" onClick={() => { void scan.refetch(); }}>Try again</Button>
          <ButtonLink to="/plan" variant="secondary">Open a plan by link</ButtonLink>
        </div>
      </section>
    );
  }

  const searching = isFetching;
  const failed = pages.reduce((sum, page) => sum + page.failed, 0);
  const requests = pages.reduce((sum, page) => sum + page.requests, 0);
  const first = pages.at(-1)?.fromBlock ?? 0n;
  const last = pages[0]?.toBlock ?? 0n;
  const hours = Math.round(Number(last - first + 1n) * 2 / 3600);
  const reached = !hasNextPage;
  const searchBack = hasNextPage && !searching
    ? <Button type="button" variant="secondary" onClick={() => setTarget(pages.length + AUTO_STEPS)}>Search the day before</Button> : null;

  return (
    <>
      <div className="fm-scan-row">
        <p className="pw-fine" role="status">
          {searching ? 'Searching the registry on Base Sepolia…'
            : reached ? registryStartBlock > 0n ? 'Searched every block since the registry was deployed.' : `Searched blocks ${first} to ${last}.`
              : `Searched the last ${hours < 48 ? `${hours} hours` : `${Math.round(hours / 24)} days`} of Base Sepolia blocks (${first} to ${last}).`}
        </p>
        {!searching && listed.length > 0 && searchBack}
      </div>
      {failed > 0 && !searching && (
        <div className="fm-warning" role="status">
          <p>{failed} of {requests} log requests failed, so some plans may be missing.</p>
          <Button type="button" variant="secondary" icon={<RefreshCw />} onClick={() => { void scan.refetch(); }}>Search again</Button>
        </div>
      )}
      {listed.length > 0 ? (
        <ul className="fm-list" aria-label="Plans that name your wallet">
          {listed.map((entry, index) => {
            const query = plans[index];
            return (
              <PlanCard key={entry.plan} id={entry.plan} wallet={wallet} listed={entry} plan={query?.data} now={now}
                error={query?.isError ? query.error instanceof PlanNotFound ? 'missing' : 'network' : null} />
            );
          })}
        </ul>
      ) : !searching && (
        <section className="pw-card pw-empty" aria-label="No plans found">
          <span className="pw-symbol"><Gift size={21} aria-hidden /></span>
          <h2>No plans name this wallet yet</h2>
          <p>
            No plan in the searched blocks lists <span className="mono">{shortAddress(wallet)}</span> as an heir, bequest recipient
            or trusted contact. Plans registered before the current registry don’t publish these listings, so open those with the link
            the owner sent you.
          </p>
          <div className="fm-actions">
            <ButtonLink to="/plan" variant="secondary">Open a plan by link</ButtonLink>
            {searchBack}
          </div>
          <Link className="pw-link" to={EXAMPLE_PATH}>See an example</Link>
        </section>
      )}
    </>
  );
}

function ExamplePlans({ canLeave }: { canLeave: boolean }) {
  const realNow = useNow();
  const [viewer, setViewer] = useState<(typeof EXAMPLE_VIEWERS)[number]['id']>('heir');
  const sample = EXAMPLE_VIEWERS.find(({ id }) => id === viewer) ?? EXAMPLE_VIEWERS[0];
  const example = readDemo('demo', realNow);
  return (
    <>
      <section className="fm-example" aria-label="Example">
        <p>
          <strong>Example data.</strong> This is the page as a sample wallet sees it, using the demo plan stored in this browser.
          {canLeave && <> <Link to="/for-me">Show my wallet instead</Link>.</>}
        </p>
        <div className="fm-viewers" role="group" aria-label="View as">
          {EXAMPLE_VIEWERS.map(({ id, label, name }) => (
            <button key={id} type="button" aria-pressed={viewer === id} onClick={() => setViewer(id)}>
              <strong>{label}</strong><span>{name}</span>
            </button>
          ))}
        </div>
      </section>
      {example && (
        <ul className="fm-list" aria-label="Plans that name the sample wallet">
          <PlanCard key={viewer} id={example.plan.id} wallet={sample.address} plan={example.plan} now={example.now} error={null} />
        </ul>
      )}
    </>
  );
}

function PlanCard({ id, wallet, listed, plan, now, error }: {
  id: string;
  wallet: Address;
  listed?: ListedPlan;
  plan?: Plan;
  now: number;
  error: 'missing' | 'network' | null;
}) {
  const roles: Role[] = plan ? planRoles(plan, wallet) : listed ? mergeRoles(listed, wallet) : [];
  const deadline = plan && deadlineText(plan, now);
  const due = deadline && formatDeadline(deadline.at);
  const shareRole = roles.includes('heir') ? 'heir' : roles.includes('bequest') ? 'bequest' : null;
  const estimate = plan && shareRole ? shareEstimate(plan, wallet, shareRole) : null;
  const titleId = `fm-plan-${id}`;

  return (
    <li className="pw-card fm-card" aria-labelledby={titleId}>
      <header className="fm-card-head">
        <div className="fm-card-title">
          <span className="pw-fine">{plan?.demo ? 'Demo plan' : 'Plan'}</span>
          <h2 id={titleId} className={plan?.demo ? undefined : 'mono'} title={id}>{plan?.demo ? 'Example estate' : shortAddress(id, 8, 6)}</h2>
        </div>
        <span className="fm-status" data-status={plan?.status ?? (error ? 'unknown' : 'loading')}>
          {plan ? statusText(plan) : error ? 'Status unavailable' : 'Loading…'}
        </span>
      </header>

      {roles.length > 0 && (
        <ul className="fm-roles" aria-label="Your roles">
          {roles.map((role) => <li key={role} data-role={role}>{ROLE_LABEL[role]}</li>)}
        </ul>
      )}

      {plan && roles.length === 0 && (
        <p className="pw-fine">The owner changed this plan after registering it, and it no longer names your wallet.</p>
      )}
      {error && (
        <p className="pw-fine" role="status">
          {error === 'missing' ? 'This plan is missing from the registry on Base Sepolia.' : 'Base Sepolia didn’t return this plan. It will retry shortly.'}
        </p>
      )}

      {plan && (
        <dl className="pw-details">
          <div><dt>Owner</dt><dd className="mono" title={plan.owner}>{shortAddress(plan.owner)}</dd></div>
          {deadline && (
            <div>
              <dt>{deadline.label}</dt>
              <dd>{deadline.value}{due && <small className="fm-sub">{due}</small>}</dd>
            </div>
          )}
          {estimate && (
            <div>
              <dt>{estimate.received ? 'You received' : 'Your estimated share'}</dt>
              <dd>
                <span className="num">{estimate.percent}</span>
                {estimate.amount !== null && <> · <span className="num">{formatEth(estimate.amount)}</span></>}
                <small className="fm-sub">
                  {estimate.amount === null ? 'Vault balance unavailable'
                    : estimate.received ? 'Paid to this wallet'
                      : `Of the ETH in the plan’s vaults now${estimate.afterBequest ? ', after the bequest' : ''}`}
                </small>
              </dd>
            </div>
          )}
        </dl>
      )}

      {plan && roles.includes('contact') && <ContactNote plan={plan} wallet={wallet} />}

      <div className="fm-actions">
        <ButtonLink to={planPath(id)} variant="secondary" icon={<ArrowRight />}>Open plan</ButtonLink>
        {(shareRole || (!plan && roles.includes('heir'))) && (
          <ButtonLink to={heirPath(id, wallet)} variant="ghost">{shareRole === 'bequest' ? 'Your bequest' : 'Your share'}</ButtonLink>
        )}
      </div>
    </li>
  );
}

function ContactNote({ plan, wallet }: { plan: Plan; wallet: Address }) {
  const mine = plan.witnesses.find((contact) => contact.address.toLowerCase() === wallet.toLowerCase());
  if (plan.status === 'review') {
    return (
      <p className="fm-note">
        The review period is open{plan.claimReason === 'contacts' ? ' because two trusted contacts confirmed a claim' : ''}.
        The owner can still cancel it by checking in before it ends.
      </p>
    );
  }
  if (plan.status !== 'active') return null;
  return (
    <div className="fm-note">
      <p>
        If the owner can’t be reached, open the plan and confirm a claim. When 2 of the 3 trusted contacts confirm, the review period
        opens. The owner can still cancel it by checking in.
      </p>
      <p className="pw-fine">
        {plan.witnessCount} of 3 confirmed{mine?.confirmed ? '. You have confirmed.' : '.'}
      </p>
    </div>
  );
}
