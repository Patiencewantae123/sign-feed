// Icons, drawn as SVG in the page. Some sites block image files, so these don't
// use any. Every icon goes with text, so screen readers skip it.
(() => {
  const SF = (globalThis.SignFeed ??= {});

  const NS = 'http://www.w3.org/2000/svg';

  // Each one is 24 x 24. "fill" is filled in, and "line" is drawn as a line.
  const ICONS = {
    hand: {
      fill: 'M7.1 12.1h11.7l-.5 4.1c-.5 3.6-2.7 5.6-5.9 5.6-2.4 0-4.1-.9-5.4-2.8l-1.8-2.700z',
      line: 'M8.5 12.6 7.8 6.3M11.7 12V4.3M14.9 12.2l.5-6.4M17.6 13.2l1.2-4.5M7 17.1l-3-3.5',
      width: 2.7,
    },
    play: { fill: 'M8 5.5v13c0 .8.9 1.3 1.6.8l9.600-6.500a1 1 0 0 0 0-1.600L9.600 4.700C8.900 4.200 8 4.700 8 5.500z' },
    pause: { line: 'M8.500 6.500v11M15.500 6.500v11', width: 4 },
    stop: { line: 'M8.500 8.500h7v7h-7z', fill: 'M8 8h8v8H8z', width: 2.500 },
    previous: { line: 'M15 5.500 8.500 12l6.500 6.500', width: 2.600 },
    next: { line: 'M9 5.500 15.500 12 9 18.500', width: 2.600 },
    close: { line: 'm6.500 6.500 11 11M17.500 6.500l-11 11', width: 2.400 },
    speech: { line: 'M4 10.500v3M8 7.500v9M12 4.500v15M16 7.500v9M20 10.500v3', width: 2.400 },
    screen: { line: 'M5.500 9V6h13v3M12 6v12.500M9.500 18.500h5', width: 2.400 },
    lookup: { line: 'M10.500 16.500a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM15 15l4.500 4.500', width: 2.400 },
    info: { line: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.500M12 7.500v.1', width: 2.200 },
    latest: { line: 'M12 5v13M6.500 12.500 12 18l5.500-5.500', width: 2.400 },
    refresh: { line: 'M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500v4h-4', width: 2.300 },
  };

  function icon(name) {
    const { fill, line, width } = ICONS[name];
    const svg = document.createElementNS(NS, 'svg');
    const add = (d, attributes) => {
      const path = document.createElementNS(NS, 'path');
      for (const [key, value] of Object.entries({ d, ...attributes })) path.setAttribute(key, value);
      svg.append(path);
    };
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', `icon icon-${name}`);
    svg.setAttribute('aria-hidden', 'true');
    if (fill) add(fill, { fill: 'currentColor' });
    if (line) {
      add(line, {
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': width,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      });
    }
    return svg;
  }

  Object.assign(SF, { ICONS, icon });
})();
