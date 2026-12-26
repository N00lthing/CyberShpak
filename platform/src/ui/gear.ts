// Вбрання зграї. CS2: каски, жилети, рукавиці й зброя з власним розфарбуванням. Hearthstone: по шпаку на кожен тип створінь таверни та власні герої з різних світів.
// Малюнки живуть у FigCraft (gear-art.ts). Справжніх скінів, персонажів, назв і логотипів з ігор серед них немає і не додаємо.
import { BACKS, HATS, ITEMS, VESTS } from './gear-art.ts';

export type Kit = 'cs2' | 'hs';
/** hat: від центра голови (радіус 37); hatFront: коли птах дивиться на нас. Решта від точки між лапками птаха заввишки 150: back за спиною, vest на тілі, item перед грудьми. act: що птах уміє робити (рухи в public/flock.js). */
export type Gear = { hat?: string; hatFront?: string; vest?: string; back?: string; item?: string; act?: Act };
export type Act = 'shoot' | 'burst' | 'pellets' | 'smoke' | 'fire' | 'toss' | 'boom' | 'slash' | 'cast' | 'drink' | 'song' | 'work';
type Look = { name: string; hat?: keyof typeof HATS; vest?: keyof typeof VESTS; back?: keyof typeof BACKS; item?: keyof typeof ITEMS };

const ACTS: Record<keyof typeof ITEMS, Act> = {
  ak: 'burst', m4: 'burst', smg: 'burst', awp: 'shoot', deagle: 'shoot', silenced: 'shoot', shotgun: 'pellets', blaster: 'shoot',
  smoke: 'smoke', molotov: 'fire', bomb: 'boom', bone: 'toss', egg: 'toss', parcel: 'toss',
  claw: 'slash', butterfly: 'slash', cutlass: 'slash', greatsword: 'slash', sickle: 'slash', club: 'slash',
  staff: 'cast', orb: 'cast', trident: 'cast', pearl: 'cast', lantern: 'cast', eyestalk: 'cast', crystal: 'cast', leaf: 'cast', plug: 'cast',
  mug: 'drink', lute: 'song', handbell: 'song', kit: 'work', shield: 'work', wrench: 'work', rod: 'work', drill: 'work', can: 'work', compass: 'work',
};
/** Порядок важливий: перші шістнадцять місць мають показати всі типи створінь, а сусіди не схожі між собою. */
export const LOOKS: Record<Kit, Look[]> = {
  cs2: [
    { name: 'Штурмовик', hat: 'tactical', vest: 'plate', item: 'ak' },
    { name: 'Командир в ефірі', hat: 'headset', vest: 'rig', item: 'silenced' },
    { name: 'Димар', hat: 'beret', vest: 'heavy', item: 'smoke' },
    { name: 'Снайпер', hat: 'boonie', vest: 'camo', item: 'awp' },
    { name: 'Кавунник', hat: 'beanie', item: 'smg' },
    { name: 'Таран', hat: 'visor', vest: 'heavy', item: 'shotgun' },
    { name: 'Модник', hat: 'shades', vest: 'rig', item: 'deagle' },
    { name: 'Сапер', hat: 'helmet', vest: 'plate', back: 'pack', item: 'kit' },
    { name: 'Хімік', hat: 'gasmask', vest: 'heavy', item: 'molotov' },
    { name: 'Гострий кіготь', hat: 'bandana', item: 'claw' },
    { name: 'Спецпризначенець', hat: 'tactical', vest: 'heavy', item: 'm4' },
    { name: 'Фокусник', hat: 'cap', vest: 'rig', item: 'butterfly' },
    { name: 'Підривник', hat: 'striped', vest: 'plate', item: 'bomb' },
  ],
  hs: [
    { name: 'Пірат', hat: 'pirate', vest: 'coat', item: 'cutlass' },
    { name: 'Звір', hat: 'bear', vest: 'fur', back: 'tailstripe', item: 'bone' },
    { name: 'Елементаль', hat: 'flame', back: 'embers', item: 'orb' },
    { name: 'Механізм', hat: 'robot', vest: 'gauge', back: 'exhaust', item: 'wrench' },
    { name: 'Аберація', hat: 'tentacles', vest: 'eyes', back: 'tentacles', item: 'eyestalk' },
    { name: 'Дракон', hat: 'dragon', back: 'wings', item: 'egg' },
    { name: 'Рибний народ', hat: 'koi', back: 'fins', item: 'rod' },
    { name: 'Нежить', hat: 'mummy', vest: 'ribs', back: 'tatters', item: 'lantern' },
    { name: 'Чарівник', hat: 'wizard', vest: 'robe', item: 'staff' },
    { name: 'Кабанячий народ', hat: 'boar', back: 'bristles', item: 'club' },
    { name: 'Нага', hat: 'cobra', vest: 'scales', back: 'coil', item: 'pearl' },
    { name: 'Космонавт', hat: 'space', vest: 'suit', item: 'compass' },
    { name: 'Демон', hat: 'horns', back: 'batwings', item: 'trident' },
    { name: 'Лицар попелу', hat: 'ashknight', vest: 'mail', back: 'cape', item: 'greatsword' },
    { name: "Кур'єрка", hat: 'courier', back: 'box', item: 'parcel' },
    { name: 'Бард', hat: 'bard', item: 'lute' },
    { name: 'Опудало', hat: 'straw', item: 'sickle' },
    { name: 'Далекобійник зірок', hat: 'pilot', vest: 'suit', back: 'jetpack', item: 'blaster' },
    { name: 'Ворожка', hat: 'turban', vest: 'robe', item: 'crystal' },
    { name: 'Садівник майбутнього', hat: 'sprout', vest: 'overalls', item: 'can' },
    { name: 'Король', hat: 'crown', back: 'cape', item: 'shield' },
    { name: 'Дзвонар', hat: 'bell', back: 'tatters', item: 'handbell' },
    { name: 'Шахтар астероїдів', hat: 'miner', vest: 'overalls', item: 'drill' },
    { name: 'Кухар', hat: 'cook', vest: 'apron', item: 'mug' },
    { name: 'Електрик', hat: 'welder', vest: 'overalls', item: 'plug' },
    { name: 'Лісовик', hat: 'antlers', item: 'leaf' },
    { name: 'Винахідник', hat: 'goggles', vest: 'apron', item: 'wrench' },
  ],
};
/** Чубатий птах лишається чубатим: шапки йому не даємо. */
export const YOU: Record<Kit, Look> = { cs2: { name: 'Ви', vest: 'plate', item: 'ak' }, hs: { name: 'Ви', back: 'cape', item: 'mug' } };

export function wear({ hat, vest, back, item }: Look): Gear {
  const front = hat && `${hat}Front`;
  return {
    ...(hat && { hat: HATS[hat] }), ...(front && front in HATS && { hatFront: HATS[front as keyof typeof HATS] }),
    ...(vest && { vest: VESTS[vest] }), ...(back && { back: BACKS[back] }), ...(item && { item: ITEMS[item], act: ACTS[item] }),
  };
}
export const gear = (kit: Kit | undefined, i: number, you = false): Gear | undefined => kit && wear(you ? YOU[kit] : LOOKS[kit][i % LOOKS[kit].length]!);
