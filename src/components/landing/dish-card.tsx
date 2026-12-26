import { FoodMark, Img } from '@/components/shared/ui';
import { formatMoney } from '@/lib/money';
import type { Dish } from '@/modules/menu/public';

export function DishCard({ dish }: { dish: Dish }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border bg-card">
      <Img src={dish.image} alt="" className="aspect-[4/3] w-full" sizes="(max-width: 640px) 100vw, (max-width: 1280px) 33vw, 320px" />
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <h3 className="flex items-start gap-2 font-semibold leading-snug">
          <span className="mt-0.5"><FoodMark type={dish.foodType} /></span>
          {dish.name}
        </h3>
        {dish.description && <p className="text-sm text-muted-foreground">{dish.description}</p>}
        <p className="mt-auto pt-2 font-display text-lg font-semibold">
          {formatMoney(dish.price)}
          {!dish.available && <span className="ml-2 font-sans text-sm font-medium text-warning">Sold out today</span>}
        </p>
      </div>
    </article>
  );
}
