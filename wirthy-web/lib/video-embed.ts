// Click-to-play: map a captured video URL to a privacy-conscious embed.
//
// A clip stores a poster image plus the video's canonical URL — never the video
// bytes. The bytes are unstorable: platform CDNs serve them behind expiring
// signed tokens (an fbcdn/cdninstagram URL 403s within days), and a `blob:` MSE
// source dies with the tab it was captured in. So playback has to come from the
// platform's own embed player, resolved from the canonical URL at view time.
//
// Nothing loads until the viewer clicks. That keeps a library of clips fast, and
// means opening a clip does not silently tell YouTube/Instagram/etc. that this
// person is looking at it — the network request only happens on an explicit
// play. Where a provider offers a no-cookie host (YouTube), it is preferred.

export interface VideoEmbed {
  /** URL for the <iframe> that plays the video inline. */
  embedUrl: string;
  /** Human label for the provider, e.g. "YouTube". */
  provider: string;
  /** Canonical watch page, for the "open on <provider>" fallback link. */
  href: string;
  /** True when embedUrl is a media FILE, played in a native <video> rather than an iframe. */
  direct?: boolean;
  /** True when that file is audio (a podcast MP3), played in a native <audio>. */
  audio?: boolean;
  /** The file's host refuses a foreign Referer, so it must be requested without one. */
  noReferrer?: boolean;
  /** Loop silently, as the source site plays it (an X "GIF"). */
  loop?: boolean;
}

/**
 * An X video's own MP4, stamped on the play card at capture (`data-dx-video`).
 * Played natively because X's embed always renders the whole post around the
 * video. video.twimg.com answers 403 to a wirthy.app Referer, 200 to none.
 */
export function resolveTweetVideoFile(src: string, postHref: string, gif: boolean): VideoEmbed | null {
  let u: URL;
  try { u = new URL(src); } catch { return null; }
  if (u.protocol !== 'https:' || u.hostname !== 'video.twimg.com' || !/\.mp4$/i.test(u.pathname)) return null;
  // X serves every "GIF" from /tweet_video/, which is how a cast (no gif flag) knows to loop it.
  const loop = gif || u.pathname.startsWith('/tweet_video/');
  return { embedUrl: u.href, provider: 'X', href: postHref, direct: true, noReferrer: true, loop };
}

/** A URL naming a playable media file rather than a page. */
const DIRECT_VIDEO_FILE_RE = /\.(mp4|webm|m4v|mov|ogv)$/i;
const DIRECT_AUDIO_FILE_RE = /\.(mp3|m4a|aac|oga|ogg|opus|wav|flac)$/i;

/**
 * Resolve a canonical media URL to an inline embed, or null when the provider
 * is unknown or offers no embeddable player. Callers must treat null as "keep
 * the existing link-out card" — never as an error.
 */
