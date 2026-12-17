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

test("a closed stall cannot be paid twice", () => {
    const game = first();
    assert.deepEqual(offer(game, 22), { decision: "sold", price: 22 });
    assert.equal(game.purse, 18);
    for (const [name, args] of [
        ["offer", { coins: 20 }],
        ["accept_price"],
        ["touch_soft_spot"],
        ["buyer_leaves"],
    ]) {
        assert.equal(act(game, name, args).decision, "stall_closed");
    }
    assert.equal(game.purse, 18);
    assert.equal(game.stalls[0].paid, 22);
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

test("repeated lowballs end the keeper's patience", () => {
    const game = first();
    const decisions = [];
    for (let count = 0; count < 5; count++) decisions.push(offer(game, 1).decision);
    assert.deepEqual(decisions, ["insulted", "no_movement", "no_movement", "no_movement", "firm"]);
    assert.equal(game.stalls[0].patience, 0);
    assert.deepEqual(offer(game, 24), { decision: "sold", price: 24 });
    assert.equal(game.purse, 16);

    const again = first();
    for (let count = 0; count < 4; count++) offer(again, 1);
    assert.deepEqual(accept(again), { decision: "sold", price: 24 });
});

test("the soft spot after the price has reached the floor", () => {
    const game = first();
    assert.deepEqual(offer(game, 9), { decision: "counter", price: 19 });
    assert.deepEqual(offer(game, 10), { decision: "counter", price: 16 });
    assert.deepEqual(offer(game, 11), { decision: "counter", price: 15 });
    assert.equal(game.stalls[0].patience, 1);
    assert.deepEqual(softSpot(game), { decision: "moved", price: 12 });
    assert.equal(game.stalls[0].floor, 12);
    assert.equal(game.stalls[0].patience, 2);
    assert.deepEqual(offer(game, 12), { decision: "sold", price: 12 });
    assert.equal(game.purse, 28);
});

test("the soft spot gives a firm keeper another chance", () => {
    const game = first();
    for (let count = 0; count < 4; count++) offer(game, 1);
    assert.equal(game.stalls[0].patience, 0);
    assert.deepEqual(softSpot(game), { decision: "moved", price: 21 });
    assert.equal(game.stalls[0].patience, 1);
    assert.deepEqual(offer(game, 15), { decision: "sold", price: 15 });
    assert.ok(game.stalls[0].paid >= game.stalls[0].floor);
});

test("accepting pays the keeper's price, never the buyer's own number", () => {
    const game = first();
    assert.deepEqual(offer(game, 16), { decision: "counter", price: 20 });
    assert.deepEqual(accept(game), { decision: "sold", price: 20 });
    assert.equal(game.purse, 20);

    const insulted = first();
    assert.deepEqual(offer(insulted, 2), { decision: "insulted", price: 24 });
    assert.deepEqual(accept(insulted), { decision: "sold", price: 24 });

    const calledBack = first();
    assert.deepEqual(walkAway(calledBack), { decision: "called_back", price: 22 });
    assert.deepEqual(accept(calledBack), { decision: "sold", price: 22 });
    assert.equal(calledBack.purse, 18);
});

function buyCheapest(game, soft) {
    for (const stall of game.stalls) {
        if (soft) softSpot(game);
        while (stall.patience > 1) offer(game, 1);
        offer(game, stall.floor);
        nextStall(game);
    }
}

test("the cheapest possible night", () => {
    const plain = first();
    buyCheapest(plain, false);
    assert.deepEqual(plain.stalls.map((stall) => stall.paid), [15, 9, 12]);
    assert.deepEqual(result(plain), { bought: 3, coinsLeft: 4, stars: 2 });

    const soft = first();
    buyCheapest(soft, true);
    assert.deepEqual(soft.stalls.map((stall) => stall.paid), [12, 6, 9]);
    assert.deepEqual(result(soft), { bought: 3, coinsLeft: 13, stars: 3 });
});

test("stars by coins left", () => {
    for (const [coins, stars] of [[0, 1], [3, 1], [4, 2], [7, 2], [8, 3], [13, 3]]) {
        const game = first();
        for (const stall of game.stalls) stall.status = "sold";
        game.purse = coins;
        assert.equal(result(game).stars, stars);
    }

    const game = first();
    game.stalls[0].status = "sold";
    game.stalls[1].status = "sold";
    game.purse = 30;
    assert.equal(result(game).bought, 2);
    assert.equal(result(game).stars, 0);
});

test("an offer you cannot afford costs no patience", () => {
    const game = first();
    game.purse = 10;
    assert.equal(offer(game, 12).decision, "cannot_afford");
    assert.equal(game.stalls[0].patience, 4);
    assert.equal(game.stalls[0].lastOffer, 0);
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
