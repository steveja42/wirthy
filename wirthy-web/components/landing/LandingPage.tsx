// The product landing page at /. Every claim here traces to an ID in
// marketing/copy/claims.md (noted inline); don't add a sentence without one.
//
// `/` used to be a client redirect to the feed, and the extension's ?signin=1 /
// ?settings=1 deep links (plus the dev ?popover=1 switch) may still arrive here, so
// those are forwarded to /explore with their query intact.

'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import HeroBeacon from '@/components/brand/HeroBeacon';
import TopBar from '@/components/chrome/TopBar';
import SignInModal from '@/components/auth/SignInModal';
import SectionNav, { type LandingSection } from '@/components/landing/SectionNav';
import { useNostrAuth } from '@/hooks/useNostrAuth';
import { useBridgeAuth } from '@/hooks/useBridgeAuth';
import { WEB_STORE_URL } from '@/lib/constants';
import { countEvent } from '@/lib/analytics';

// Query params that belong to the feed page, not the landing page.
const FEED_PARAMS = ['signin', 'settings', 'popover'];

// Module scope: SectionNav's scroll effect depends on this array's identity.
const SECTIONS: LandingSection[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'extension', label: 'The extension' },
  { id: 'explore', label: 'Explore' },
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'privacy', label: 'Privacy' },
];

