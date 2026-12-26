/**
 * Public facts about Smokey Chilly (Vesu, Surat), taken from the details that three or more public listings
 * agree on (Restaurant Guru, magicpin, District). Listings disagree on the rest (outlet, veg status, ratings),
 * so those are deliberately not shown. Edit this file when the owner confirms or changes anything.
 */
const PLACE = 'Smokey Chilly, VIP Road, Near Nandini-3, Vesu, Surat';

export const BRAND = {
  name: 'Smokey Chilly',
  tagline: 'North Indian, Chinese, Italian and Mexican, cooked fresh and served at your table.',
  locality: 'Vesu, Surat',
  /** As shown on the Google Maps listing: inside Drifft, beside Shell Petrol Pump (on VIP Road). */
  address: ['Inside Drifft, beside Shell Petrol Pump', 'VIP Road, Vesu, Surat, Gujarat 395007'],
  googleRating: { value: 4.7, count: 169 },
  phone: '+91 95129 34955',
  phoneHref: 'tel:+919512934955',
  timezone: 'Asia/Kolkata',
  /** Minutes after midnight. Listings show the same hours every day. */
  opensAt: 17 * 60 + 45,
  closesAt: 23 * 60,
  hoursLabel: '5:45 PM – 11:00 PM',
  costForTwo: 1200,
  cuisineTicker: ['North Indian', 'Chinese', 'Italian', 'Mexican', 'Fast food', 'Biryani', 'Shakes'],
  services: [
    { title: 'Dine-in', text: 'Indoor seating, order from your table.' },
    { title: 'Takeaway', text: 'Order ahead and pick it up.' },
    { title: 'Delivery', text: 'Hot food, brought to your door.' },
    { title: 'Cards accepted', text: 'Pay by card or at your table.' },
  ],
  directionsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(PLACE)}`,
  mapEmbedUrl: `https://www.google.com/maps?q=${encodeURIComponent(PLACE)}&output=embed`,
} as const;

/** Dish names are the ones public listings and reviews mention. Confirm against the real menu before launch. */
export const CUISINES = [
  { slug: 'north-indian', name: 'North Indian', photo: 'indian', blurb: 'Rich gravies, fresh kulcha and crisp papad.', dishes: ['Paneer dishes', 'Kulcha', 'Papad', 'Biryani'] },
  { slug: 'chinese', name: 'Chinese', photo: 'chinese', blurb: 'Wok-tossed noodles and fried rice with a kick.', dishes: ['Fried rice', 'Noodles', 'Soups', 'Oriental sauces'] },
  { slug: 'italian', name: 'Italian', photo: 'pizza', blurb: 'Stone-baked pizza and creamy comfort plates.', dishes: ['Pizza', 'Risotto', 'Sandwiches'] },
  { slug: 'mexican', name: 'Mexican', photo: 'mexican', blurb: 'Enchiladas, Mexican rice and bold flavours.', dishes: ['Enchiladas', 'Mexican rice', 'Herb rice'] },
] as const;
