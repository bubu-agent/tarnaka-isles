// Jaksel Nights — the photo missions: "SORE DI MELAWAI".
// Walk or drive to each landmark and take its photo — the camera fires
// automatically when you are close enough. Each photo pays Rp45.000; five
// photos make Rp225.000, and the last one at Taman Kemang completes the
// album. The tracker, the map and the world marker all read this one state.
import { landmarkById, doorOf } from './world.js';

export const MISSION_SET = 'SORE DI MELAWAI';
export const PHOTO_PAY = 45000;

export const QUESTS = [
  { id: 'q1', item: 'Foto Blok M Square', target: 'blokm', title: 'Foto Blok M Square' },
  { id: 'q2', item: 'Foto Terminal Blok M', target: 'terminal', title: 'Foto Terminal Blok M' },
  { id: 'q3', item: 'Foto Warung Bakso Solo', target: 'bakso', title: 'Foto Warung Bakso Solo' },
  { id: 'q4', item: 'Foto Warung Sate Ayam', target: 'sate', title: 'Foto Warung Sate Ayam' },
  { id: 'q5', item: 'Foto Stadion Senayan', target: 'senayan', title: 'Foto Stadion Senayan' },
];

export const FINAL_TARGET = 'taman';

export function newQuestState() {
  return { index: 0, done: 0, rupiah: 0, won: false };
}

/** The landmark the player must reach right now. */
export function currentTarget(qs) {
  if (qs.won) return null;
  if (qs.index >= QUESTS.length) return landmarkById(FINAL_TARGET);
  return landmarkById(QUESTS[qs.index].target);
}

/** The door point of the current target (where the photo is taken). */
export function currentTargetDoor(qs) {
  const t = currentTarget(qs);
  return t ? doorOf(t) : null;
}

/** The one-line instruction the tracker shows. */
export function currentInstruction(qs) {
  if (qs.won) return 'Album lengkap! Semua foto Sore di Melawai sudah diambil.';
  if (qs.index >= QUESTS.length) return 'Foto terakhir: Taman Kemang!';
  return `${QUESTS[qs.index].title}`;
}

/** The quest's title for the tracker header. */
export function currentTitle(qs) {
  return MISSION_SET;
}

/** Distance in metres (10px = 1m) from the player to the current target. */
export function targetDistanceM(qs, x, y) {
  const d = currentTargetDoor(qs);
  if (!d) return 0;
  return Math.round(Math.hypot(d.x - x, d.y - y) / 10);
}

export function formatRupiah(n) {
  return 'Rp' + n.toLocaleString('id-ID');
}

/**
 * Try to take the photo at the player's position.
 * Returns a message for the toast, or null when nothing is in reach.
 * Called every frame while playing — the camera fires on its own when the
 * player is close enough to the target landmark.
 */
export function tryPhoto(qs, x, y) {
  if (qs.won) return null;
  const door = currentTargetDoor(qs);
  if (!door) return null;
  if (Math.hypot(door.x - x, door.y - y) > 150) return null;
  if (qs.index >= QUESTS.length) {
    qs.won = true;
    return 'FOTO TERAKHIR! Album Sore di Melawai lengkap!';
  }
  const q = QUESTS[qs.index];
  qs.rupiah += PHOTO_PAY;
  qs.done += 1;
  qs.index += 1;
  if (qs.index >= QUESTS.length) {
    return `${q.item} — +${formatRupiah(PHOTO_PAY)}! Foto terakhir di Taman Kemang!`;
  }
  return `${q.item} — +${formatRupiah(PHOTO_PAY)}! (${qs.done}/5) Berikutnya: ${QUESTS[qs.index].title}`;
}