function InstallButton({ event, label = 'Add to Chrome — free' }: { event: string; label?: string }) {
  return (
    <a
      href={WEB_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="btn primary"
      style={{ textDecoration: 'none' }}
      onClick={() => countEvent(event, 'Install from /')}
    >
      {label}
    </a>
  );
}

export default function LandingPage() {
  const router = useRouter();
  const { auth, signInPubkey, setNip07Connected } = useNostrAuth();
  const { extensionPresent } = useBridgeAuth();
  const [signInOpen, setSignInOpen] = useState(false);
  const scrollRoot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (FEED_PARAMS.some((k) => params.has(k))) {
      router.replace('/explore' + window.location.search + window.location.hash);
    }
  }, [router]);

  return (
    <div className="landing" ref={scrollRoot}>
      {/* One sticky block, so the section nav always sits directly under the top bar. */}
      <div className="landing-sticky">
        <TopBar
          auth={auth}
          onSignIn={() => setSignInOpen(true)}
          extensionPresent={extensionPresent}
        />
        <SectionNav sections={SECTIONS} scrollRoot={scrollRoot}>
          <InstallButton event="install-extension-landing-nav" label="Add to Chrome" />
        </SectionNav>
      </div>

      <section id="overview" className="landing-hero">
        <div className="landing-hero-mark">
          <HeroBeacon />
        </div>
        <div className="hero-eyebrow">A browser extension and a public feed</div>
        {/* C-01, C-04, C-09 */}
        <h1 className="landing-hero-title">Clip anything on the web, <em>rate it, keep it</em></h1>
        {/* C-02, C-09, C-10, C-15 */}
        <p className="landing-hero-lede">
          The Wirthy browser extension captures what you read, layout and all, and saves it
          locally. Publish the clips worth sharing, and see what others published on Explore.
        </p>
        <div className="hero-cta">
          <InstallButton event="install-extension-landing" />
          <Link href="/explore" className="btn" style={{ textDecoration: 'none' }}>
            Explore public posts
          </Link>
        </div>
      </section>

      <section id="extension" className="landing-section" aria-labelledby="extension-title">
        <header className="landing-section-head">
          <div className="landing-kicker">The extension</div>
          <h2 id="extension-title" className="landing-section-title">Capture, rate and keep what you read</h2>
        </header>
        <div className="landing-prose">
          <h3>Keeps the page&apos;s structure</h3>
          {/* C-02, C-03 */}
          <p>
            A Reddit thread stays a thread, a Stack Overflow answer keeps its code blocks, and a
            forum post keeps its attribution. Dedicated handling covers Reddit, YouTube, Hacker
            News, Stack Overflow, Bluesky, Facebook, Twitter/X and phpBB and SMF forums, with
            structure detection for everything else.
          </p>
          <h3>Four ways to capture</h3>
          {/* C-01 */}
          <p>
            Save a text selection, a whole article, an entire page, or just a bookmark — from the
            toolbar icon, the right-click menu, or a keyboard shortcut.
          </p>
          <h3>Rate it yourself — or don&apos;t</h3>
          {/* C-04, C-05, C-06, C-07, C-08 */}
          <p>
            A five-level signal scale from Toxic through Ordinary to Masterpiece, qualifier tags
            for tone, utility and longevity, a category, and a note. All of it is optional, and
            nothing is scored automatically.
          </p>
          <h3>Saved locally</h3>
          {/* C-09, C-14, C-16 */}
          <p>
            Clips are saved locally, and no account is needed to start.
            Export everything as JSON, or import what you already have — including Evernote
            exports.
          </p>
          <h3>Publish your picks, if you want</h3>
          {/* C-10, C-11, C-18 */}
          <p>
            At capture time you choose: keep a clip local, publish it to Nostr, or both. A
            published post is signed with your own key, and its rating travels as labels other
            Nostr clients can read.
          </p>
        </div>
      </section>

      <section id="explore" className="landing-section landing-section--tint" aria-labelledby="explore-title">
        <header className="landing-section-head">
          <div className="landing-kicker">Explore</div>
          <h2 id="explore-title" className="landing-section-title">Public posts, filtered your way</h2>
          <Link href="/explore" className="landing-section-link">Open Explore →</Link>
        </header>
        <div className="landing-prose">
          <h3>No algorithm</h3>
          {/* C-15 */}
          <p>
            Filter public posts by signal level, qualifier or category, narrow them to the people
            you follow or to what&apos;s unread, or search. Nothing decides what you see — you do.
          </p>
          <h3>Like and reply</h3>
          {/* C-21 */}
          <p>
            Like a post or reply to it on the page, signed by your browser&apos;s Nostr wallet.
            Likes and replies made in other Nostr clients show up too.
          </p>
          <h3>Every post has a link</h3>
          {/* C-22 */}
          <p>
            Each post has its own page, and so does each publisher — share either with a plain
            link.
          </p>
          <h3>What a post is</h3>
          {/* C-04, C-05, C-06, C-07, C-10 */}
          <p>
            A <strong>post</strong> is a clip someone chose to publish from the extension. It can
            carry their assessment — a <strong>Signal</strong> rating, <strong>Qualifier</strong>{' '}
            tags and a <strong>Category</strong> — or just the clip itself. Clips nobody publishes
            are only saved locally.
          </p>
          <p className="landing-prose-note">
            Clips are local and private, but not encrypted — that&apos;s designed and not yet built.
          </p>
        </div>
      </section>

      <section id="roadmap" className="landing-section" aria-labelledby="roadmap-title">
        <header className="landing-section-head">
          <div className="landing-kicker">Roadmap</div>
          <h2 id="roadmap-title" className="landing-section-title">What&apos;s planned</h2>
        </header>
        <div className="landing-prose">
          <h3>Tipping</h3>
          <p>
            Send a small amount of Bitcoin straight to someone whose post you valued — so praising
            good work can mean more than a click.
          </p>
          <h3>Firefox, Android and iOS</h3>
          <p>
            The extension runs in Chrome and other Chromium browsers today. A Firefox version is
            planned, and so are apps for Android and iOS.
          </p>
        </div>
      </section>

      <section id="privacy" className="landing-section landing-section--last" aria-labelledby="privacy-title">
        <header className="landing-section-head">
          <div className="landing-kicker">Privacy</div>
          <h2 id="privacy-title" className="landing-section-title">No cookies, no ads</h2>
        </header>
        <div className="landing-prose">
          {/* C-17 */}
          <p>
            There are no analytics in the extension. This website counts visits with GoatCounter,
            which uses no cookies and collects no personal data.{' '}
            <Link href="/privacy">Privacy policy →</Link>
          </p>
          <div className="landing-prose-cta">
            <InstallButton event="install-extension-landing-footer" />
          </div>
          <p className="landing-prose-foot">
            Free, open source, no ads. Wirthy is a small, independent project. If something is
            broken or missing,{' '}
            <Link href="/feedback">tell us — or help keep it going →</Link>
          </p>
        </div>
      </section>

      {signInOpen && (
        <SignInModal
          onClose={() => setSignInOpen(false)}
          onSignedIn={(pubkey) => signInPubkey(pubkey)}
          onNip07SignedIn={(pubkey) => setNip07Connected(pubkey)}
        />
      )}
    </div>
  );
}