export function resolveVideoEmbed(rawUrl: string): VideoEmbed | null {
  let u: URL;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^www\./, '').toLowerCase();

  // YouTube — youtu.be/<id>, /watch?v=<id>, /embed/<id>, /shorts/<id>.
  // youtube-nocookie.com does not set tracking cookies until playback starts.
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    if (isYouTubeId(id)) return youtube(id, u.searchParams.get('t'));
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const fromQuery = u.searchParams.get('v');
    if (fromQuery && isYouTubeId(fromQuery)) return youtube(fromQuery, u.searchParams.get('t'));
    const m = u.pathname.match(/^\/(?:embed|v|shorts|live)\/([A-Za-z0-9_-]{6,})/);
    if (m && isYouTubeId(m[1])) return youtube(m[1], u.searchParams.get('t'));
  }

  // Vimeo — /<id> on the site, /video/<id> on the player host.
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = u.pathname.match(/(?:^|\/video\/|\/)(\d{6,})/)?.[1];
    if (id) {
      return {
        embedUrl: `https://player.vimeo.com/video/${id}`,
        provider: 'Vimeo',
        href: `https://vimeo.com/${id}`,
      };
    }
  }

  // Instagram — /p/, /reel/, /reels/ and /tv/ all embed through /<kind>/<code>/embed.
  // `/reels/` (plural) is the player ROUTE; the embeddable canonical form is the
  // singular `/reel/`, which is what Instagram's own rel=canonical reports.
  if (host === 'instagram.com') {
    const m = u.pathname.match(/^\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
    if (m) {
      const kind = m[1] === 'p' ? 'p' : m[1] === 'tv' ? 'tv' : 'reel';
      const canonical = `https://www.instagram.com/${kind}/${m[2]}/`;
      // NOTE: Instagram serves NO media-only embed. Measured, both routes
      // render the full post card — profile header, "View profile", "View more
      // on Instagram", the like/comment bar and a comment box — and
      // `embed/captioned` is strictly worse (adds the caption, taller). So the
      // surrounding chrome is cropped on our side; see .clip-video-embed's
      // Instagram rules in globals.css.
      return {
        embedUrl: `${canonical}embed/`,
        provider: 'Instagram',
        href: canonical,
      };
    }
  }

  // Snapchat is deliberately NOT here: it cannot be embedded at all.
  // Measured on a Spotlight permalink — `X-Frame-Options: DENY` plus
  // `frame-ancestors https://localhost:3000 https://www.snapchat.com`, so any
  // iframe is refused by the browser (0 videos, "Framing ... denied" console
  // error). There is also no embed route to fall back on: `/embed/<id>` 404s,
  // and `/spotlight/embed/<id>` returns 200 but plays a DIFFERENT video, i.e.
  // it ignores the id entirely. Returning null keeps the captured poster as a
  // plain link-out card, which is the honest behaviour.

  // TikTok — /@user/video/<id>; the embed player is keyed on the id alone.
  if (host === 'tiktok.com') {
    const id = u.pathname.match(/\/video\/(\d{6,})/)?.[1];
    if (id) {
      return {
        embedUrl: `https://www.tiktok.com/embed/v2/${id}`,
        provider: 'TikTok',
        href: rawUrl,
      };
    }
  }

  // X / Twitter — the platform embed renders the whole tweet, video included.
  if (host === 'twitter.com' || host === 'x.com') {
    const id = u.pathname.match(/\/status\/(\d{6,})/)?.[1];
    if (id) {
      return {
        embedUrl: `https://platform.twitter.com/embed/Tweet.html?id=${id}`,
        provider: 'X',
        href: rawUrl,
      };
    }
  }

  // Facebook — reels/videos/watch all play through the video plugin.
  if (host === 'facebook.com' || host === 'fb.watch') {
    if (/^\/(reel|watch|video|[^/]+\/videos)\b/.test(u.pathname) || host === 'fb.watch') {
      return {
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(rawUrl)}&show_text=false`,
        provider: 'Facebook',
        href: rawUrl,
      };
    }
  }

  // Reddit — a post's own video plays through Reddit's own oEmbed-style embed
  // page (embed.reddit.com), which renders the post's <shreddit-player>
  // directly — no API key, and it is the same official mechanism Reddit's own
  // oEmbed endpoint returns for outside embedding. v.redd.it itself has no
  // standalone player page: its HLS manifest is only playable inside a
  // <shreddit-player>, so a bare link to the .m3u8 is not embeddable.
  if (host === 'reddit.com') {
    const m = u.pathname.match(/^(\/r\/[^/]+\/comments\/[a-z0-9]+\/[^/]*\/?)/i);
    if (m) {
      const canonical = `https://www.reddit.com${m[1]}`;
      return {
        embedUrl: `https://embed.reddit.com${m[1]}?embed=true`,
        provider: 'Reddit',
        href: canonical,
      };
    }
  }

  // A direct media file (Nostr/Blossom uploads such as primal's content-addressed
  // .mp4) — public and permanent, so it plays natively with no provider player.
  if (u.protocol === 'https:' && DIRECT_VIDEO_FILE_RE.test(u.pathname)) {
    return { embedUrl: u.href, provider: 'video', href: u.href, direct: true };
  }
  if (u.protocol === 'https:' && DIRECT_AUDIO_FILE_RE.test(u.pathname)) {
    return { embedUrl: u.href, provider: 'audio', href: u.href, direct: true, audio: true };
  }

  // Rumble — the embed URL passes through; its watch page carries no derivable
  // player path. Odysee's does (`/@chan:0/stream:1` → `/$/embed/…`).
  if (host === 'rumble.com' && u.pathname.startsWith('/embed/')) {
    return { embedUrl: rawUrl, provider: 'Rumble', href: rawUrl };
  }
  if (host === 'odysee.com') {
    const claim = odyseeClaimPath(u);
    if (claim) {
      return {
        embedUrl: `https://odysee.com/%24/embed/${encodeURIComponent(claim)}?autoplay=true`,
        provider: 'Odysee',
        href: new URL(`https://odysee.com/${claim}`).href,
      };
    }
  }
  if (host === 'dailymotion.com' || host === 'geo.dailymotion.com') {
    const id = u.pathname.match(/\/video\/([A-Za-z0-9]+)/)?.[1];
    if (id) {
      return {
        embedUrl: `https://geo.dailymotion.com/player.html?video=${id}`,
        provider: 'Dailymotion',
        href: `https://www.dailymotion.com/video/${id}`,
      };
    }
  }

  return null;
}

/**
 * `@channel:0/stream:1` from an Odysee watch page or embed URL. Embed codes
 * percent-encode the path (`/%24/embed/%40chan%3A0%2F…`), so decode first.
 */
function odyseeClaimPath(u: URL): string | null {
  let path: string;
  try { path = decodeURIComponent(u.pathname); } catch { return null; }
  const embed = path.match(/^\/\$\/embed\/(.+?)\/?$/)?.[1];
  if (embed) {
    const legacy = embed.match(/^([^@/][^/]*)\/([0-9a-f]{40})$/i);
    return legacy ? `${legacy[1]}:${legacy[2]}` : embed;
  }
  // A watch page names a stream with a claim-id suffix; a bare channel page does not.
  return path.match(/^\/((?:@[^/]+\/)?[^/@$][^/]*:[0-9a-f]+)\/?$/i)?.[1] ?? null;
}

/** A YouTube id is 11 chars of the URL-safe alphabet; anything else is a path. */
function isYouTubeId(s: string): boolean {
  return /^[A-Za-z0-9_-]{11}$/.test(s);
}

function youtube(id: string, t: string | null): VideoEmbed {
  // `t` may be "90" or "1m30s"; the embed player wants plain seconds.
  const start = t ? parseTimecode(t) : 0;
  const qs = new URLSearchParams({ autoplay: '1', rel: '0' });
  if (start > 0) qs.set('start', String(start));
  return {
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?${qs}`,
    provider: 'YouTube',
    href: `https://www.youtube.com/watch?v=${id}`,
  };
}

function parseTimecode(t: string): number {
  if (/^\d+$/.test(t)) return parseInt(t, 10);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i);
  if (!m) return 0;
  return (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0));
}
