export const PET_RARITIES = ['N', 'R', 'SR', 'SSR'] as const;
export type PetRarity = typeof PET_RARITIES[number];
export const PET_TIERS = {
  N: { label: '普通', color: '#e2e8f0' },
  R: { label: '稀有', color: '#93c5fd' },
  SR: { label: '史詩', color: '#d8b4fe' },
  SSR: { label: '傳說', color: '#fcd34d' },
} satisfies Record<PetRarity, { label: string; color: string }>;

export const PET_CATALOG = [
  { id: 'orange-cat', name: '橘橘', englishName: 'Orange Cat', rarity: 'N' },
  { id: 'shiba', name: '柴柴', englishName: 'Shiba', rarity: 'N' },
  { id: 'little-chick', name: '小羽', englishName: 'Little Chick', rarity: 'N' },
  { id: 'bunny', name: '蹦蹦', englishName: 'Bunny', rarity: 'N' },
  { id: 'red-fox', name: '赤狐', englishName: 'Red Fox', rarity: 'R' },
  { id: 'frost-penguin', name: '冰企鵝', englishName: 'Frost Penguin', rarity: 'R' },
  { id: 'kung-fu-panda', name: '功夫熊貓', englishName: 'Kung Fu Panda', rarity: 'R' },
  { id: 'ghost-orb', name: '幽靈球', englishName: 'Ghost Orb', rarity: 'R' },
  { id: 'inferno-dragon', name: '炎獄幼龍', englishName: 'Inferno Dragon', rarity: 'SR' },
  { id: 'thunder-spirit', name: '雷霆精靈', englishName: 'Thunder Spirit', rarity: 'SR' },
  { id: 'aegis-turtle', name: '不滅玄龜', englishName: 'Aegis Turtle', rarity: 'SR' },
  { id: 'moonshadow-fox', name: '月影靈狐', englishName: 'Moonshadow Fox', rarity: 'SR' },
  { id: 'celestial-griffin', name: '聖羽獅鷲', englishName: 'Celestial Griffin', rarity: 'SSR' },
  { id: 'azure-dragon', name: '蒼龍神獸', englishName: 'Azure Dragon', rarity: 'SSR' },
  { id: 'netherflame-wolf', name: '冥焰狼王', englishName: 'Netherflame Wolf', rarity: 'SSR' },
  { id: 'forest-spirit-deer', name: '森靈鹿', englishName: 'Forest Spirit Deer', rarity: 'SSR' },
] as const satisfies readonly {
  id: string; name: string; englishName: string; rarity: PetRarity;
}[];

export type Pet = typeof PET_CATALOG[number];
export type PetId = Pet['id'];
export const findPet = (id: string | null) => PET_CATALOG.find((pet) => pet.id === id);

export const PET_ACTIONS = ['idle', 'walk', 'run', 'jump', 'sleep'] as const;
export type PetAction = typeof PET_ACTIONS[number];
export const PET_ACTION_LABELS = {
  idle: '待機',
  walk: '走路',
  run: '跑步',
  jump: '跳躍',
  sleep: '睡覺',
} satisfies Record<PetAction, string>;
