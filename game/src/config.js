// Tunables for TURKEY RUN — The Great Thanksgiving Escape. One place for every number
// the game balances on, so tuning never means hunting through the other files.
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

// The farmer: gap in metres behind the turkey. 0 means caught. The gap is kept
// small on purpose (start 11, max 13) so he is usually in frame, looming right
// behind the turkey — the chase has to be *seen*, not just felt on the HUD.
export const FARMER_START_GAP = 11;
export const FARMER_MAX_GAP = 13;
export const FARMER_TRIP_COST = 2.8; // metres lost on a stumble
export const FARMER_HIT_COST = 2.5; // metres lost on a knife/oven hit
export const FARMER_PASSIVE_DRIFT = 0.08; // m/s he always gains
export const FARMER_SEARCH_EVERY = 16; // seconds between his searching pauses
export const FARMER_SEARCH_TIME = 2.2; // seconds he stands still and looks
export const FARMER_SPRINT_TIME = 3.0; // seconds of sprint after searching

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
export const ROW_GAP = { farmyard: 15, barn: 12, kitchen: 12 };
export const SPAWN_AHEAD = 130; // metres ahead of the turkey to keep spawning
export const DESPAWN_BEHIND = 18; // metres behind the turkey to drop entities

// Stage boundaries (metres).
export const STAGE_BARN_AT = 500;
export const STAGE_KITCHEN_AT = 1000;

// Screenshots: the staged scenes ?shot= runs.
export const SHOT_START_SECONDS = 5;
export const SHOT_PLAY_SECONDS = 26;
export const SHOT_END_LIMIT_SECONDS = 600;
