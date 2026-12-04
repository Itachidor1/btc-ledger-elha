# btc-ledger-elha

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Itachidor1/btc-ledger-elha/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/Itachidor1/btc-ledger-elha/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

A confirmed-breakout trend bot for the BTC Ledger bounty: it trades ETH, SOL and RAY against BTC, entering on 8-close breakouts inside 8-hour uptrends with full size and exiting on a ratchet stop that locks in gains. See STRATEGY.md for the full rule.

## Run it

```sh
node main.ts
```

The bot reads one 15-minute candle per line on stdin (`{"asset":"ETH","t":...,"open":"...","high":"...","low":"...","close":"...","volume":"0"}`, prices in pBTC per whole unit) and answers one JSON decision per line: `{"action":"hold"}`, `{"action":"buy","pct":N}` or `{"action":"sell","pct":N}`. Node 22 or later, no dependencies.

---

<sub>Entered on [make.fun](https://make.fun/?ref=atsy8h4m&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
