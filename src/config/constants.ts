import { FLIGHT_CONFIG } from './flightConfig';
import { PLAYER_CONFIG } from './playerConfig';

// World & scrolling
export const ASTEROID_HP = 2;
export const LEVEL_DISTANCE = 7200;
export const SCROLL_SPEED = 2.4;

// Projectiles
export const BULLET_SPEED = -600;
export const BULLET_POOL_SIZE = 100;
export const ENEMY_BULLET_SPEED = 300;
export const LANCER_BOLT_SPEED = 520;
export const MINE_DRIFT_SPEED = 40;
export const PICKUP_FALL_SPEED = 60;

// Core enemies
export const SCOUT_SPEED = 150;
export const SCOUT_HP = 1;
export const FIGHTER_HP = 2;
export const FIGHTER_SPEED = 100;
export const FIGHTER_FIRE_RATE = 2000;
export const SWARM_HP = 1;
export const SWARM_SPEED = 220;
export const SWARM_SCORE = 50;
export const BOMBER_HP = 4;
export const BOMBER_SPEED = 60;
export const BOMBER_SCORE = 300;
export const BOMBER_BOMB_COOLDOWN = 3000;
export const GUNSHIP_HP = 5;
export const GUNSHIP_SPEED = 70;
export const GUNSHIP_SCORE = 400;
export const GUNSHIP_FIRE_RATE = 2500;

// Heavy & splitting enemies
export const LANCER_HP = 4;
export const LANCER_SPEED = 55;
export const LANCER_SCORE = 500;
export const LANCER_FIRE_RATE = 3000;
export const LANCER_TELEGRAPH_MS = 800;
export const SPLITTER_HP = 2;
export const SPLITTER_SPEED = 120;
export const SPLITTER_SCORE = 250;
export const SWARMLING_HP = 1;
export const SWARMLING_SPEED = 300;
export const SWARMLING_SCORE = 50;

// Specialist enemies, rivals & couriers
export const DIVER_HP = 1;
export const DIVER_SPEED = 160;
export const DIVER_SCORE = 150;
export const DIVER_DIVE_SPEED = 420;
export const DODGER_HP = 2;
export const DODGER_SPEED = 90;
export const DODGER_SCORE = 300;
export const DODGER_FIRE_RATE = 2600;
export const DODGER_STRAFE_SPEED = 240;
export const DODGER_STRAFE_FLIP_MS = 900;
export const SOWER_HP = 3;
export const SOWER_SPEED = 45;
export const SOWER_SCORE = 350;
export const SOWER_MINE_COOLDOWN = 2600;

/** The rival flies the player's own hull at half strength; these halve the player's flight and guns. */
export const RIVAL_ACCELERATION = FLIGHT_CONFIG.acceleration / 2;
export const RIVAL_MAX_SPEED = FLIGHT_CONFIG.maxSpeed / 2;
export const RIVAL_FIRE_RATE = PLAYER_CONFIG.baseFireRate * 2;
/** Player hits the rival's hull takes, whatever the damage tier: about nine seconds of a stock duel. */
export const RIVAL_HITS_TO_DEFEAT = 30;
export const RIVAL_SCORE = 1500;
export const RIVAL_ATTACK_MS = 1800;
export const RIVAL_EVADE_MS = 1100;
export const RIVAL_EVADE_OFFSET = 170;
export const MAGPIE_HP = 4;
export const MAGPIE_SPEED = 105;
export const MAGPIE_SCORE = 600;
export const TETHER_HP = 5;
export const TETHER_SPEED = 62;
export const TETHER_SCORE = 400;
export const SLEEPER_HP = 8;
export const SLEEPER_SPEED = 54;
export const SLEEPER_SCORE = 500;
export const MIRROR_HP = 9;
export const MIRROR_SPEED = 58;
export const MIRROR_SCORE = 650;
export const COURIER_HP = 6;
export const COURIER_SPEED = 62;
export const COURIER_WEAVE_SPEED = 230;
export const COURIER_SCORE = 800;
export const COURIER_TINT = 0xffd76a;
