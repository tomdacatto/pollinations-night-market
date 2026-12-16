import assert from "node:assert/strict";
import { test } from "node:test";
import {
    accept,
    act,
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
    for (const _ of KEEPERS) {
        act(game, "accept_price");
        nextStall(game);
    }
    assert.ok(isOver(game));
    assert.equal(result(game).bought, 2);
    assert.equal(result(game).stars, 0);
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
