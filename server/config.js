// Durations and limits. Times are in milliseconds unless the name says otherwise.

export const GET_READY_MS = 5_000;
export const REVEAL_MS = 6_000;
export const AUTO_NEXT_MS = 8_000;

// Answers are accepted until deadline + grace, to allow for network delay.
export const ANSWER_GRACE_MS = 500;
// tick() ends a question at deadline + grace + settle, so an answer accepted at the
// end of the grace has been stored before the question is scored.
export const SETTLE_MS = 500;

export const MAX_PLAYERS = 200;
export const MAX_NAME_LENGTH = 20;
export const MAX_BODY_BYTES = 10 * 1024;
export const MAX_UPLOAD_BYTES = 500 * 1024;

export const KEY_TTL_SECONDS = 24 * 60 * 60;
export const LOCK_MS = 3_000;

// Admin sign-in: a session lasts 12 hours; 10 wrong attempts from one address
// block sign-in from it for 15 minutes.
export const SESSION_MS = 12 * 60 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 10;
export const LOGIN_WINDOW_SECONDS = 15 * 60;

// Reports of finished games are kept with no expiry; the oldest go past this many.
export const MAX_REPORTS = 100;

export function keyPrefix() {
  return process.env.QUIZ_KEY_PREFIX || "quiz";
}
