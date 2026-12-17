import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
    accept,
    act,
    instructions,
    isOver,
    KEEPERS,
    newGame,
    nextStall,
    offer,
    PURSE,
    result,
    softSpot,
    walkAway,
} from "./engine.js";

const first = () => newGame(() => 0);

test("an offer near the price is taken at the offer", () => {
    const game = first();
    assert.deepEqual(offer(game, 22), { decision: "sold", price: 22 });
    assert.equal(game.purse, PURSE - 22);
});

test("offering more than the price only pays the price", () => {
    const game = first();
    assert.equal(offer(game, 39).price, 24);
});

test("a fair offer is met halfway, a lowball changes nothing", () => {
    const game = first();
    assert.deepEqual(offer(game, 2), { decision: "insulted", price: 24 });
    assert.deepEqual(offer(game, 16), { decision: "counter", price: 20 });
});

test("repeating an offer does not wear the keeper down", () => {
    const game = first();
    offer(game, 10);
    const price = game.stalls[0].ask;
    assert.deepEqual(offer(game, 10), { decision: "no_movement", price });
});

test("patience runs out and the price turns firm", () => {
    const game = first();
    for (const coins of [1, 2, 3, 4]) offer(game, coins);
    assert.deepEqual(offer(game, 20), { decision: "firm", price: 24 });
});

test("no sequence of offers gets below the floor", () => {
    for (let run = 0; run < 500; run++) {
        const game = newGame();
        const stall = game.stalls[0];
        for (let turn = 0; turn < 12 && stall.status === "open"; turn++) {
            const move = Math.floor(Math.random() * 5);
            if (move === 0) softSpot(game);
            else if (move === 1) walkAway(game);
            else if (move === 2) accept(game);
            else offer(game, Math.floor(Math.random() * 26));
        }
        if (stall.status === "sold") assert.ok(stall.paid >= stall.floor, `paid ${stall.paid} < ${stall.floor}`);
    }
});

test("the soft spot counts once and lowers the floor", () => {
    const game = first();
    assert.deepEqual(softSpot(game), { decision: "moved", price: 21 });
    assert.equal(game.stalls[0].floor, KEEPERS[0].floor - 3);
    assert.equal(softSpot(game).decision, "already_touched");
});

test("leaving gets one callback, then the stall is gone", () => {
    const game = first();
    assert.deepEqual(walkAway(game), { decision: "called_back", price: 22 });
    assert.deepEqual(walkAway(game), { decision: "gone" });
    assert.equal(offer(game, 24).decision, "stall_closed");
});

test("you cannot spend coins you do not have", () => {
    const game = first();
    game.purse = 10;
    assert.equal(accept(game).decision, "cannot_afford");
    assert.equal(offer(game, 12).decision, "cannot_afford");
    assert.equal(game.purse, 10);
});

test("a night is three stalls, and paying full price cannot win it", () => {
    const game = first();
    act(game, "accept_price");
    assert.ok(nextStall(game));
    act(game, "accept_price");
    assert.ok(nextStall(game));
    assert.equal(act(game, "accept_price").decision, "cannot_afford");
    assert.equal(nextStall(game), false);
    act(game, "buyer_leaves");
    act(game, "buyer_leaves");
    assert.ok(nextStall(game));
    assert.ok(isOver(game));
    assert.equal(result(game).bought, 2);
    assert.equal(result(game).stars, 0);
});

test("a second click on Next cannot skip a stall", () => {
    const game = first();
    accept(game);
    assert.equal(nextStall(game), true);
    assert.equal(game.stall, 1);
    assert.equal(nextStall(game), false);
    assert.equal(game.stall, 1);
    assert.equal(game.stalls[1].status, "open");

    accept(game);
    assert.equal(nextStall(game), true);
    walkAway(game);
    walkAway(game);
    assert.equal(nextStall(game), true);
    assert.ok(isOver(game));
    assert.equal(nextStall(game), false);
    assert.equal(game.stall, 3);
});

test("tools after the night is over change nothing and do not throw", () => {
    const game = first();
    accept(game);
    nextStall(game);
    accept(game);
    nextStall(game);
    walkAway(game);
    walkAway(game);
    nextStall(game);
    assert.ok(isOver(game));
    const purse = game.purse;
    for (const [name, args] of [
        ["offer", { coins: 30 }],
        ["accept_price"],
        ["touch_soft_spot"],
        ["buyer_leaves"],
    ]) {
        assert.equal(act(game, name, args).decision, "stall_closed");
    }
    assert.equal(game.purse, purse);
});

test("words that are not offers are not offers", () => {
    for (const args of [null, undefined, {}, { coins: "fifteen" }, { coins: -3 }, { coins: 0 }, { coins: Infinity }]) {
        const game = first();
        const outcome = args === undefined ? act(game, "offer") : act(game, "offer", args);
        assert.deepEqual(outcome, { decision: "not_an_offer", price: 24 });
    }
    assert.deepEqual(act(first(), "offer", { coins: "12" }), { decision: "counter", price: 20 });
    assert.deepEqual(act(first(), "offer", { coins: 15.9 }), { decision: "counter", price: 20 });

    const game = first();
    assert.equal(act(game, "give_it_free").decision, "unknown_tool");
    assert.equal(game.purse, 40);
    assert.equal(game.stalls[0].status, "open");
});

test("the keeper is told what every result means", () => {
    const source = readFileSync(new URL("./engine.js", import.meta.url), "utf8");
    const decisions = new Set([...source.matchAll(/decision: "(\w+)"/g)].map((match) => match[1]));
    // Only a model that invents a tool gets it.
    decisions.delete("unknown_tool");
    const text = instructions(KEEPERS[0], first().stalls[0]);
    for (const decision of decisions) {
        assert.ok(text.includes(decision), `instructions do not explain ${decision}`);
    }
});

test("a keeper whose soft spot was found is not told to watch for it again", () => {
    const game = first();
    assert.match(instructions(KEEPERS[0], game.stalls[0]), /call touch_soft_spot/);
    softSpot(game);
    const text = instructions(KEEPERS[0], game.stalls[0]);
    assert.doesNotMatch(text, /call touch_soft_spot/);
    assert.match(text, /Your price is 21 coins/);
    assert.ok(text.includes("already found your soft spot"));
});

test("good haggling wins with coins to spare", () => {
    const game = first();
    for (const coins of [[12, 15], [6, 8], [9, 11]]) {
        act(game, "touch_soft_spot");
        for (const amount of coins) act(game, "offer", { coins: amount });
        act(game, "accept_price");
        nextStall(game);
    }
    assert.deepEqual(result(game), { bought: 3, coinsLeft: 4, stars: 2 });
});
