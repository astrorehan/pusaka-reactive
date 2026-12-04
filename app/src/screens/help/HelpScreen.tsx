// Plain answers for people who have never used crypto. Each answer leads with everyday words and ends with the
// technical note, so the substance stays for readers who want it. Questions are anchors (/help#wallet) that open
// themselves, so other screens can link straight to the one answer they need.
import { useEffect, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, LifeBuoy } from 'lucide-react';
import { DocsLink } from '../../components/DocsLink';
import { ProofOfLife } from '../../components/ProofOfLife';
import { FAUCET_URL, REPO_URL, WALLET_INSTALLS } from '../../lib/links';
import './help.css';

function External({ href, children }: { href: string; children: ReactNode }) {
  return <a className="pw-link" href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={15} aria-hidden /></a>;
}

function Question({ id, question, tech, children }: { id: string; question: string; tech?: ReactNode; children: ReactNode }) {
  return (
    <details id={id} className="help-q">
      <summary>{question}<ChevronDown size={18} aria-hidden /></summary>
      <div className="help-q__body">
        {children}
        {tech && <p className="help-tech"><span>Technically</span>{tech}</p>}
      </div>
    </details>
  );
}

const TERMS: { term: string; plain: string; tech?: string }[] = [
  { term: 'Base, Unichain', plain: 'Two crypto networks where the plan keeps money. Your heirs use the same wallet address on both.', tech: 'Base Sepolia and Unichain Sepolia are their test versions.' },
  { term: 'Reactive Network', plain: 'The automation that watches both networks and runs the plan’s steps when their time comes. It never holds money.', tech: 'Its test network is Reactive Lasna; the plan’s watcher there is the PusakaReactive contract.' },
  { term: 'Testnet', plain: 'A practice network. Its money is free and has no value.' },
  { term: 'Wallet', plain: 'An app that holds your crypto and asks you to approve every action.', tech: 'For example MetaMask or Rabby in your browser.' },
  { term: 'Wallet address', plain: 'A wallet’s account number: 0x followed by 40 letters and numbers. Safe to share.', tech: 'Also called an EVM address.' },
  { term: 'Vault', plain: 'The plan’s safe for ETH. While the plan waits, only you can take money out; after that, only the plan’s rules can pay it.', tech: 'The home vault is on Base; the linked vault is on Unichain.' },
  { term: 'Check in, “I’m still here”', plain: 'A tap that proves you’re alive and starts the waiting time again.' },
  { term: 'Proof of life', plain: 'Anything that counts as a sign you’re still here. See the list above.' },
  { term: 'Waiting time', plain: 'How long the plan waits without a sign of life before the payout countdown starts.' },
  { term: 'Claim', plain: 'The payout countdown. Opening a claim starts it; a check-in cancels it.' },
  { term: 'Review period', plain: 'Your last chance to cancel a claim before the heirs are paid.' },
  { term: 'Trusted contacts', plain: 'Three people you choose. If two of them confirm, the payout countdown starts early. You can still cancel it.' },
  { term: 'Bequest', plain: 'A gift to someone who isn’t an heir, up to one third. It is paid first; the heirs split the rest.', tech: 'Wasiyyah in Islamic law.' },
  { term: 'Faraid', plain: 'The Islamic rules for dividing an estate within a family. Pusaka works the shares out and explains each one.' },
  { term: 'ETH', plain: 'The main currency of these networks.' },
  { term: 'WETH', plain: 'ETH in token form. Sending it counts as a sign of life; sending plain ETH doesn’t.' },
  { term: 'USDC', plain: 'A digital dollar: one USDC aims to stay worth one US dollar.' },
  { term: 'Pledge', plain: 'Letting the plan collect your WETH or USDC at payout. Until then the tokens stay in your wallet.', tech: 'A token allowance the vault can use only during a payout.' },
  { term: 'Network fee, gas', plain: 'What a network charges to process an action you approve.' },
  { term: 'Automation fees', plain: 'Fees paid upfront so Reactive can make the plan’s automatic steps.', tech: 'Each vault’s callback reserve. Unpaid fees are debt, and debt pauses the automatic steps until someone uses Fund fees.' },
  { term: 'Transaction, sign', plain: 'An action you approve in your wallet, such as creating the plan or checking in.' },
  { term: 'Callback', plain: 'A transaction Reactive makes for your plan, such as starting the payout countdown or paying the heirs.' },
  { term: 'Block explorer, tx, proof', plain: 'A public website that shows every transaction. “Proof” links open the matching one.' },
  { term: 'On-chain', plain: 'Recorded on a public network, where anyone can look it up.' },
];

