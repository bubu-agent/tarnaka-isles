// Pulau Rantau — the quest. "Explore the Ancient Ruins" is three small
// jobs: hear the elder out, gather crystals, and stand on the old
// stones. The bar at the top of the screen counts them off.

import { QUEST_TARGET_CRYSTALS } from './config.js';

export function createQuest() {
  return {
    title: 'Explore the Ancient Ruins',
    objectives: [
      { id: 'talk', label: 'Talk to Elder Budi', done: false },
      { id: 'crystals', label: `Collect ${QUEST_TARGET_CRYSTALS} crystals`, done: false, progress: 0, target: QUEST_TARGET_CRYSTALS },
      { id: 'ruins', label: 'Reach the Ancient Ruins', done: false },
    ],
    completed: false,
    bonusGiven: false,
  };
}

export function questDoneCount(q) {
  return q.objectives.filter((o) => o.done).length;
}

// Checks the world against the objectives. Returns the labels of any
// objectives that just completed, so the main loop can toast them.
export function questUpdate(q, g) {
  const fresh = [];
  const [talk, crystals, ruins] = q.objectives;

  if (!talk.done && g.flags.talkedBudi) {
    talk.done = true;
    fresh.push(talk.label);
  }
  if (!crystals.done) {
    crystals.progress = Math.min(crystals.target, g.player.crystals);
    if (crystals.progress >= crystals.target) {
      crystals.done = true;
      fresh.push(crystals.label);
    }
  }
  if (!ruins.done) {
    const d = Math.hypot(g.player.x - g.world.ruins.cx, g.player.y - g.world.ruins.cy);
    if (d < 170) {
      ruins.done = true;
      fresh.push(ruins.label);
    }
  }
  if (!q.completed && q.objectives.every((o) => o.done)) {
    q.completed = true;
    fresh.push('Quest complete!');
  }
  return fresh;
}

export function questNextLabel(q) {
  const next = q.objectives.find((o) => !o.done);
  return next ? next.label : 'All done — the ruins are yours.';
}
