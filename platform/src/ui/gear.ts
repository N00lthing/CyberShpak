// Вбрання зграї: у турнірі CS2 птахи в касках і зі зброєю, у турнірі Hearthstone кожен грає казкового героя з таверни.
// Малюнки живуть у FigCraft (gear-art.ts). Справжніх персонажів, назв і логотипів з ігор серед них немає і не додаємо.
import { HATS, ITEMS } from './gear-art.ts';

export type Kit = 'cs2' | 'hs';
/** hat: на голові, від її центра (радіус 37). hatFront: коли птах дивиться на нас. item: перед грудьми, від лапок птаха заввишки 150. */
export type Gear = { hat?: string; hatFront?: string; item?: string };

type Pair = [keyof typeof HATS | '', keyof typeof ITEMS | ''];
/** Сусіди завжди різні. Не кожен шпак озброєний, щоб дріт не перетворювався на смугу перешкод. */
const SETS: Record<Kit, Pair[]> = {
  cs2: [['helmet', 'rifle'], ['headset', ''], ['beret', 'pistol'], ['striped', ''], ['bandana', 'knife'], ['cap', 'smoke'], ['helmet', ''], ['headset', 'sniper'], ['striped', 'rifle'], ['bandana', ''], ['beret', 'bomb']],
  hs: [['pirate', 'sword'], ['wizard', 'staff'], ['goggles', 'wrench'], ['dragon', 'egg'], ['crown', 'shield'], ['antlers', 'leaf'], ['horns', 'trident'], ['cook', 'mug']],
};
/** Чубатий птах лишається чубатим: йому даємо лише річ у крило. */
const YOU: Record<Kit, Pair> = { cs2: ['', 'rifle'], hs: ['', 'mug'] };
export function gear(kit: Kit | undefined, i: number, you = false): Gear | undefined {
  if (!kit) return;
  const k = i + 3 * Math.floor(i / 8); // На телефоні птахи сидять по вісім: зсув, щоб ряди не повторювалися.
  const [hat, item] = you ? YOU[kit] : SETS[kit][k % SETS[kit].length]!;
  return { ...(hat && { hat: HATS[hat] }), ...(hat === 'headset' && { hatFront: HATS.headsetFront }), ...(item && { item: ITEMS[item] }) };
}