export function HelpScreen() {
  const { hash } = useLocation();

  // A link such as /help#wallet opens that answer and brings it into view.
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    const target = id ? document.getElementById(id) : null;
    if (!target) return;
    if (target instanceof HTMLDetailsElement) target.open = true;
    const frame = requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className="pw-page help enter">
      <header className="pw-heading">
        <div>
          <h1>Help</h1>
          <p>Plain answers first. Each one ends with the technical detail, for when you want it.</p>
        </div>
        <span className="pw-symbol pw-symbol--accent" aria-hidden><LifeBuoy size={20} /></span>
      </header>

      <section className="pw-card help-faq" aria-labelledby="help-questions">
        <h2 id="help-questions">Common questions</h2>
        <div>
          <Question id="what" question="What is Pusaka?"
            tech="The plan is a set of smart contracts: a home vault on Base Sepolia and a linked vault on Unichain Sepolia. Reactive Network makes the automatic steps.">
            <p>
              An inheritance plan for your crypto. You choose your heirs and how to split, and then the plan waits. While you’re
              active, nothing happens. If you go quiet for the waiting time you chose, the payout countdown starts, you still get a
              last chance to cancel, and then your heirs are paid automatically.
            </p>
          </Question>

          <Question id="test-mode" question="Is this real money?"
            tech="Sepolia and Lasna are the names of these test networks. That is what “Testnets” in the top bar means.">
            <p>
              No. For now Pusaka runs on test networks (Base Sepolia, Unichain Sepolia and Reactive Lasna). Their ETH is free
              test money with no value, so you can try everything safely.
            </p>
            <p>To create a real plan on the test network, your wallet needs a little test ETH. Base keeps a list of faucets that hand it out for free; some ask you to sign in first.</p>
            <div className="help-links"><External href={FAUCET_URL}>Get free test ETH</External></div>
          </Question>

          <Question id="wallet" question="What is a wallet, and how do I get one?"
            tech="Pusaka connects to wallets that run in your browser (EIP-6963 or injected wallets). It never asks for your recovery phrase.">
            <p>
              A crypto wallet is an app that holds your crypto and asks you to approve every action. To create a real plan, install
              a browser wallet such as MetaMask or Rabby (both free), create a wallet, and write its recovery phrase down somewhere
              safe. Then come back and press Connect wallet.
            </p>
            <p>Just looking around? The demo needs no wallet at all.</p>
            <div className="help-links">
              {WALLET_INSTALLS.map(({ name, url }) => <External key={name} href={url}>Install {name}</External>)}
              <Link className="pw-link" to="/demo">Try the demo</Link>
            </div>
          </Question>

          <Question id="address" question="What is a wallet address?"
            tech="Pusaka accepts any EVM address. When an address mixes capital and small letters, they must match its checksum, which catches typos.">
            <p>
              It works like an account number for a wallet: <span className="mono">0x</span> followed by 40 letters and numbers,
              for example <span className="mono">0x71C7…976F</span>. It is safe to share, and it is not an email or a name.
            </p>
            <p>
              Your heirs and trusted contacts each need one. Ask them to open their wallet app and copy their address. The same
              address works on Base and on Unichain.
            </p>
          </Question>

          <Question id="proof-of-life" question="How does the plan know I’m still here?">
            <p>Do any of these before the waiting time runs out, and the countdown starts again from that moment.</p>
            <ProofOfLife tech />
          </Question>

          <Question id="claim" question="What happens if I go quiet?"
            tech="Reactive’s scheduled checks notice each deadline and call the plan. If they are ever late, anyone can push the next step from the plan page; early or repeated calls change nothing.">
            <ol className="help-steps">
              <li>The waiting time you chose (for example six months) passes with no sign of life.</li>
              <li>The payout countdown starts. Pusaka calls this <em>opening a claim</em>. Two of your three trusted contacts can also start it early, for example if they know you have died.</li>
              <li>The review period follows: your last chance to cancel. Press Check in (it reads Stop claim then) and the plan simply goes back to waiting. Nothing is lost.</li>
              <li>If nobody stops it, every heir is paid automatically: from the Base vault first, then from the Unichain vault, in the same shares.</li>
            </ol>
          </Question>

          <Question id="heirs" question="What do my heirs need to do?"
            tech="If a transfer to an heir fails, the vault keeps that share for them, and they can withdraw it later to any address.">
            <p>
              Almost nothing. Each heir needs a wallet address, and that is all: the payout arrives in their wallet by itself, and
              they pay no fees. After you create the plan, send each heir their own link. It shows their share and when it would arrive.
            </p>
            <p>
              An heir without the link can paste their wallet address in <Link className="help-inline" to="/for-me">Plans for me</Link> to
              find every plan that names them. Nothing is signed or sent.
            </p>
          </Question>

          <Question id="lost-wallet" question="What if I lose my wallet?"
            tech="The backup is an ordinary heir address, so no extra contract is involved. At payout each vault collects the smaller of your allowance and your balance of every pledged token with transferFrom. A revoked allowance or a failing token never blocks the payout.">
            <p>
              Pusaka can be your backup too. Create a plan whose only heir is a second wallet you own, with its recovery phrase
              kept somewhere else. If you ever lose this wallet, it goes quiet, and after the waiting time and the review period
              the plan sends everything to your backup wallet by itself.
            </p>
            <p>
              That includes the WETH and USDC you pledged, even though they are still in the lost wallet: the pledge already lets
              the plan collect them at payout, so no one has to sign for the old wallet again.
            </p>
            <p>
              It is made for a lost wallet, not a stolen one. Whoever holds your keys can withdraw from the vaults and close the
              plan, and every transfer they send restarts the waiting time. A wallet has one plan at a time, so a backup plan takes
              the place of a family plan; your backup wallet can hold its own plan for your family.
            </p>
          </Question>

          <Question id="reactive" question="What is Reactive, and who holds my money?"
            tech="PusakaReactive, a contract on Reactive Lasna, subscribes to the plan’s events and runs scheduled checks. Its callbacks are the transactions it makes on Base and Unichain.">
            <p>
              Reactive Network is an automated network that watches Base and Unichain and runs your plan’s steps when their time
              comes: restarting the wait when you’re active, starting the payout countdown, and paying your heirs.
            </p>
            <p>
              It never holds your money. Your ETH sits in the plan’s vaults, which only follow the plan’s rules, and WETH or USDC you
              pledge stays in your wallet until a payout. While the plan is waiting, only you can take money out of the vaults.
            </p>
          </Question>

          <Question id="fees" question="What does it cost?"
            tech="The automation fee goes into each vault’s callback reserve. If it runs out, the unpaid amount (debt) pauses the automatic steps until someone uses Fund fees. Anyone can still push the plan forward by hand.">
            <p>
              Your wallet charges a network fee (gas) for each action you approve, and the plan keeps a small automation fee, paid
              upfront, so Reactive can make its automatic steps. On the test networks, all of it is test money.
            </p>
          </Question>
        </div>
      </section>

      <section id="glossary" className="pw-card help-glossary" aria-labelledby="help-glossary">
        <h2 id="help-glossary">Words you may see</h2>
        <dl className="help-terms">
          {TERMS.map(({ term, plain, tech }) => (
            <div key={term}>
              <dt>{term}</dt>
              <dd>{plain}{tech && <small>{tech}</small>}</dd>
            </div>
          ))}
        </dl>
      </section>

      <nav className="help-more" aria-label="More help">
        <Link className="pw-link" to="/demo">Watch the demo</Link>
        <DocsLink className="pw-link">Technical docs</DocsLink>
        <External href={REPO_URL}>Source code</External>
      </nav>
    </div>
  );
}
