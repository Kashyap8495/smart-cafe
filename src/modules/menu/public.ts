import 'server-only';
import { photoFor } from '@/lib/photos';
import { getCafe } from '@/modules/cafe/service';
import { getMenu } from './service';

export interface Dish {
  id: string;
  name: string;
  description: string;
  price: number;
  foodType: string;
  image: string | null;
  available: boolean;
  featured: boolean;
}

export interface MenuSection {
  id: string;
  name: string;
  description: string;
  dishes: Dish[];
}

/** The menu as the public website shows it. Empty when the database cannot be reached, so the pages still build. */
export async function publicMenu(): Promise<MenuSection[]> {
  try {
    const { categories, items } = await getMenu(await getCafe());
    return categories
      .map((c) => ({
        id: c.id,
        name: c.name,
        description: c.description,
        dishes: items
          .filter((i) => i.categoryId === c.id)
          .map((i) => {
            const own = i.images.find((img) => !img.isPlaceholder)?.url;
            return {
              id: i.id,
              name: i.name,
              description: i.shortDescription,
              price: i.discountPrice ?? i.price,
              foodType: i.foodType,
              image: own ?? photoFor(i.name)?.src ?? i.images[0]?.url ?? null,
              available: i.available,
              featured: i.isBestseller || i.isFeatured || i.isChefSpecial,
            };
          }),
      }))
      .filter((c) => c.dishes.length);
  } catch (error) {
    console.error('Public menu unavailable', error);
    return [];
  }
}
