/** Demo menu. Recipe strings are "Ingredient:quantity" in the ingredient's base unit. */

/** name: [unit, cost per unit in paise, allergen, supplier index, category] */
export const INGREDIENTS: Record<string, [unit: 'g' | 'ml' | 'piece', cost: number, allergen: string | null, supplier: number, category: string]> = {
  'Espresso beans': ['g', 140, null, 0, 'Coffee'],
  'Filtered water': ['ml', 0.05, null, 2, 'Beverage'],
  'Fresh milk': ['ml', 6.5, 'Dairy', 1, 'Dairy'],
  'Oat milk': ['ml', 22, 'Gluten', 1, 'Dairy'],
  'Soy milk': ['ml', 14, 'Soy', 1, 'Dairy'],
  'Whipped cream': ['ml', 40, 'Dairy', 1, 'Dairy'],
  'Vanilla ice cream': ['g', 28, 'Dairy', 1, 'Dairy'],
  'Mozzarella cheese': ['g', 52, 'Dairy', 1, 'Dairy'],
  'Cheddar cheese': ['g', 60, 'Dairy', 1, 'Dairy'],
  Paneer: ['g', 40, 'Dairy', 1, 'Dairy'],
  Butter: ['g', 55, 'Dairy', 1, 'Dairy'],
  'Fresh cream': ['ml', 24, 'Dairy', 1, 'Dairy'],
  'Chocolate syrup': ['ml', 30, null, 2, 'Syrups'],
  'Caramel syrup': ['ml', 42, null, 2, 'Syrups'],
  'Hazelnut syrup': ['ml', 48, 'Nuts', 2, 'Syrups'],
  'Strawberry crush': ['ml', 24, null, 2, 'Syrups'],
  'Mango pulp': ['ml', 18, null, 3, 'Produce'],
  'Blue curacao syrup': ['ml', 36, null, 2, 'Syrups'],
  'Green apple syrup': ['ml', 32, null, 2, 'Syrups'],
  'Peach syrup': ['ml', 34, null, 2, 'Syrups'],
  'Black tea': ['g', 70, null, 0, 'Coffee'],
  'Sugar syrup': ['ml', 6, null, 2, 'Syrups'],
  Soda: ['ml', 3, null, 2, 'Beverage'],
  Ice: ['g', 0.4, null, 2, 'Beverage'],
  'Oreo cookies': ['piece', 500, 'Gluten', 2, 'Bakery'],
  'KitKat bar': ['piece', 2000, 'Dairy', 2, 'Bakery'],
  'Brownie slab': ['piece', 4500, 'Gluten', 4, 'Bakery'],
  Nutella: ['g', 75, 'Nuts', 2, 'Spreads'],
  'Waffle batter': ['g', 18, 'Eggs', 4, 'Bakery'],
  'Lava cake base': ['piece', 5500, 'Eggs', 4, 'Bakery'],
  'Pizza dough': ['g', 9, 'Gluten', 4, 'Bakery'],
  'Burger bun': ['piece', 900, 'Gluten', 4, 'Bakery'],
  'Sandwich bread': ['piece', 350, 'Gluten', 4, 'Bakery'],
  'Garlic bread loaf': ['piece', 2200, 'Gluten', 4, 'Bakery'],
  'Penne pasta': ['g', 16, 'Gluten', 2, 'Dry goods'],
  'Veg patty': ['piece', 1800, 'Gluten', 2, 'Frozen'],
  'French fries': ['g', 16, null, 2, 'Frozen'],
  'Nacho chips': ['g', 32, null, 2, 'Dry goods'],
  'Tomato sauce': ['g', 14, null, 2, 'Sauces'],
  'White sauce': ['g', 18, 'Dairy', 2, 'Sauces'],
  'BBQ sauce': ['g', 28, null, 2, 'Sauces'],
  'Mexican salsa': ['g', 30, null, 2, 'Sauces'],
  Mayonnaise: ['g', 20, 'Soy', 2, 'Sauces'],
  'Peri peri seasoning': ['g', 60, null, 2, 'Spices'],
  'Tikka marinade': ['g', 30, 'Dairy', 2, 'Sauces'],
  Onion: ['g', 4, null, 3, 'Produce'],
  Tomato: ['g', 5, null, 3, 'Produce'],
  Capsicum: ['g', 9, null, 3, 'Produce'],
  Lettuce: ['g', 22, null, 3, 'Produce'],
  Cucumber: ['g', 5, null, 3, 'Produce'],
  'Sweet corn': ['g', 14, null, 3, 'Produce'],
  Mushroom: ['g', 30, null, 3, 'Produce'],
  Jalapenos: ['g', 34, null, 2, 'Produce'],
  Olives: ['g', 55, null, 2, 'Produce'],
  'Fresh basil': ['g', 60, null, 3, 'Produce'],
  'Fresh mint': ['g', 20, null, 3, 'Produce'],
  Lime: ['piece', 500, null, 3, 'Produce'],
  Watermelon: ['g', 4, null, 3, 'Produce'],
  Garlic: ['g', 16, null, 3, 'Produce'],
  'Olive oil': ['ml', 95, null, 2, 'Oils'],
  Oregano: ['g', 90, null, 2, 'Spices'],
  'Black pepper': ['g', 110, null, 2, 'Spices'],
};

