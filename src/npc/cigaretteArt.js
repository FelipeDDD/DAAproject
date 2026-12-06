function iconFrame(points) {
  const x = Math.min(...points.map(([x]) => x)) - 2;
  const y = Math.min(...points.map(([, y]) => y)) - 2;
  return Object.freeze({
    x, y,
    width: Math.max(...points.map(([x]) => x)) + 2 - x,
    height: Math.max(...points.map(([, y]) => y)) + 2 - y,
    sourceWidth: 1254,
    sourceHeight: 1254,
    clipPath: `polygon(${points.map(([x, y]) => `${x}px ${y}px`).join(', ')}) fill-box`,
  });
}

// Coordinates in the original -inv.png files. They follow the foil edges,
// leaving the dark parts of the print intact while hiding the backdrop.
export const CIGARETTE_ICON_FRAMES = Object.freeze({
  standard: iconFrame([[529, 480], [680, 448], [731, 483], [730, 729], [577, 762], [529, 728]]),
  rare: iconFrame([[529, 475], [684, 442], [735, 481], [732, 730], [577, 765], [529, 729]]),
  green: iconFrame([[538, 502], [677, 465], [723, 496], [725, 728], [588, 763], [538, 731]]),
  blue: iconFrame([[544, 497], [681, 467], [727, 491], [723, 725], [589, 754], [544, 733]]),
});

export const CIGARETTE_ORIGINAL_CARD_CLIP = 'polygon(19% .5%,90% 3.5%,92% 4.5%,92% 87%,90.5% 89.5%,19% 89.5%,9.5% 86%,9.5% 8%)';
export const CIGARETTE_EDITION_CARD_CLIP = 'polygon(19% .7%,89% 3.8%,90.5% 4.5%,90.5% 90.4%,89.3% 91.7%,19% 91.7%,9% 89.5%,9% 7%)';
