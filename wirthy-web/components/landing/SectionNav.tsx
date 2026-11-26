// Section headings across the top of the landing page; the one being read is highlighted.
// The page scrolls inside LandingPage's root div, not the window, so everything here
// measures against `scrollRoot`.

'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

export interface LandingSection {
  id: string;
  label: string;
}

interface SectionNavProps {
  sections: LandingSection[];
  scrollRoot: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
}

/** Scroll `root` so the section starts at `line`, the bottom edge of the sticky bars. */
function scrollToSection(root: HTMLElement, id: string, first: boolean, line: number, smooth: boolean) {
  const el = document.getElementById(id);
  if (!el) return;
  const top = first ? 0 : root.scrollTop + el.getBoundingClientRect().top - line;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.scrollTo({ top, behavior: smooth && !reduce ? 'smooth' : 'auto' });
}

export default function SectionNav({ sections, scrollRoot, children }: SectionNavProps) {
  // Starts on the first section on server and client alike (static export).
  const [active, setActive] = useState(sections[0]?.id ?? '');
  const navRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = scrollRoot.current;
    const nav = navRef.current;
    if (!root || !nav) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      // A section is current once its top passes the sticky bars' bottom edge.
      const line = nav.getBoundingClientRect().bottom + 2;
      let current = sections[0]?.id ?? '';
      for (const s of sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
      }
      // A short last section never reaches the line, so the page bottom selects it.
      if (root.scrollTop > 0 && root.scrollTop + root.clientHeight >= root.scrollHeight - 2) {
        current = sections[sections.length - 1]?.id ?? current;
      }
      setActive(current);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };

    root.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    // Honour a #section link on load; the sticky bars would otherwise cover its heading.
    const hash = window.location.hash.slice(1);
    let live = true;
    if (hash && sections.some((s) => s.id === hash)) {
      const toHash = () => {
        if (live) scrollToSection(root, hash, hash === sections[0]?.id, nav.getBoundingClientRect().bottom, false);
      };
      toHash();
      // Web fonts reflow the text above the section, so place it again once they load.
      void document.fonts?.ready.then(toHash);
    }
    onScroll();

    return () => {
      live = false;
      root.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [scrollRoot, sections]);

  // On a narrow screen the link row scrolls sideways: keep the current link in view.
  useEffect(() => {
    const list = listRef.current;
    const link = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!list || !link) return;
    const left = link.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft) list.scrollLeft = left - 12;
    else if (left + link.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = left + link.offsetWidth - list.clientWidth + 12;
    }
  }, [active]);

  return (
    <nav className="landing-nav" aria-label="On this page" ref={navRef}>
      <div className="landing-nav-links" ref={listRef}>
        {sections.map((s, i) => (
          <a
            key={s.id}
            href={`#${s.id}`}
            className="landing-nav-link"
            aria-current={active === s.id ? 'true' : undefined}
            onClick={(e) => {
              const root = scrollRoot.current;
              const nav = navRef.current;
              if (!root || !nav) return;
              e.preventDefault();
              scrollToSection(root, s.id, i === 0, nav.getBoundingClientRect().bottom, true);
              window.history.replaceState(null, '', `#${s.id}`);
            }}
          >
            {s.label}
          </a>
        ))}
      </div>
      {children && <div className="landing-nav-cta">{children}</div>}
    </nav>
  );
}
