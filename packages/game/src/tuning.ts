/**
 * Every number you might want to tweak while play-testing, in one place.
 * Distances are in game px (100 px is about 1.6 m in the 3D world), times in seconds unless the name says ticks.
 */
export const TICKS = 60; // simulation steps per second
export const DT = 1 / TICKS;
export const RUN_SECONDS = 180;

export const KID = {
  radius: 14,
  speed: 235,
  sprint: 1.4, // speed multiplier while sprinting
  sprintSeconds: 3.5, // how long a full stamina bar lasts
  restSeconds: 5, // how long it takes to refill
  slowPerMango: 0.025, // each carried mango slows you by this fraction
  baseCap: 6, // mangoes you can carry before upgrades
  homeRadius: 88,
  stealTicks: 15, // ticks to lift one mango from a rival basket
  pickRadius: 30, // mangoes this close hop into your bundle
  magnetRadius: 100, // ...and mangoes this close slide over to you
  magnetSpeed: 6, // px per tick
  dropTicks: 20, // a falling mango can be picked up after this
};

/** Shaking a tree. Holding the button shakes slowly; every fresh tap is one hard shove, so fast thumbs win. */
export const SHAKE = {
  range: 74, // how close to the trunk you must stand
  effort: 26, // effort needed to shake one mango loose
  hold: 0.8, // effort per tick while the button is down (a mango every half second)
  tap: 10, // extra effort for each fresh tap: a mango every 2 or 3 taps
  regrowSeconds: 6, // a picked mango grows back after this long...
  regrowPerKind: 2.5, // ...plus this much for each step of rarity
  dropArc: 1.9, // mangoes land within this angle (radians) either side of "towards the camera"
  gripTicks: 16, // hands stay on the trunk this long between taps
};

export const PUSH = {
  range: 46,
  stunTicks: 48,
  spill: 3, // mangoes the shoved kid drops
  cooldownTicks: 100,
};

/** Power-ups. */
export const ITEMS = {
  dabSeconds: 10, // coconut water: fast legs, no tiring
  dabSpeed: 1.45,
  slipSeconds: 2.6, // how long dadu stays down after a banana peel
  peelRadius: 24,
};
export const GULTI = {
  range: 620, // how far a stone flies
  cooldownTicks: 24,
  stoneSpeed: 14, // px per tick
};

/** Dadu's temper ("heat") goes 0..3. Below 1 he sleeps; each whole number is a level. */
export const HEAT = {
  perMango: 0.13, // an orchard mango shaken or shot down
  perRareStep: 0.02, // extra per rarity step of that mango
  botShare: 0.3, // rival kids anger him less than you do
  roofAsleep: 0.4, // a stone on the tin roof while he sleeps
  roofAgain: 0.3, // hitting the roof again too soon
  potkaAsleep: 0.6, // a firecracker while he sleeps: bad idea
  hitDadu: 0.7,
  hitDog: 0.25,
  slip: 0.25, // he is not happy about the banana peel
  seen: 0.08, // each time he spots somebody
  max: 3.2,
  calmSeconds: 2, // quiet time before he starts to cool down
  coolPerSecond: 0.05,
  sleepBelow: 0.5, // patrolling dadu goes back to bed under this
};

/** Index = heat level (0 unused: he is asleep). */
/** Things that happen during a run to shake it up. Times are seconds into the run. */
export const EVENTS = {
  // কালবৈশাখী: a storm, once a run. Every tree drops mangoes, dadu is slow.
  stormFrom: 55,
  stormTo: 105,
  stormWarnSeconds: 3,
  stormSeconds: 8,
  stormDropTicks: 100, // one mango comes off each tree this often
  stormRegrow: 3, // fruit grows back this many times faster, so the trees keep giving
  stormDaduSlow: 0.6,
  // পাকা গাছ: one orchard tree at a time is ripe, and its mangoes pay double
  ripeFirst: 12,
  ripeEvery: 30,
  ripeSeconds: 20,
  ripeBonus: 1, // extra pay per mango, as a share of its value (1 = double)
  // streak: nearly full bundles brought home without being caught
  streakStep: 0.1, // each step adds this share to what a bundle pays
  streakMax: 5,
  // ফেরিওয়ালা: the hawker walks in twice a run
  hawkerAt: [38, 122],
  hawkerStaySeconds: 14,
  hawkerSpeed: 100,
  hawkerRange: 95, // px: this close and he deals with you
  hawkerSell: 1.5, // he pays this many times a mango's value for what is in your hands
  hawkerDiscount: 0.5, // and sells power-ups at this share of the price
  // দাদির ডাক: dadi calls dadu in for lunch, once a run, if he is up and not chasing
  dadiFrom: 70,
  dadiTo: 140,
  dadiSeconds: 10,
};

/**
 * The guard at your basket, by level (0 = no guard). A thief who is still in the ring when the peck comes is
 * stunned and everything they lifted on this visit goes back in the basket.
 */
export const GUARD = {
  max: 4,
  peckTicks: [0, 48, 30, 24, 10], // how long a thief can stand in the ring before the peck
  liftSlow: [1, 1, 1, 1.4, 1.4], // lifting one mango takes this many times longer
  stun: [0, 34, 42, 50, 64],
  shove: [0, 170, 380, 400, 440], // knock-back speed: from level 2 it throws the thief right out of the ring
  sealed: 4, // from this level nothing can be lifted at all
};

export const DADU = {
  patrolSpeed: [0, 125, 155, 180],
  chaseSpeed: [0, 205, 220, 236],
  sightRange: [0, 330, 400, 470],
  sightHalfAngle: [0, 0.66, 0.8, 0.96], // radians each side of where he looks
  touchRange: 60, // he notices you this close even behind him
  catchRange: 30,
  caughtTicks: 110,
  chaseSeconds: 14, // then he is out of breath
  lostSeconds: 2.5,
  roofCooldownSeconds: 12,
  sandalEverySeconds: 3.5, // level 3 only
  sandalSpeed: 10.5, // px per tick
  sandalRadius: 32,
  leash: 270, // px outside the orchard: past this a kid is off his land and he gives up at the edge
  shoutTicks: 75, // how long he stands at the edge shaking his stick
  turnPerTick: 0.2, // radians: how fast he (and the dog) can turn their head
};

export const DOG = {
  speed: 280,
  wakeRange: 105,
  wakeRangeSprint: 170,
  huntRange: 500, // from level 2 it goes looking for kids
  leash: 600,
  biteRange: 24,
};
