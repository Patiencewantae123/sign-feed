// Where each site keeps its post text. Sites change their layouts often, so
// when buttons stop appearing, update this file. Selecting text still works
// because it doesn't use these selectors.
//
// selectors:  posts and comments that get a button after them
// videoText:  text that describes a video, best choice first. Used by the video
//             panel, because buttons added here are often hidden or squashed.
// videoPath:  pages that are always for watching a video, whatever its size
// captions:   on-screen captions, if the site puts them in the page as text
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const SITES = [
    {
      name: 'YouTube',
      hosts: ['youtube.com'],
      // These boxes cut off anything extra inside them, so the button goes after
      // the box. The description box can also hold a hidden copy of its text.
      outer: 'ytd-watch-metadata h1, ytd-watch-metadata ytd-text-inline-expander',
      selectors: [
        'ytd-watch-metadata h1 yt-formatted-string',
        'ytd-watch-metadata ytd-text-inline-expander #attributed-snippet-text',
        'ytd-watch-metadata ytd-text-inline-expander #expanded yt-attributed-string',
        'ytd-comment-view-model #content-text',
        'ytd-comment-renderer #content-text',
        'ytd-backstage-post-renderer #content-text',
      ],
      videoText: [
        'ytd-watch-metadata h1 yt-formatted-string',
        'yt-shorts-video-title-view-model h1',
        'yt-shorts-video-title-view-model h2',
      ],
      videoPath: /^\/(watch|shorts\/|live\/)/,
      captions: '.ytp-caption-segment',
    },
    {
      name: 'Facebook',
      hosts: ['facebook.com'],
      selectors: [
        '[data-ad-rendering-role="story_message"]',
        '[data-ad-comet-preview="message"]',
        '[data-ad-preview="message"]',
      ],
      // Also /name/videos/123 and /name/videos/title/123, but not the list at /name/videos.
      videoPath: /^\/(watch|reel)(\/|$)|^\/[^/]+\/videos\/(?:[^/]+\/)?\d+(\/|$)/,
    },
    {
      name: 'Instagram',
      hosts: ['instagram.com'],
      selectors: ['article h1[dir="auto"]', 'main h1[dir="auto"]'],
      // Also /name/reel/abc, but not the list at /name/reels/.
      videoPath: /^\/reels?\/|^\/[^/]+\/reel\/[^/]+/,
    },
    {
      name: 'X',
      hosts: ['x.com', 'twitter.com'],
      selectors: ['[data-testid="tweetText"]'],
      videoPath: /\/status\/\d+\/video\//,
    },
    {
      name: 'TikTok',
      hosts: ['tiktok.com'],
      selectors: ['[data-e2e="comment-level-1"]', '[data-e2e="comment-level-2"]'],
      videoText: ['[data-e2e="browse-video-desc"]', '[data-e2e="video-desc"]'],
      videoPath: /\/video\/\d+/,
    },
  ];

  function siteFor(hostname) {
    return (
      SITES.find((site) => site.hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))) ?? null
    );
  }

  Object.assign(SF, { SITES, siteFor });
})();
