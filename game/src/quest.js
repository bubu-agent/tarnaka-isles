// Tarnaka Isles — the courier's work: five deliveries across the islands,
// then lighting the last beacon. One quest is active at a time; each has a
// pickup step and a delivery step, and the tracker, the map and the world
// markers all read this one state.
import { landmarkById } from './world.js';

export const QUESTS = [
  {
    id: 'q1', item: 'Kristal Cahaya', from: 'lighthouse', to: 'windmill',
    title: 'Antar Kristal Cahaya',
    pickup: 'Ambil Kristal Cahaya di Mercusuar Lentera',
    deliver: 'Antar ke Kincir Angin di Pulau Angin',
  },
  {
    id: 'q2', item: 'Surat Angin', from: 'windmill', to: 'village',
    title: 'Antar Surat Angin',
    pickup: 'Ambil Surat Angin di Kincir Angin',
    deliver: 'Antar ke Desa Pelabuhan',
  },
  {
    id: 'q3', item: 'Benih Karang', from: 'village', to: 'ruins',
    title: 'Antar Benih Karang',
    pickup: 'Ambil Benih Karang di Desa Pelabuhan',
    deliver: 'Antar ke Reruntuhan Kristal',
  },
  {
    id: 'q4', item: 'Lensa Prisma', from: 'ruins', to: 'observatory',
    title: 'Antar Lensa Prisma',
    pickup: 'Ambil Lensa Prisma di Reruntuhan Kristal',
    deliver: 'Antar ke Observatorium Bintang',
  },
  {
    id: 'q5', item: 'Peta Bintang', from: 'observatory', to: 'lighthouse',
    title: 'Antar Peta Bintang',
    pickup: 'Ambil Peta Bintang di Observatorium',
    deliver: 'Antar kembali ke Mercusuar Lentera',
  },
];

export function newQuestState() {
  return { index: 0, phase: 'pickup', carrying: null, done: 0, beaconLit: false, won: false };
}

/** The landmark the player must reach right now. */
export function currentTarget(qs) {
  if (qs.won) return null;
  if (qs.index >= QUESTS.length) return landmarkById('lighthouse');
  const q = QUESTS[qs.index];
  return landmarkById(qs.phase === 'pickup' ? q.from : q.to);
}

/** The one-line instruction the tracker shows. */
export function currentInstruction(qs) {
  if (qs.won) return 'Tarnaka bersinar lagi. Terima kasih, Raka!';
  if (qs.index >= QUESTS.length) return 'Nyalakan Beacon Terakhir di Mercusuar Lentera!';
  const q = QUESTS[qs.index];
  return qs.phase === 'pickup' ? q.pickup : q.deliver;
}

/** The quest's title for the tracker header. */
export function currentTitle(qs) {
  if (qs.index >= QUESTS.length) return 'Beacon Terakhir';
  return QUESTS[qs.index].title;
}

/**
 * Try to interact at the player's position.
 * Returns a message for the toast, or null when nothing is in reach.
 */
export function interact(qs, x, y) {
  if (qs.won) return null;
  if (qs.index >= QUESTS.length) {
    const lm = landmarkById('lighthouse');
    if (Math.hypot(lm.x - x, lm.y - y) < 150) {
      qs.beaconLit = true;
      qs.won = true;
      return 'BEACON MENYALA! Cahaya Tarnaka kembali bersinar!';
    }
    return null;
  }
  const q = QUESTS[qs.index];
  const target = landmarkById(qs.phase === 'pickup' ? q.from : q.to);
  if (Math.hypot(target.x - x, target.y - y) > 150) return null;
  if (qs.phase === 'pickup') {
    qs.phase = 'deliver';
    qs.carrying = q.item;
    return `Mengambil ${q.item} — antar ke ${landmarkById(q.to).name}!`;
  }
  qs.phase = 'pickup';
  qs.carrying = null;
  qs.done += 1;
  qs.index += 1;
  if (qs.index >= QUESTS.length) {
    return `${q.item} terkirim! Semua antar selesai — nyalakan beacon terakhir!`;
  }
  return `${q.item} terkirim! (${qs.done}/5) Antar berikutnya: ${QUESTS[qs.index].title}`;
}
