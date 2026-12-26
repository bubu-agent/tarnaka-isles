// Pulau Rantau — the islanders. Three named villagers with a few
// lines each. They stand near their places and talk when the player
// walks up and presses E.

import { PLACES } from './config.js';
import { tileCenter } from './util.js';
import { TILE } from './config.js';

export function createNpcs() {
  const at = (tx, ty) => tileCenter(tx, ty, TILE);
  const budi = at(PLACES.hutB.x + 1.6, PLACES.hutB.y + 2.2);
  const siti = at(PLACES.campfire.x - 1.8, PLACES.campfire.y + 0.8);
  const rian = at(PLACES.farm.x + 0.6, PLACES.farm.y + 2.6);
  return [
    {
      name: 'Elder Budi',
      x: budi.x,
      y: budi.y,
      skin: '#e8b88a',
      hair: '#e8e8e8',
      hairStyle: 'old',
      shirt: '#7a5c9e',
      pants: '#5b4a68',
      tool: 'staff',
      lines: [
        'Ah, a traveler! The Ancient Ruins wake when the five crystals shine.',
        'Three crystals will open the old gate. The slimes guard them — mind your sword.',
        'Rian grows the best carrots on the island. Take a berry if you are hurt.',
      ],
    },
    {
      name: 'Siti',
      x: siti.x,
      y: siti.y,
      skin: '#f0c49a',
      hair: '#5b3a29',
      hairStyle: 'bun',
      shirt: '#e8a0a0',
      pants: '#8a6f5c',
      tool: 'none',
      lines: [
        'The campfire keeps the slimes away at night. Sit a while!',
        'I saw a blue crystal shining near the north beach yesterday.',
      ],
    },
    {
      name: 'Rian',
      x: rian.x,
      y: rian.y,
      skin: '#d9a066',
      hair: '#3a2a1a',
      hairStyle: 'hat',
      shirt: '#4a90d9',
      pants: '#6b4a2f',
      tool: 'hoe',
      lines: [
        'Carrots, cabbages, and one very brave scarecrow. That is my farm.',
        'Slimes ate three of my carrots this morning. Three!',
      ],
    },
  ];
}

export function nearestNpc(npcs, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const n of npcs) {
    const d = Math.hypot(n.x - x, n.y - y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}
