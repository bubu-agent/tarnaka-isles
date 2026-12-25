// Jaksel Nights — screenshot staging.
// `?shot=<name>` puts the live game into a fixed, photogenic state before
// the first frame: the same code path a player reaches, just with the
// camera, the quest and the time of day chosen. Nothing is faked — the
// renderer draws the real world from the real state.
import { newQuestState } from './quest.js';

const PRESETS = {
  // Cover: sunset in Melawai — Dika on the street in front of Blok M
  // Square, the red neon sign behind him, the blue Avanza beside him, the
  // food stalls and the city around. Camera high on the avenue behind
  // Dika, far enough that he, the mall and the car all read in one frame.
  cover: (s) => {
    s.dayT = 0.5;
    s.player.x = 1350; s.player.y = 1050;
    s.player.facing = 'up';
    s.player.heading = -Math.PI / 2;
    s.quests = newQuestState();
    s.camOverride = { pos: [1400, 180, 1420], look: [1150, 60, 800] };
  },
  // Full map overlay, midday, mid-journey (2 photos taken).
  map: (s) => {
    s.dayT = 0.3;
    s.player.x = 2400; s.player.y = 1750;
    s.quests = newQuestState();
    s.quests.index = 2; s.quests.done = 2; s.quests.rupiah = 90000;
    s.mapOpen = true;
  },
  // Driving the blue Avanza down the avenue in the morning light, carrying
  // the second photo mission — city on both sides.
  car: (s) => {
    s.dayT = 0.12;
    s.player.inCar = true;
    s.car.x = 2250; s.car.y = 1750; s.car.angle = 0; s.car.speed = 420; s.car.carId = 'avanza';
    s.player.x = s.car.x; s.player.y = s.car.y;
    s.player.heading = 0;
    s.quests = newQuestState();
    s.quests.index = 1; s.quests.done = 1; s.quests.rupiah = 45000;
  },
  // At Warung Bakso Solo, about to take the third photo at midday.
  quest: (s) => {
    s.dayT = 0.32;
    s.player.x = 1050; s.player.y = 2140;
    s.player.facing = 'up';
    s.player.heading = -Math.PI / 2;
    s.quests = newQuestState();
    s.quests.index = 2; s.quests.done = 2; s.quests.rupiah = 90000;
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
