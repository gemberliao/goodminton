import type { CSSProperties } from 'react';
import { getPetSprite } from './petAssets';
import type { PetAction, Pet } from './petCatalog';
import './pets.css';

export function PetSprite({ pet, action = 'idle', scale = 1, once = false, still = false, awakened = false }: {
  pet: Pet; action?: PetAction; scale?: 1 | 2; once?: boolean; still?: boolean; awakened?: boolean;
}) {
  const { icon, sheet, columns, rows, row, frames, frameMs, loop, label } = getPetSprite(pet.id, action);
  const root = `${import.meta.env.BASE_URL}assets/pets/`;
  const size = 48 * scale;
  if (still && !awakened) {
    return <img src={root + icon} className="pet-sprite pet-sprite--still" width={size} height={size}
      style={{ '--pet-size': `${size}px` } as CSSProperties} alt={pet.name} loading="lazy" />;
  }
  return (
    <span
      key={action}
      className={`pet-sprite${still ? ' pet-sprite--still' : once || !loop ? ' pet-sprite--once' : ''}`}
      role="img"
      aria-label={`${pet.name}・${awakened ? '覺醒・' : ''}${label}`}
      style={{
        '--pet-size': `${size}px`,
        '--pet-row': `${row * 100 / (rows - 1)}%`,
        '--pet-final-frame': `${(frames - 1) * 100 / (columns - 1)}%`,
        '--pet-steps': frames,
        '--pet-duration': `${frames * frameMs}ms`,
        backgroundImage: `url("${root + (awakened ? sheet.replace(/animation-v\d+\.png$/, 'animation-awakened.png') : sheet)}")`,
        backgroundSize: `${columns * 100}% ${rows * 100}%`,
      } as CSSProperties}
    />
  );
}
