// Accepted players in ranking order; players without a rank yet come last, by join time.
export function byRank(players) {
  return [...players].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || a.joinedAt - b.joinedAt);
}
