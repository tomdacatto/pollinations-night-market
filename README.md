# Night Market

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

A game you play by speaking. The lantern festival starts at midnight, you have 40 coins, and three stall keepers want 60. Haggle out loud.

**Play:** https://night-market-haggle.pollinations.app

![Night Market: a stall, a deal and the end of a night](docs/screenshot.png)

## How to play

1. Press **Connect your Pollinations account**, then **Open the market**, and allow the microphone.
2. Say your offer: "I'll give you fourteen coins."
3. Each keeper has a soft spot. A rumour tells you what it is. Bring it up and the price drops.
4. Lowball them or repeat yourself and they lose patience. Walk away and they may call you back, once.
5. Buy all three things before your coins run out. More coins left means more stars.

No microphone? Type your side of the haggle instead.

## What it runs on

- Voice: `openai/gpt-realtime-2.1-mini` (`paid_only: false`, so quest credit works), speech in and speech out over one WebSocket through `@pollinations/sdk`'s `connectRealtime`.
- Sign-in: [Pollinations Pay](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md). Each player connects their own account with `<polli-connect>`, limited to that one model, a budget of 2 and 7 days. The site holds no key.
- Cost: in testing, a night of three conversations cost about 0.02 Pollen.
- Hosting: [Pollinations Sites](https://gen.pollinations.ai/docs), static files only.

The sign-in is this line in [`index.html`](index.html):

```html
<polli-connect models="openai/gpt-realtime-2.1-mini" budget="2" expiry="7" permissions="usage"></polli-connect>
```

## The model cannot cheat, and neither can you

Every price comes from [`engine.js`](engine.js). The keeper has four tools (`offer`, `accept_price`, `touch_soft_spot`, `buyer_leaves`), the code decides what each one does, and the keeper only says the result. Talking a keeper into "free" changes nothing.

A session is closed after each stall, when the page is hidden or closed, when the connection drops, and after 75 quiet seconds. Press **Talk again** to reconnect: the price, patience and soft spot you reached are kept.

## Run it yourself

```bash
npx serve .   # then open the address it prints
npm test      # the market's rules
```

MIT licence. The keepers are original SVG drawings.
