/**
 * Draws the original demo artwork (food illustrations, cover, logo, app icons) so the demo never depends on
 * third-party image URLs or unlicensed photography. Every food image is labelled as a demo illustration.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { CATEGORIES, type Art, type SeedItem } from '../src/database/seeders/menu-data';

export const slug = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function random(seed: string) {
  let h = [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => ((h = (h * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const circle = (x: number, y: number, r: number, fill: string, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const rect = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;

function scatter(rnd: () => number, n: number, radius: number, draw: (x: number, y: number, a: number) => string) {
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rnd();
    const d = radius * Math.sqrt((i + 0.5) / n);
    out += draw(400 + Math.cos(a) * d, 400 + Math.sin(a) * d, rnd() * 360);
  }
  return out;
}

const TOPPINGS: [keyword: string, color: string, shape: 'dot' | 'ring' | 'leaf' | 'cube'][] = [
  ['Paneer', '#f7e3b0', 'cube'], ['Capsicum', '#4f8a3c', 'ring'], ['Onion', '#b9759b', 'ring'], ['Tomato:', '#d8452f', 'dot'],
  ['Mushroom', '#c9a27c', 'dot'], ['Sweet corn', '#f4c531', 'dot'], ['Jalapenos', '#6b9b37', 'ring'], ['Fresh basil', '#3f7d32', 'leaf'],
  ['Olives', '#2f2a26', 'ring'],
];

function toppings(rnd: () => number, recipe: string, radius: number) {
  return TOPPINGS.filter(([k]) => recipe.includes(k))
    .map(([, color, shape]) =>
      scatter(rnd, 11, radius * (0.75 + rnd() * 0.25), (x, y, a) => {
        const j = () => (rnd() - 0.5) * 60;
        const px = x + j();
        const py = y + j();
        if (shape === 'ring') return `<circle cx="${px}" cy="${py}" r="15" fill="none" stroke="${color}" stroke-width="7" stroke-dasharray="70 20" transform="rotate(${a} ${px} ${py})"/>`;
        if (shape === 'leaf') return `<path d="M${px - 26} ${py} q26 -30 52 0 q-26 30 -52 0z" fill="${color}" transform="rotate(${a} ${px} ${py})"/>`;
        if (shape === 'cube') return rect(px - 15, py - 15, 30, 30, 7, color, `stroke="#c98a3c" stroke-width="3" transform="rotate(${a} ${px} ${py})"`);
        return circle(px, py, 11, color);
      }),
    )
    .join('');
}

function food(art: Art, item: SeedItem, rnd: () => number): string {
  const liquid = item.color ?? '#a8703f';
  const plate = circle(400, 418, 300, '#000', 'opacity="0.12"') + circle(400, 400, 300, '#fbf8f2') + circle(400, 400, 245, 'none', 'stroke="#e6ded0" stroke-width="5"');
  switch (art) {
    case 'cup':
      return (
        plate +
        rect(580, 365, 120, 70, 35, '#fff', 'stroke="#e2d8c8" stroke-width="10"') +
        circle(400, 400, 200, '#fff', 'stroke="#e2d8c8" stroke-width="6"') +
        circle(400, 400, 168, liquid) +
        circle(400, 400, 168, 'none', 'stroke="#7a4a24" stroke-width="10" opacity="0.55"') +
        (item.recipe.includes('milk')
          ? `<path d="M400 500 C300 430 300 330 360 320 C390 315 400 345 400 355 C400 345 410 315 440 320 C500 330 500 430 400 500Z" fill="#f6e7cf" opacity="0.9"/><path d="M400 500 V300" stroke="#f6e7cf" stroke-width="9" opacity="0.8"/>`
          : circle(355, 355, 45, '#c98d52', 'opacity="0.55"') + circle(440, 430, 22, '#c98d52', 'opacity="0.45"'))
      );
    case 'glass': {
      const ice = item.recipe.includes('Ice:') ? Array.from({ length: 6 }, () => rect(300 + rnd() * 140, 270 + rnd() * 250, 58, 58, 12, '#fff', `opacity="0.38" transform="rotate(${rnd() * 60} 400 400)"`)).join('') : '';
      const cream = /Whipped|ice cream/.test(item.recipe)
        ? [[340, 215, 52], [420, 195, 66], [480, 225, 45], [405, 150, 40]].map(([x, y, r]) => circle(x, y, r, '#fdf6ea')).join('')
        : '';
      const garnish = item.recipe.includes('mint')
        ? `<path d="M470 215 q60 -75 115 -30 q-50 70 -115 30z" fill="#4e9540"/><path d="M455 215 q10 -90 75 -105 q15 75 -75 105z" fill="#63ab4f"/>`
        : '';
      return (
        circle(400, 690, 170, '#000', 'opacity="0.10" transform="matrix(1 0 0 0.18 0 566)"') +
        rect(470, 90, 26, 330, 13, '#6B4226', 'transform="rotate(14 483 255)"') +
        `<path d="M262 215 H538 L495 685 Q492 705 470 705 H330 Q308 705 305 685Z" fill="#ffffff" opacity="0.55"/>` +
        `<path d="M278 255 H522 L486 672 Q484 688 468 688 H332 Q316 688 314 672Z" fill="${liquid}"/>` +
        ice + cream + garnish +
        `<path d="M300 280 L328 650" stroke="#fff" stroke-width="16" stroke-linecap="round" opacity="0.45"/>`
      );
    }
    case 'pizza':
      return (
        circle(400, 418, 320, '#000', 'opacity="0.14"') + circle(400, 400, 320, '#a9713f') + circle(400, 400, 290, '#d99a4e') +
        circle(400, 400, 258, item.recipe.includes('White') ? '#f1dfae' : item.recipe.includes('BBQ') ? '#8a3b22' : '#c4452c') +
        scatter(rnd, 34, 222, (x, y) => circle(x, y, 30 + rnd() * 26, '#f6d987', 'opacity="0.92"')) +
        toppings(rnd, item.recipe, 215) +
        [0, 45, 90, 135].map((a) => `<path d="M110 400H690" stroke="#8d5a2e" stroke-width="3" opacity="0.5" transform="rotate(${a} 400 400)"/>`).join('')
      );
    case 'burger': {
      const patties = item.recipe.includes('Veg patty:2') ? 2 : 1;
      let y = 535;
      let layers = `<path d="M180 560 H620 Q620 640 540 640 H260 Q180 640 180 560Z" fill="#d9933f"/>`;
      const add = (h: number, svg: (top: number) => string) => {
        y -= h;
        layers += svg(y);
      };
      add(28, (t) => `<path d="M165 ${t + 14} q35 -22 70 0 t70 0 t70 0 t70 0 t70 0 t70 0 t55 0 v26 H165Z" fill="#5f9b3b"/>`);
      for (let i = 0; i < patties; i++) {
        add(58, (t) => rect(180, t, 440, 56, 28, item.recipe.includes('Paneer') ? '#e3a04d' : '#7d4a24'));
        if (item.recipe.includes('Cheddar')) add(14, (t) => `<path d="M185 ${t + 4} H615 L585 ${t + 42} L560 ${t + 16} H260 L225 ${t + 50} L205 ${t + 14}Z" fill="#f6b928"/>`);
      }
      add(26, (t) => rect(200, t, 400, 24, 12, '#d8452f'));
      add(150, (t) => `<path d="M175 ${t + 145} Q185 ${t} 400 ${t} Q615 ${t} 625 ${t + 145} Q625 ${t + 156} 610 ${t + 156} H190 Q175 ${t + 156} 175 ${t + 145}Z" fill="#dd9540"/>` + Array.from({ length: 14 }, () => `<ellipse cx="${270 + rnd() * 260}" cy="${t + 25 + rnd() * 60}" rx="9" ry="5" fill="#f8e6bd" transform="rotate(${rnd() * 90 - 45} 400 ${t + 50})"/>`).join(''));
      return circle(400, 650, 250, '#000', 'opacity="0.12" transform="matrix(1 0 0 0.16 0 546)"') + `<g transform="translate(0 ${Math.max(0, 180 - y) / 2})">${layers}</g>`;
    }
    case 'sandwich': {
      const filling = item.recipe.includes('Nutella') ? '#4a2616' : item.recipe.includes('Tikka') ? '#dd7a2c' : item.recipe.includes('Sweet corn') ? '#f4c531' : '#6ba23d';
      const half = (dx: number, dy: number, rot: number) =>
        `<g transform="translate(${dx} ${dy}) rotate(${rot} 400 400)"><path d="M250 270 L560 520 L250 520Z" fill="#d18f45" stroke="#d18f45" stroke-width="44" stroke-linejoin="round"/><path d="M262 300 L525 510 L262 510Z" fill="#efc073" stroke="#efc073" stroke-width="16" stroke-linejoin="round"/><path d="M250 540 H565" stroke="${filling}" stroke-width="30" stroke-linecap="round"/><path d="M260 565 H555" stroke="#d18f45" stroke-width="26" stroke-linecap="round"/>${[0, 1, 2].map((i) => `<path d="M${285 + i * 45} ${380 + i * 25} l-25 100" stroke="#a8652a" stroke-width="10" stroke-linecap="round" opacity="0.6"/>`).join('')}</g>`;
      return plate + half(-90, -40, -8) + half(75, 5, 12);
    }
    case 'pasta': {
      const sauce = item.recipe.includes('White') && item.recipe.includes('Tomato sauce') ? '#e8906a' : item.recipe.includes('White') ? '#f3dfa8' : '#c4452c';
      return (
        plate + circle(400, 400, 222, sauce) +
        scatter(rnd, 40, 190, (x, y, a) => rect(x - 34, y - 13, 68, 26, 12, '#f2c464', `stroke="#d9a13f" stroke-width="3" transform="rotate(${a} ${x} ${y})"`)) +
        toppings(rnd, item.recipe, 170) +
        scatter(rnd, 45, 200, (x, y) => circle(x, y, 3, '#3f6b2a'))
      );
    }
    case 'snack': {
      if (item.recipe.includes('Garlic bread')) {
        return plate + [0, 1, 2, 3].map((i) => `<g transform="rotate(${-18 + i * 3} 400 400)">${rect(205 + i * 100, 265, 88, 270, 36, '#c9853a')}${rect(216 + i * 100, 280, 66, 240, 28, item.recipe.includes('Mozzarella') ? '#f6dc8c' : '#efc173')}${circle(249 + i * 100, 340 + (i % 2) * 60, 9, '#4f7d33')}${circle(240 + i * 100, 440 - (i % 2) * 40, 7, '#4f7d33')}</g>`).join('');
      }
      if (item.recipe.includes('Nacho')) {
        return plate + scatter(rnd, 30, 210, (x, y, a) => `<path d="M${x} ${y - 55} L${x + 52} ${y + 36} L${x - 52} ${y + 36}Z" fill="#eeb04a" stroke="#c98526" stroke-width="5" transform="rotate(${a} ${x} ${y})"/>`) + scatter(rnd, 16, 150, (x, y) => circle(x, y, 17, rnd() > 0.5 ? '#f6c930' : '#cc4630')) + toppings(rnd, item.recipe, 150);
      }
      const fries = Array.from({ length: 34 }, () => {
        const x = 250 + rnd() * 280;
        return rect(x, 140 + rnd() * 140, 27, 330, 8, rnd() > 0.5 ? '#f6c143' : '#efb12f', `transform="rotate(${(x - 400) / 7 + (rnd() - 0.5) * 14} ${x} 450)"`);
      }).join('');
      const extra = item.recipe.includes('Peri') ? scatter(rnd, 60, 160, (x, y) => circle(x, y - 90, 4, '#c23a1f')) : item.recipe.includes('cheese') ? `<path d="M270 300 q40 70 90 20 q30 90 80 10 q40 60 90 -10 v-50 q-130 -60 -260 0Z" fill="#f7a81d"/>` : '';
      return circle(400, 690, 220, '#000', 'opacity="0.12" transform="matrix(1 0 0 0.18 0 566)"') + fries + extra + `<path d="M230 420 Q400 475 570 420 L530 680 Q528 695 510 695 H290 Q272 695 270 680Z" fill="#263A29"/><path d="M300 540 H500" stroke="#C58B57" stroke-width="10" stroke-linecap="round"/>`;
    }
    case 'dessert': {
      const scoop = item.recipe.includes('ice cream') ? circle(505, 300, 92, '#fbf0d3') + circle(470, 330, 38, '#fbf0d3') : '';
      if (item.recipe.includes('Waffle')) {
        let grid = rect(215, 215, 370, 370, 45, '#dd9a43');
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) grid += rect(240 + i * 82, 240 + j * 82, 68, 68, 14, '#b97629');
        return plate + grid + `<path d="M230 300 Q330 240 380 350 T520 370 Q600 420 520 500 T330 520" stroke="${item.recipe.includes('Nutella') ? '#6a3a1f' : '#47220f'}" stroke-width="30" fill="none" stroke-linecap="round"/>`;
      }
      if (item.recipe.includes('Lava')) {
        return plate + circle(400, 390, 150, '#4a2414') + circle(400, 370, 105, '#5c2f1b') + `<path d="M380 380 q60 -40 60 40 q0 60 60 90 q60 40 0 80 q-70 30 -90 -50 q-60 -60 -30 -160Z" fill="#2c1208"/>` + scatter(rnd, 30, 140, (x, y) => circle(x, y - 40, 4, '#fff'));
      }
      return plate + `<g transform="rotate(-10 400 400)">${rect(230, 300, 270, 230, 28, '#3f2012')}${rect(245, 285, 270, 215, 28, '#5a2f19')}</g>` + scoop + `<path d="M225 520 q60 -90 120 -40 t130 -60 t110 -20" stroke="#2f1508" stroke-width="18" fill="none" stroke-linecap="round"/>`;
    }
    default:
      return '';
  }
}

const BACKGROUNDS = [['#efe4d2', '#e2d2b8'], ['#dfe4d5', '#cbd3bc'], ['#eadbd0', '#dcc4b2']];

function scene(art: Art, item: SeedItem, view: number) {
  const rnd = random(item.name);
  const [a, b] = BACKGROUNDS[view];
  let content: string;
  if (art === 'combo') {
    const parts: Art[] = item.name.startsWith('Pizza') ? ['pizza', 'snack', 'glass'] : item.name.startsWith('Burger') ? ['burger', 'snack', 'glass'] : item.name.startsWith('Sandwich') ? ['sandwich', 'cup'] : ['pasta', 'snack'];
    const spots = parts.length === 3 ? [[-20, 50, 0.6], [350, 40, 0.52], [240, 340, 0.55]] : [[0, 120, 0.64], [330, 260, 0.56]];
    content = parts.map((p, i) => `<g transform="translate(${spots[i][0]} ${spots[i][1]}) scale(${spots[i][2]})">${food(p, { ...item, recipe: p === 'glass' && item.name.startsWith('Pizza') ? 'Fresh mint Ice:' : item.recipe, color: p === 'glass' ? (item.name.startsWith('Pizza') ? '#cfe3a5' : '#b17a4a') : '#b17a4a' }, rnd)}</g>`).join('');
  } else content = food(art, item, rnd);

  // Three views: full, close-up, and a styled angle on a different surface.
  const transform = view === 0 ? '' : view === 1 ? 'translate(-260 -230) scale(1.6)' : 'translate(65 75) scale(0.84) rotate(-9 400 400)';
  const deco = view === 2 ? [[90, 110], [700, 130], [110, 690], [690, 660]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="24" ry="14" fill="${i % 2 ? '#6b4226' : '#7b8b52'}" opacity="0.7" transform="rotate(${i * 57} ${x} ${y})"/>`).join('') : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800"><defs><radialGradient id="g" cx="35%" cy="28%" r="90%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="800" height="800" fill="url(#g)"/>${deco}<g transform="${transform}">${content}</g><rect x="586" y="752" width="200" height="34" rx="17" fill="#fff" opacity="0.85"/><text x="686" y="774" font-family="Arial, sans-serif" font-size="15" fill="#444" text-anchor="middle">Demo illustration</text></svg>`;
}

const save = (svg: string, file: string, width?: number) =>
  (width ? sharp(Buffer.from(svg)).resize(width) : sharp(Buffer.from(svg))).webp({ quality: 80 }).toFile(file);

async function main() {
  await mkdir('public/demo/menu', { recursive: true });
  await mkdir('public/icons', { recursive: true });
  for (const c of CATEGORIES) {
    for (const item of c.items) {
      await Promise.all([0, 1, 2].map((v) => save(scene(c.art, item, v), `public/demo/menu/${slug(item.name)}-${v + 1}.webp`)));
    }
    console.log(`Drew ${c.name}`);
  }

  const still = (art: Art, i: number, x: number, y: number, s: number) => {
    const item = CATEGORIES.flatMap((c) => c.items)[i];
    return `<g transform="translate(${x} ${y}) scale(${s})">${food(art, item, random(item.name))}</g>`;
  };
  const cover = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a2f1f"/><stop offset="1" stop-color="#22331f"/></linearGradient></defs><rect width="1600" height="900" fill="url(#t)"/>${[...Array(9)].map((_, i) => `<path d="M0 ${i * 110 + 40} H1600" stroke="#000" stroke-width="3" opacity="0.18"/>`).join('')}${still('cup', 2, 760, 60, 0.82)}${still('pizza', 18, 900, 380, 0.75)}${still('dessert', 44, 1180, -40, 0.6)}</svg>`;
  await save(cover, 'public/demo/cover.webp');

  const mark = (size: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512"><rect width="512" height="512" rx="110" fill="#263A29"/><path d="M130 220H350V300a95 95 0 0 1-95 95h-30a95 95 0 0 1-95-95Z" fill="#FAF7F2"/><path d="M350 240h20a48 48 0 0 1 0 96h-28" fill="none" stroke="#FAF7F2" stroke-width="26"/><path d="M190 180c-25-30 25-45 0-80M250 180c-25-30 25-45 0-80M310 180c-25-30 25-45 0-80" fill="none" stroke="#C58B57" stroke-width="18" stroke-linecap="round"/></svg>`;
  await writeFile('public/demo/logo.svg', mark(512));
  await writeFile('public/icons/icon.svg', mark(512));
  for (const size of [192, 512]) await sharp(Buffer.from(mark(size))).png().toFile(`public/icons/icon-${size}.png`);
  await writeFile(
    'public/demo/fallback.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#efe7da"/><path d="M120 170h130v55a55 55 0 0 1-55 55h-20a55 55 0 0 1-55-55z" fill="#c9b79c"/><path d="M250 185h12a26 26 0 0 1 0 52h-15" fill="none" stroke="#c9b79c" stroke-width="14"/><text x="200" y="330" font-family="Arial" font-size="18" fill="#7a6a55" text-anchor="middle">Image coming soon</text></svg>`,
  );
  console.log('Demo artwork ready');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
