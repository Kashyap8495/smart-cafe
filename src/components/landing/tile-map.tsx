import { Navigation } from 'lucide-react';
import { BRAND } from '@/config/brand';

const ZOOM = 16;
const TILE = 256;

// the pin's position in the standard web map grid, counted in tiles
const lat = (BRAND.geo.lat * Math.PI) / 180;
const X = ((BRAND.geo.lng + 180) / 360) * 2 ** ZOOM;
const Y = ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * 2 ** ZOOM;

// enough tiles around the pin to cover the widest box this is shown in
const TILES = [-2, -1, 0, 1, 2].flatMap((row) =>
  [-2, -1, 0, 1, 2].map((col) => {
    const x = Math.floor(X) + col;
    const y = Math.floor(Y) + row;
    return { x, y, left: Math.round((x - X) * TILE), top: Math.round((y - Y) * TILE) };
  }),
);

/**
 * A map made of plain images, for phones and tablets. Google's embedded frame can render into only a corner
 * of its box there (seen in the browser's device preview), while images always fill it. Tapping opens Google Maps.
 */
export function TileMap({ className = '' }: { className?: string }) {
  return (
    <div className={`absolute inset-0 overflow-hidden bg-[#e8e4da] ${className}`}>
      {TILES.map((t) => (
        // eslint-disable-next-line @next/next/no-img-element -- map tiles are already sized and cached by the tile server
        <img key={`${t.x}-${t.y}`} src={`https://tile.openstreetmap.org/${ZOOM}/${t.x}/${t.y}.png`} alt="" width={TILE} height={TILE} loading="lazy" className="absolute max-w-none" style={{ left: `calc(50% + ${t.left}px)`, top: `calc(50% + ${t.top}px)` }} />
      ))}
      <a href={BRAND.directionsUrl} target="_blank" rel="noreferrer" aria-label={`Open ${BRAND.name} in Google Maps`} className="absolute inset-0">
        {/* the tip of the pin sits exactly on the middle of the box */}
        <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-full flex-col items-center">
          <span className="whitespace-nowrap rounded-full bg-[#8a2f16] px-4 py-1.5 text-sm font-bold text-white shadow-lg">{BRAND.name}</span>
          <span className="h-3 w-0.5 bg-[#8a2f16]" />
          <span className="size-3 rounded-full border-2 border-white bg-[#8a2f16] shadow" />
        </span>
        <span className="absolute bottom-9 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-primary-foreground shadow-lg"><Navigation className="size-4" /> Open in Google Maps</span>
      </a>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-0 right-0 bg-white/85 px-2 py-0.5 text-[10px] text-[#333]">© OpenStreetMap contributors</a>
    </div>
  );
}
