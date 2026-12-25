// Tarnaka Isles — screenshot staging.
// `?shot=<name>` puts the live game into a fixed, photogenic state before
// the first frame: the same code path a player reaches, just with the
// camera, the quest and the time of day chosen. Nothing is faked — the
// renderer draws the real world from the real state.
import { newQuestState } from './quest.js';

const PRESETS = {
  // Cover: sunset on Pulau Lentera — Raka below the lighthouse, the route
  // diamond on the tower, the sailboat in the bay beyond, HUD on. Camera
  // pinned low and close for the framing.
  cover: (s) => {
    s.dayT = 0.5;
    s.player.x = 1240; s.player.y = 830;
    s.player.facing = 'up';
    s.player.heading = -Math.PI / 2;
    s.boat.x = 1350; s.boat.y = 250; s.boat.angle = -0.6;
    s.quests = newQuestState();
    s.camOverride = { pos: [1380, 130, 1100], look: [1070, 60, 650] };
  },
  // Full map overlay, midday, mid-journey (2 deliveries done).
  map: (s) => {
    s.dayT = 0.3;
    s.player.x = 2400; s.player.y = 2950;
    s.boat.x = 1850; s.boat.y = 2700; s.boat.angle = -0.6;
    s.quests = newQuestState();
    s.quests.index = 2; s.quests.done = 2; s.quests.phase = 'pickup';
    s.mapOpen = true;
  },
  // Sailing along Tarnaka's east coast in the morning light, carrying the
  // second delivery — island on one side, open sea on the other.
  boat: (s) => {
    s.dayT = 0.1;
    s.player.onBoat = true;
    s.boat.x = 2010; s.boat.y = 2180; s.boat.angle = -1.2; s.boat.speed = 220;
    s.player.x = s.boat.x; s.player.y = s.boat.y;
    s.player.heading = -1.2;
    s.quests = newQuestState();
    s.quests.index = 1; s.quests.done = 1; s.quests.phase = 'deliver';
    s.quests.carrying = 'Surat Angin';
  },
  // At the crystal ruins, handing over the third delivery at midday.
  quest: (s) => {
    s.dayT = 0.32;
    s.player.x = 2400; s.player.y = 2950;
    s.player.facing = 'down';
    s.player.heading = Math.PI / 2;
    s.boat.x = 3200; s.boat.y = 3200; s.boat.angle = 2.2;
    s.quests = newQuestState();
    s.quests.index = 2; s.quests.done = 2; s.quests.phase = 'deliver';
    s.quests.carrying = 'Benih Karang';
  },
};

/** Apply a `?shot=` preset to a fresh state. Returns the preset name or ''. */
export function applyShot(state, search) {
  const params = new URLSearchParams(search);
  const name = params.get('shot') || '';
  const preset = PRESETS[name];
  if (!preset) return '';
  preset(state);
  state.phase = 'playing';
  state.shot = name;
  return name;
}
