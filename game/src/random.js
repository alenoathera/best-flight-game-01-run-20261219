import { DEFAULT_SEED } from './config.js';

/**
 * Normalize a seed value into an unsigned 32-bit integer.
 */
export function normalizeSeed(seedInput) {
  const num = Number(seedInput);
  if (Number.isFinite(num)) {
    return (Math.floor(num) >>> 0) || DEFAULT_SEED;
  }
  const text = String(seedInput ?? '');
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || DEFAULT_SEED;
}

/**
 * Create a deterministic Mulberry32 pseudo-random number generator.
 */
export function createSeededRng(seedInput) {
  let state = normalizeSeed(seedInput);
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Return a deterministic float inside [min, max).
 */
export function randomRange(rng, min, max) {
  return min + (max - min) * rng();
}

/**
 * Return a deterministic integer inside [min, max].
 */
export function randomInt(rng, min, max) {
  return Math.floor(randomRange(rng, min, max + 1));
}

/**
 * Pick one element deterministically from an array.
 */
export function randomChoice(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
