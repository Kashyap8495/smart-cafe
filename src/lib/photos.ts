/** Real photographs (Unsplash License, see public/photos/CREDITS.md), matched to menu items by keyword. */
export const PHOTOS = {
  coffee: '/photos/cappuccino.jpg',
  cold: '/photos/cold-coffee.jpg',
  pizza: '/photos/pizza.jpg',
  burger: '/photos/burger.jpg',
  pasta: '/photos/pasta.jpg',
  dessert: '/photos/dessert.jpg',
  indian: '/photos/indian.jpg',
  chinese: '/photos/chinese.jpg',
  mexican: '/photos/mexican.jpg',
} as const;

export type PhotoKey = keyof typeof PHOTOS;

const RULES: [PhotoKey, RegExp][] = [
  ['pizza', /pizza/i],
  ['burger', /burger|sandwich|fries/i],
  ['pasta', /pasta/i],
  ['dessert', /brownie|cake|waffle|lava|dessert|ice cream/i],
  ['cold', /cold|iced|frappe|shake|mojito|tea|cooler|lagoon/i],
  ['coffee', /coffee|latte|cappuccino|espresso|americano|mocha/i],
];

/** The photo that best matches a menu item name, or null if none fits. */
export function photoFor(name: string): { key: PhotoKey; src: string } | null {
  for (const [key, re] of RULES) if (re.test(name)) return { key, src: PHOTOS[key] };
  return null;
}
