/**
 * Customer reviews for the home page carousel. Add only real reviews, with the guest's permission or copied
 * from a public listing, and leave out `sample` on them.
 *
 * Entries marked `sample` are layout placeholders. They are shown in local development only, never on the live site.
 */
export interface Review {
  name: string;
  rating: number;
  text: string;
  sample?: boolean;
}

export const REVIEWS: Review[] = [
  { name: 'Guest name', rating: 5, text: 'A real review goes here: what the guest enjoyed, in their own words.', sample: true },
  { name: 'Guest name', rating: 4, text: 'Two or three sentences reads best in this space.', sample: true },
  { name: 'Guest name', rating: 5, text: 'Add as many reviews as you like and the carousel will scroll through them.', sample: true },
  { name: 'Guest name', rating: 5, text: 'Replace these samples in src/config/reviews.ts.', sample: true },
];
