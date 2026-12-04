import type { PetId } from './petCatalog';

export const BOND_LEVELS = [
  { points: 0, name: '初見' }, { points: 20, name: '熟悉' }, { points: 50, name: '夥伴' },
  { points: 100, name: '默契' }, { points: 180, name: '覺醒' },
] as const;
export const PET_BOND_MATCH = 'goodminton:pet-match';

export const petBondLevel = (points: number) =>
  [...BOND_LEVELS].reverse().find((level) => points >= level.points) ?? BOND_LEVELS[0];

export const petReactions: Record<PetId, string> = {
  'orange-cat':'蹭了蹭你的手', 'shiba':'開心地搖尾巴', 'little-chick':'輕啄了一下', 'bunny':'抖了抖長耳朵',
  'red-fox':'用尾巴掃了你一下', 'frost-penguin':'拍了拍小翅膀', 'kung-fu-panda':'對你抱拳行禮', 'ghost-orb':'飄過來貼貼',
  'inferno-dragon':'噴了一顆小火星', 'thunder-spirit':'送你一顆小電光', 'aegis-turtle':'敲了敲自己的龜殼', 'moonshadow-fox':'把尾巴圈在你身邊',
  'celestial-griffin':'送你一片羽毛', 'azure-dragon':'繞著你轉了一圈', 'netherflame-wolf':'甩了甩鬃毛', 'forest-spirit-deer':'低頭讓你摸摸枝角',
};