export const SUPPLIERS = [
  { name: 'Highland Roasters (demo)', contactName: 'Demo contact' },
  { name: 'Surat Dairy Co-op (demo)', contactName: 'Demo contact' },
  { name: 'City Food Wholesale (demo)', contactName: 'Demo contact' },
  { name: 'Green Basket Produce (demo)', contactName: 'Demo contact' },
  { name: 'Morning Oven Bakery (demo)', contactName: 'Demo contact' },
];

export type Art = 'cup' | 'glass' | 'pizza' | 'burger' | 'sandwich' | 'pasta' | 'snack' | 'dessert' | 'combo';
export type Flag = 'best' | 'chef' | 'featured' | 'rec' | 'combo' | 'egg' | 'out' | 'unavailable' | 'spicy' | 'hot';

export interface SeedItem {
  name: string;
  price: number;
  discount?: number;
  short: string;
  description: string;
  recipe: string;
  flags?: Flag[];
  color?: string;
}

export interface SeedCategory {
  name: string;
  description: string;
  section: string;
  art: Art;
  prep: number;
  serving: string;
  variants?: [name: string, extra: number, scale: number, serving: string][];
  addons?: string[];
  items: SeedItem[];
}

const SIZES: SeedCategory['variants'] = [['Regular', 0, 1, '240 ml'], ['Large', 40, 1.4, '350 ml']];
const PIZZA_SIZES: SeedCategory['variants'] = [['Regular', 0, 1, '8 inch'], ['Medium', 90, 1.4, '10 inch'], ['Large', 180, 1.9, '12 inch']];

export const ADDON_GROUPS: { name: string; selection: 'single' | 'multi'; min: number; max: number; addons: [name: string, price: number, recipe?: string][] }[] = [
  { name: 'Coffee extras', selection: 'multi', min: 0, max: 3, addons: [['Extra espresso shot', 40, 'Espresso beans:9'], ['Whipped cream', 30, 'Whipped cream:25'], ['Hazelnut syrup', 35, 'Hazelnut syrup:15']] },
  { name: 'Milk choice', selection: 'single', min: 0, max: 1, addons: [['Oat milk', 50, 'Oat milk:150'], ['Soy milk', 40, 'Soy milk:150']] },
  { name: 'Shake extras', selection: 'multi', min: 0, max: 2, addons: [['Extra chocolate', 30, 'Chocolate syrup:25'], ['Ice cream scoop', 40, 'Vanilla ice cream:60']] },
  { name: 'Sweetness', selection: 'single', min: 1, max: 1, addons: [['Regular sweet', 0], ['Less sweet', 0], ['No added sugar', 0]] },
  { name: 'Pizza toppings', selection: 'multi', min: 0, max: 4, addons: [['Extra cheese', 40, 'Mozzarella cheese:40'], ['Extra paneer', 50, 'Paneer:50'], ['Extra olives', 30, 'Olives:20'], ['Extra jalapenos', 25, 'Jalapenos:20']] },
  { name: 'Burger & sandwich extras', selection: 'multi', min: 0, max: 3, addons: [['Cheese slice', 30, 'Cheddar cheese:20'], ['Extra paneer', 50, 'Paneer:50'], ['Extra jalapenos', 25, 'Jalapenos:20']] },
  { name: 'Dessert extras', selection: 'multi', min: 0, max: 2, addons: [['Extra chocolate', 30, 'Chocolate syrup:25'], ['Ice cream scoop', 40, 'Vanilla ice cream:60']] },
];

