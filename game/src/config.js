// Tunables for TURKEY RUN — Night of Fire (v2). One place for every number
// the game balances on, so tuning never means hunting through the other files.
// v2 changes vs v1: the whole run is one Thanksgiving night — the barn is on
// fire, a storm is coming, and dawn is the deadline. See BUILD-NOTES.md.
export const STEP = 1 / 60;
export const GOAL_DISTANCE = 1500;
export const TRACK_HALF = 4.6; // how far sideways the turkey may run (metres)
export const LANES = [-3, 0, 3];
export const BEST_KEY = 'turkey-run-best-score';

// Turkey movement.
export const BASE_SPEED = 8.5; // m/s at the start line
export const MAX_SPEED = 14.5; // m/s near the forest gate
export const LATERAL_SPEED = 11; // m/s sideways
export const JUMP_VELOCITY = 11.5;
export const GRAVITY = 30;
export const DASH_BOOST = 6; // extra m/s while dashing
export const DASH_TIME = 0.9;
export const DASH_COOLDOWN = 2.2;

// Dawn: the deadline. The run starts at 03:30 and dawn breaks at 06:00 —
// 150 game-minutes of clock over DAWN_SECONDS of real play. A good run takes
// ~140 s, so the clock bites only after repeated stumbles; the autopilot's
// worst clean run must stay under this with margin (see BUILD-NOTES.md).
export const DAWN_SECONDS = 200;
export const DAWN_START_MINUTES = 210; // 03:30
export const DAWN_END_MINUTES = 360; // 06:00

// The farmer: gap in metres behind the turkey. 0 means caught. The gap is kept
// small on purpose (start 11, max 13) so he is usually in frame, looming right
// behind the turkey — the chase has to be *seen*, not just felt on the HUD.
// v2: he is more aggressive — he searches more often and his sprint closes
// faster, because his lantern now sweeps the track and the fire has him cornered.
export const FARMER_START_GAP = 11;
export const FARMER_MAX_GAP = 13;
export const FARMER_TRIP_COST = 2.8; // metres lost on a stumble
export const FARMER_HIT_COST = 2.5; // metres lost on a knife/oven/fire hit
export const FARMER_PASSIVE_DRIFT = 0.08; // m/s he always gains
export const FARMER_SEARCH_EVERY = 15; // seconds between his searching pauses
export const FARMER_SEARCH_TIME = 2.2; // seconds he stands still and looks
export const FARMER_SPRINT_TIME = 3.5; // seconds of sprint after searching
export const FARMER_SPRINT_GAIN = 2.0; // m/s he closes while sprinting (v1: 1.8)

// Lives, score and pickups.
export const LIVES = 3;
export const CORN_SCORE = 10;
export const GOLD_CORN_SCORE = 50;
export const GOLD_CORN_PUSHBACK = 5; // metres the farmer is shoved back
export const CORN_PUSHBACK = 0.8;
export const INVULN_TIME = 1.6; // seconds of flashing safety after a hit

// Spawning: metres between obstacle rows, per stage. The kitchen's rows are
// close together, but never closer than a full lane-switch apart (12 m at top
// speed is ~0.85 s — a fair zig-zag, not a trap).
export const ROW_GAP = { farmyard: 15, barn: 12, kitchen: 14 }; // kitchen rows
// were 12 m apart: the autopilot (and a player) had 1.2 s between rows that
// each block two lanes, and every mid-switch graze cost a life. 14 m gives
// 1.4 s — still tight, but the switch + jump fits.
export const SPAWN_AHEAD = 130; // metres ahead of the turkey to keep spawning
export const DESPAWN_BEHIND = 18; // metres behind the turkey to drop entities

// Barn fire rows: a wall of flame in two lanes with a low ember strip in the
// third (jump it, like hay). Debris rows: a burning chunk drops, telegraphed
// exactly like the falling knife, so the same fair rules apply.
export const FIREWALL_ROW_CHANCE = 0.3; // of barn rows
export const DEBRIS_ROW_CHANCE = 0.2; // of barn rows

// Stage boundaries (metres).
export const STAGE_BARN_AT = 500;
export const STAGE_KITCHEN_AT = 1000;

// Screenshots: the staged scenes ?shot= runs.
export const SHOT_START_SECONDS = 5;
export const SHOT_PLAY_SECONDS = 26;
export const SHOT_END_LIMIT_SECONDS = 600;

// Very-high effects (effects.js): particle budgets. Kept modest on purpose —
// the game must still run smoothly in headless SwiftShader for playtests and
// on a normal desktop Chrome. See BUILD-NOTES.md for the perf check.
export const EMBER_COUNT = 110;
export const SMOKE_COUNT = 18;
export const RAIN_COUNT = 260;

// Realistic grass (grass.js): instanced blades in a ~120 m window around the
// camera, recycled as the turkey runs. 1400 blades = one draw call; cheap
// even in SwiftShader. See BUILD-NOTES.md for the perf check.
export const GRASS_COUNT = 1400;

// v3 (Night of Fire +): real shadows, HDR bloom + fake depth of field
// (post.js). Shadow maps are the one genuinely expensive addition: one
// 2048 directional map (moonlight) + one 1024 spot map (farmer's lantern).
// The barn fire lights stay shadowless — a point-light shadow is a 6-face
// cubemap render per light, and the flicker + glow already sell the fire.
// See BUILD-NOTES.md "v3" for the measured headless cost.
export const SHADOW_MAP_SIZE = 2048;
export const SPOT_SHADOW_MAP_SIZE = 1024;
export const BLOOM_THRESHOLD = 1.0; // linear HDR: only things brighter than white bloom
export const BLOOM_STRENGTH = 0.75;
export const DOF_STRENGTH = 0.6; // max mix toward the blurred image (0..1)
export const EXPOSURE = 1.15;
