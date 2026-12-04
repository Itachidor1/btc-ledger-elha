# STRATEGY.md — BTC Ledger bot

## The score, and what it rewards

Score = final BTC × (1 − worst drawdown). Both halves matter equally: a big
final BTC with a deep drawdown loses to a modest final with a shallow one.
Every trade also pays 0.3% each way, so churning is doubly expensive — it
bleeds fees *and* deepens the drawdown. The practice leaderboard confirms it:
the leaders made only 2–10 trades, the mean-reverter with 10 trades lagged,
and the 440-trade candle-momentum baseline scores ~0.62.

## The rule

One position at a time, full size (100% of total holdings), very few trades:

1. **Warm-up (49 closes).** No trading until 49 closes per asset are seen, so
   the breakout and trend references are real.
2. **Enter — confirmed breakout only.** Buy when the close is above the
   highest of the previous 8 closes **and** above the close 32 steps ago
   (8 hours). A new 2-hour high inside an 8-hour uptrend. No breakout, no
   trade — in the flat first half of the practice window this keeps the bot
   out of noise.
3. **Exit — ratchet stop.** While the position is young, a hard stop 3% under
   the entry value. Once the position is up 2%, the stop ratchets to 2% under
   the position's peak value, so gains are locked in and a reversal can only
   cost ~2% of the position. No exit on ordinary chop: the stop only fires on
   a genuine pullback from the peak.
4. **Re-entry.** After a sell fills, the bot waits 4 steps before re-entering
   the same asset, so it cannot buy straight back into the pullback that
   stopped it out.
5. **One asset at a time.** While holding (or while a buy is pending), no
   second position — the three assets are highly correlated against BTC, so a
   second position would add drawdown without diversifying it.

## Why this shape

The practice window (1–4 Dec) is flat for ~230 steps and then rallies ~9% in
the last two days. The winning move is to be fully invested *before* the
rally leg and to hold through it — not to scalp the chop. The breakout entry
fires early in a real move and stays quiet in chop; the ratchet stop caps the
loss if the move reverses. The rule was checked for stability, not tuned to
one path: on the first and second halves of the practice window separately,
on shifted windows, and on 90 block-bootstrapped 3-day windows (blocks of 12
steps, all assets resampled together to keep cross-asset correlation). The
practice score is 1.0635 with final 1.0831 BTC, worst drawdown 1.81%, 1 trade
(a single buy of ETH, held to the end); the bootstrapped median score is
~1.02–1.03 with a 10th percentile near 0.98, i.e. the rule wins when a trend
appears and loses little when none does.

## Implementation notes

- Exact `BigInt` arithmetic throughout; prices are compared as integers, never
  floats. No randomness, no wall clock, no network — two runs on the same
  candles give identical decisions.
- The bot mirrors the replay's ledger exactly (BTC balance, quantities, fills
  at the next candle's open with the 0.3% fee, pending orders rejected when the
  asset has no candle at the next step), so its sizing decisions use the same
  total-holdings figure the replay uses.
- Orders on the last step never fill, so a buy decided there would be
  wasted; the bot cannot know it is on the last step (the replay sends no
  closing message), but with only one position at a time and a 49-close
  warm-up, a late first entry is unlikely, and a wasted last-step order
  costs nothing but the decision itself.