export const CATEGORIES: SeedCategory[] = [
  {
    name: 'Hot Coffee', description: 'Freshly pulled espresso drinks', section: 'Coffee and beverages', art: 'cup', prep: 6, serving: '240 ml', variants: SIZES, addons: ['Coffee extras', 'Milk choice'],
    items: [
      { name: 'Espresso', price: 89, short: 'A short, intense shot with golden crema', description: 'A concentrated shot of freshly ground beans, pulled to order for a syrupy body and a lingering cocoa finish.', recipe: 'Espresso beans:9,Filtered water:30', color: '#3a2014' },
      { name: 'Americano', price: 109, short: 'Espresso lengthened with hot water', description: 'A double shot topped with hot water. Clean, aromatic and full of flavour without any milk.', recipe: 'Espresso beans:18,Filtered water:200', color: '#4a2a17' },
      { name: 'Cappuccino', price: 139, short: 'Equal parts espresso, milk and foam', description: 'Rich espresso under a thick cap of velvety steamed milk foam, finished with a dusting of cocoa.', recipe: 'Espresso beans:18,Fresh milk:150,Chocolate syrup:5', flags: ['best'], color: '#a8703f' },
      { name: 'Café Latte', price: 149, short: 'Smooth, milky and mellow', description: 'A shot of espresso folded into silky steamed milk with a light layer of microfoam.', recipe: 'Espresso beans:18,Fresh milk:200', color: '#c08a58' },
      { name: 'Mocha', price: 169, short: 'Espresso meets dark chocolate', description: 'Espresso and chocolate blended with steamed milk and crowned with whipped cream.', recipe: 'Espresso beans:18,Fresh milk:170,Chocolate syrup:30,Whipped cream:20', color: '#6e3f26' },
      { name: 'Caramel Latte', price: 179, discount: 159, short: 'Buttery caramel in a creamy latte', description: 'Our latte sweetened with caramel syrup and finished with a caramel drizzle.', recipe: 'Espresso beans:18,Fresh milk:200,Caramel syrup:25', flags: ['rec'], color: '#c98f4e' },
      { name: 'Hazelnut Coffee', price: 179, short: 'Roasted nut aroma in every sip', description: 'Espresso and steamed milk with fragrant hazelnut syrup.', recipe: 'Espresso beans:18,Fresh milk:180,Hazelnut syrup:25', color: '#94603a' },
    ],
  },
  {
    name: 'Cold Coffee', description: 'Iced and blended coffee', section: 'Coffee and beverages', art: 'glass', prep: 7, serving: '300 ml', variants: [['Regular', 0, 1, '300 ml'], ['Large', 50, 1.4, '420 ml']], addons: ['Coffee extras'],
    items: [
      { name: 'Classic Cold Coffee', price: 149, short: 'The all-time favourite, thick and frothy', description: 'Espresso blended with chilled milk, ice cream and a touch of sweetness.', recipe: 'Espresso beans:18,Fresh milk:200,Vanilla ice cream:60,Sugar syrup:20,Ice:80', flags: ['best', 'featured'], color: '#b17a4a' },
      { name: 'Iced Americano', price: 129, short: 'Crisp, bold and refreshing', description: 'A double shot poured over ice and cold water for a clean coffee hit.', recipe: 'Espresso beans:18,Filtered water:180,Ice:120', color: '#54301b' },
      { name: 'Iced Latte', price: 159, short: 'Cold milk layered with espresso', description: 'Espresso gently poured over iced milk for a smooth layered drink.', recipe: 'Espresso beans:18,Fresh milk:200,Ice:100', color: '#d2a374' },
      { name: 'Chocolate Cold Coffee', price: 179, short: 'Coffee and chocolate, well chilled', description: 'Our cold coffee blended with chocolate syrup and ice cream.', recipe: 'Espresso beans:18,Fresh milk:180,Chocolate syrup:30,Vanilla ice cream:60,Ice:80', color: '#7a4a2e' },
      { name: 'Caramel Frappé', price: 199, short: 'Icy caramel coffee with cream', description: 'Coffee, milk and caramel blended with ice, topped with whipped cream and more caramel.', recipe: 'Espresso beans:18,Fresh milk:160,Caramel syrup:30,Ice:150,Whipped cream:30', flags: ['chef'], color: '#c89257' },
    ],
  },
  {
    name: 'Milkshakes', description: 'Thick shakes made to order', section: 'Coffee and beverages', art: 'glass', prep: 8, serving: '350 ml', variants: [['Regular', 0, 1, '350 ml'], ['Large', 60, 1.4, '480 ml']], addons: ['Shake extras'],
    items: [
      { name: 'Chocolate Shake', price: 179, short: 'Deep chocolate, extra thick', description: 'Chocolate syrup and vanilla ice cream blended with chilled milk.', recipe: 'Fresh milk:200,Vanilla ice cream:100,Chocolate syrup:40', color: '#6b3b25' },
      { name: 'Oreo Shake', price: 199, short: 'Cookies and cream in a glass', description: 'Oreo cookies blitzed with ice cream and milk, topped with cookie crumbs.', recipe: 'Fresh milk:200,Vanilla ice cream:100,Oreo cookies:4', flags: ['best'], color: '#8d8079' },
      { name: 'KitKat Shake', price: 199, short: 'Crunchy wafer chocolate shake', description: 'KitKat blended into a creamy chocolate shake with wafer pieces.', recipe: 'Fresh milk:200,Vanilla ice cream:100,KitKat bar:1,Chocolate syrup:15', color: '#8a5132' },
      { name: 'Strawberry Shake', price: 189, short: 'Fruity, pink and creamy', description: 'Strawberry crush blended with ice cream and chilled milk.', recipe: 'Fresh milk:200,Vanilla ice cream:100,Strawberry crush:40', color: '#e28290' },
      { name: 'Mango Shake', price: 179, short: 'Ripe mango, smooth and sweet', description: 'Mango pulp blended with milk and a scoop of vanilla.', recipe: 'Fresh milk:200,Vanilla ice cream:60,Mango pulp:80', flags: ['out'], color: '#f0ad33' },
      { name: 'Brownie Shake', price: 229, discount: 199, short: 'A dessert you can sip', description: 'Fudgy brownie blended with chocolate, ice cream and milk, finished with brownie chunks.', recipe: 'Fresh milk:180,Vanilla ice cream:100,Brownie slab:1,Chocolate syrup:25', flags: ['chef'], color: '#5d3321' },
    ],
  },
  {
    name: 'Pizza', description: 'Hand-stretched and freshly baked', section: 'Pizza', art: 'pizza', prep: 18, serving: '8 inch', variants: PIZZA_SIZES, addons: ['Pizza toppings'],
    items: [
      { name: 'Margherita Pizza', price: 199, short: 'Tomato, mozzarella and fresh basil', description: 'A freshly baked, hand-stretched pizza topped with rich tomato sauce, creamy mozzarella cheese, fresh basil and Italian herbs.', recipe: 'Pizza dough:200,Tomato sauce:60,Mozzarella cheese:100,Fresh basil:5,Olive oil:10,Oregano:2,Black pepper:1', flags: ['best', 'featured'] },
      { name: 'Farmhouse Pizza', price: 299, short: 'Loaded with garden vegetables', description: 'Capsicum, onion, tomato, mushroom and sweet corn over mozzarella and tomato sauce.', recipe: 'Pizza dough:200,Tomato sauce:60,Mozzarella cheese:100,Capsicum:30,Onion:30,Tomato:30,Mushroom:25,Sweet corn:20,Oregano:2' },
      { name: 'Paneer Tikka Pizza', price: 329, short: 'Smoky paneer tikka on a crisp base', description: 'Marinated paneer tikka with onion and capsicum over tomato sauce and mozzarella.', recipe: 'Pizza dough:200,Tomato sauce:60,Mozzarella cheese:90,Paneer:70,Tikka marinade:20,Onion:30,Capsicum:30', flags: ['chef', 'spicy'] },
      { name: 'Mexican Pizza', price: 299, short: 'Jalapeños, salsa and a bit of heat', description: 'Mexican salsa, jalapeños, sweet corn, capsicum and onion with mozzarella.', recipe: 'Pizza dough:200,Mexican salsa:60,Mozzarella cheese:90,Jalapenos:25,Sweet corn:30,Capsicum:30,Onion:25', flags: ['spicy'] },
      { name: 'Double Cheese Pizza', price: 349, discount: 309, short: 'Twice the cheese, all the stretch', description: 'A generous layer of mozzarella and cheddar over tomato sauce.', recipe: 'Pizza dough:200,Tomato sauce:60,Mozzarella cheese:140,Cheddar cheese:60,Oregano:2', flags: ['best'] },
      { name: 'BBQ Paneer Pizza', price: 329, short: 'Sweet, smoky barbecue paneer', description: 'Paneer tossed in BBQ sauce with onion and capsicum on a mozzarella base.', recipe: 'Pizza dough:200,BBQ sauce:50,Mozzarella cheese:100,Paneer:70,Onion:30,Capsicum:25', flags: ['rec'] },
    ],
  },
  {
    name: 'Burgers', description: 'Stacked in toasted buns', section: 'Main kitchen', art: 'burger', prep: 12, serving: '1 burger', addons: ['Burger & sandwich extras'],
    items: [
      { name: 'Classic Veg Burger', price: 129, short: 'Crisp patty, fresh salad, house mayo', description: 'A golden vegetable patty with lettuce, tomato, onion and mayonnaise in a toasted bun.', recipe: 'Burger bun:1,Veg patty:1,Lettuce:15,Tomato:25,Onion:15,Mayonnaise:20' },
      { name: 'Cheese Burger', price: 159, short: 'The classic with melted cheddar', description: 'Vegetable patty, melted cheddar, lettuce, tomato and house mayo.', recipe: 'Burger bun:1,Veg patty:1,Cheddar cheese:25,Lettuce:15,Tomato:25,Mayonnaise:20', flags: ['best'] },
      { name: 'Crispy Paneer Burger', price: 189, short: 'Crunchy paneer with spiced mayo', description: 'A crisp-fried paneer slab with peri peri mayo, lettuce and onion.', recipe: 'Burger bun:1,Paneer:90,Mayonnaise:25,Peri peri seasoning:3,Lettuce:15,Onion:15', flags: ['featured', 'spicy'] },
      { name: 'Mexican Burger', price: 179, short: 'Salsa, jalapeños and cheddar', description: 'Vegetable patty with Mexican salsa, jalapeños, cheddar and lettuce.', recipe: 'Burger bun:1,Veg patty:1,Mexican salsa:25,Jalapenos:15,Cheddar cheese:20,Lettuce:15', flags: ['spicy'] },
      { name: 'Double Patty Burger', price: 229, discount: 199, short: 'Two patties, two slices of cheese', description: 'For a serious appetite: two patties, double cheddar, onion, lettuce and mayo.', recipe: 'Burger bun:1,Veg patty:2,Cheddar cheese:45,Onion:20,Lettuce:20,Mayonnaise:25' },
    ],
  },
  {
    name: 'Sandwiches', description: 'Grilled golden and crisp', section: 'Main kitchen', art: 'sandwich', prep: 10, serving: '2 halves', addons: ['Burger & sandwich extras'],
    items: [
      { name: 'Veg Grilled Sandwich', price: 119, short: 'Buttery grilled vegetables', description: 'Cucumber, tomato, onion and capsicum with butter, grilled until crisp.', recipe: 'Sandwich bread:3,Butter:12,Cucumber:30,Tomato:30,Onion:20,Capsicum:20' },
      { name: 'Cheese Corn Sandwich', price: 149, short: 'Sweet corn with melting cheese', description: 'Sweet corn and mozzarella with black pepper in buttery grilled bread.', recipe: 'Sandwich bread:3,Butter:12,Sweet corn:60,Mozzarella cheese:50,Black pepper:1', flags: ['rec'] },
      { name: 'Paneer Tikka Sandwich', price: 179, short: 'Tikka-spiced paneer, toasted', description: 'Paneer in tikka marinade with onion and capsicum, grilled.', recipe: 'Sandwich bread:3,Butter:10,Paneer:70,Tikka marinade:20,Onion:20,Capsicum:20', flags: ['spicy'] },
      { name: 'Club Sandwich', price: 199, short: 'Triple-decker with all the trimmings', description: 'Three layers of toast with vegetables, cheese, lettuce and mayonnaise.', recipe: 'Sandwich bread:4,Butter:12,Cheddar cheese:30,Lettuce:20,Tomato:30,Cucumber:30,Mayonnaise:25', flags: ['featured'] },
      { name: 'Chocolate Sandwich', price: 139, short: 'Warm, gooey and sweet', description: 'Chocolate spread and syrup grilled between buttered slices.', recipe: 'Sandwich bread:3,Butter:10,Nutella:30,Chocolate syrup:15' },
    ],
  },
  {
    name: 'Pasta', description: 'Penne tossed in house sauces', section: 'Main kitchen', art: 'pasta', prep: 15, serving: '1 bowl',
    items: [
      { name: 'White Sauce Pasta', price: 229, short: 'Creamy, cheesy comfort', description: 'Penne in a silky white sauce with mushroom, sweet corn and herbs.', recipe: 'Penne pasta:100,White sauce:120,Fresh cream:20,Mushroom:25,Sweet corn:20,Oregano:2', flags: ['best'] },
      { name: 'Red Sauce Pasta', price: 219, short: 'Tangy tomato and basil', description: 'Penne in a slow-cooked tomato sauce with garlic, basil and olive oil.', recipe: 'Penne pasta:100,Tomato sauce:130,Garlic:6,Fresh basil:4,Olive oil:10,Capsicum:20' },
      { name: 'Pink Sauce Pasta', price: 249, short: 'The best of red and white', description: 'Penne in a tomato-cream sauce with vegetables and parmesan-style cheese.', recipe: 'Penne pasta:100,Tomato sauce:60,White sauce:70,Capsicum:20,Sweet corn:20,Mozzarella cheese:20', flags: ['chef'] },
      { name: 'Cheesy Baked Pasta', price: 279, short: 'Oven-baked with a golden crust', description: 'Penne in white sauce under a bubbling blanket of mozzarella, baked until golden.', recipe: 'Penne pasta:100,White sauce:110,Mozzarella cheese:70,Cheddar cheese:20,Oregano:2', flags: ['rec'] },
    ],
  },
  {
    name: 'Snacks', description: 'Made for sharing', section: 'Snacks', art: 'snack', prep: 9, serving: '1 portion',
    items: [
      { name: 'Classic French Fries', price: 99, short: 'Crisp, golden and salted', description: 'Skin-on style fries, fried until crisp and lightly salted.', recipe: 'French fries:150' },
      { name: 'Peri Peri Fries', price: 129, short: 'Fries with a fiery dusting', description: 'Crisp fries tossed in peri peri seasoning.', recipe: 'French fries:150,Peri peri seasoning:6', flags: ['best', 'spicy'] },
      { name: 'Loaded Cheese Fries', price: 179, short: 'Smothered in cheese and jalapeños', description: 'Fries topped with melted cheddar, mozzarella and jalapeños.', recipe: 'French fries:160,Cheddar cheese:40,Mozzarella cheese:30,Jalapenos:15', flags: ['featured'] },
      { name: 'Garlic Bread', price: 139, short: 'Herb butter and toasted edges', description: 'Freshly toasted bread brushed with garlic butter and oregano.', recipe: 'Garlic bread loaf:1,Butter:20,Garlic:8,Oregano:1' },
      { name: 'Cheese Garlic Bread', price: 169, discount: 149, short: 'Garlic bread under melted mozzarella', description: 'Our garlic bread blanketed in mozzarella and baked.', recipe: 'Garlic bread loaf:1,Butter:20,Garlic:8,Mozzarella cheese:50,Oregano:1', flags: ['best'] },
      { name: 'Nachos with Cheese', price: 189, short: 'Crunchy chips, warm cheese, salsa', description: 'Corn nacho chips with cheese sauce, salsa and jalapeños.', recipe: 'Nacho chips:100,Cheddar cheese:40,Mexican salsa:40,Jalapenos:10' },
    ],
  },
  {
    name: 'Mocktails', description: 'Bright, fizzy and alcohol-free', section: 'Coffee and beverages', art: 'glass', prep: 6, serving: '350 ml', addons: ['Sweetness'],
    items: [
      { name: 'Virgin Mojito', price: 139, short: 'Mint, lime and soda', description: 'Muddled mint and lime with sugar syrup, ice and soda.', recipe: 'Fresh mint:8,Lime:1,Sugar syrup:20,Soda:200,Ice:100', flags: ['best'], color: '#cfe3a5' },
      { name: 'Blue Lagoon', price: 159, short: 'Citrus fizz in electric blue', description: 'Blue curacao syrup with lime and soda over ice.', recipe: 'Blue curacao syrup:30,Lime:1,Soda:200,Ice:100', color: '#39a5d8' },
      { name: 'Green Apple Mojito', price: 159, short: 'Crisp apple with fresh mint', description: 'Green apple syrup, mint, lime and soda.', recipe: 'Green apple syrup:30,Fresh mint:8,Lime:1,Soda:200,Ice:100', color: '#9cc93c' },
      { name: 'Watermelon Cooler', price: 149, short: 'Fresh watermelon, lightly minted', description: 'Fresh watermelon blended with lime and mint over ice.', recipe: 'Watermelon:220,Lime:1,Fresh mint:5,Ice:100', color: '#e4585b' },
      { name: 'Peach Iced Tea', price: 139, discount: 119, short: 'Brewed tea with ripe peach', description: 'Cold-brewed black tea sweetened with peach syrup.', recipe: 'Black tea:4,Peach syrup:30,Filtered water:200,Ice:120', color: '#d98a3d' },
    ],
  },
  {
    name: 'Desserts', description: 'Warm, chocolatey finishes', section: 'Desserts', art: 'dessert', prep: 10, serving: '1 plate', addons: ['Dessert extras'],
    items: [
      { name: 'Chocolate Brownie', price: 149, short: 'Warm and fudgy', description: 'A dense, fudgy brownie served warm with chocolate sauce.', recipe: 'Brownie slab:1,Chocolate syrup:20' },
      { name: 'Brownie with Ice Cream', price: 199, short: 'Hot brownie, cold scoop', description: 'Warm brownie topped with vanilla ice cream and chocolate sauce.', recipe: 'Brownie slab:1,Vanilla ice cream:80,Chocolate syrup:25', flags: ['best', 'featured'] },
      { name: 'Chocolate Waffle', price: 199, short: 'Crisp waffle, rich chocolate', description: 'A freshly pressed waffle drizzled with chocolate.', recipe: 'Waffle batter:140,Chocolate syrup:35,Butter:8', flags: ['egg'] },
      { name: 'Nutella Waffle', price: 249, short: 'Generous hazelnut spread', description: 'A warm waffle layered with Nutella.', recipe: 'Waffle batter:140,Nutella:45,Butter:8', flags: ['egg', 'chef'] },
      { name: 'Chocolate Lava Cake', price: 179, short: 'Molten centre, baked to order', description: 'A small chocolate cake with a flowing molten centre.', recipe: 'Lava cake base:1,Chocolate syrup:10', flags: ['egg', 'unavailable'] },
    ],
  },
  {
    name: 'Combo Meals', description: 'Better together, better value', section: 'Main kitchen', art: 'combo', prep: 18, serving: '1 combo',
    items: [
      { name: 'Burger + Fries + Cold Coffee', price: 329, short: 'Classic veg burger, fries and cold coffee', description: 'A Classic Veg Burger with a portion of French fries and a glass of Classic Cold Coffee.', recipe: 'Burger bun:1,Veg patty:1,Lettuce:15,Tomato:25,Mayonnaise:20,French fries:100,Espresso beans:18,Fresh milk:200,Vanilla ice cream:50,Ice:80', flags: ['combo', 'best'] },
      { name: 'Pizza + Garlic Bread + Mocktail', price: 449, discount: 419, short: 'Margherita, garlic bread and a mojito', description: 'A regular Margherita pizza with garlic bread and a Virgin Mojito.', recipe: 'Pizza dough:200,Tomato sauce:60,Mozzarella cheese:100,Fresh basil:5,Garlic bread loaf:1,Butter:20,Garlic:8,Fresh mint:8,Lime:1,Soda:200', flags: ['combo', 'featured'] },
      { name: 'Sandwich + Coffee', price: 229, short: 'Grilled sandwich with a cappuccino', description: 'A Veg Grilled Sandwich served with a Cappuccino.', recipe: 'Sandwich bread:3,Butter:12,Cucumber:30,Tomato:30,Onion:20,Espresso beans:18,Fresh milk:150', flags: ['combo'] },
      { name: 'Pasta + Garlic Bread', price: 349, short: 'White sauce pasta with garlic bread', description: 'A bowl of White Sauce Pasta with freshly toasted garlic bread.', recipe: 'Penne pasta:100,White sauce:120,Mushroom:25,Garlic bread loaf:1,Butter:20,Garlic:8', flags: ['combo', 'rec'] },
    ],
  },
];
