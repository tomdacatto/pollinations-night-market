import { act, instructions, isOver, KEEPERS, newGame, nextStall, result, TOOLS } from "./engine.js";
import { ART } from "./keepers.js";

const MODEL = "openai/gpt-realtime-2.1-mini";
const QUIET_LIMIT = 75_000; // hang up a silent stall, so an open tab stops costing
const P = window.Pollinations;
const $ = (id) => document.getElementById(id);
const connect = document.querySelector("polli-connect");
const speaker = $("speaker");

let game = newGame();
/** The one live conversation, or null. Everything it owns ends in hangUp(). */
let live = null;

const keeper = () => KEEPERS[game.stall];
const stall = () => game.stalls[game.stall];

// ---------------------------------------------------------------- screen

function show(id) {
    for (const section of ["start", "stall", "end"]) $(section).hidden = section !== id;
    $({ start: "begin", stall: "keeper-name", end: "verdict" }[id]).focus();
}

function say(text) {
    $("status").textContent = text;
}

function addLine(who, text = "") {
    const item = document.createElement("li");
    item.dataset.who = who;
    item.textContent = text;
    $("log").append(item);
    item.scrollIntoView({ block: "nearest" });
    return item;
}

function render() {
    const current = stall();
    $("price").textContent = current.status === "sold" ? current.paid : current.ask;
    $("purse").textContent = game.purse;
    const patience = Math.max(0, Math.min(5, current.patience));
    $("patience").textContent = patience ? "●".repeat(patience) : "none";
    $("patience").setAttribute("aria-label", `${patience} of 5`);
    $("stall-count").textContent = `${game.stall + 1} of ${KEEPERS.length}`;
}

function mood(name) {
    $("keeper").dataset.mood = name;
}

function readBest() {
    try {
        return Number(localStorage.getItem("night-market-best"));
    } catch {
        return 0;
    }
}

function saveBest(coins) {
    try {
        localStorage.setItem("night-market-best", coins);
    } catch {
        // Storage can be blocked; the best score is a bonus.
    }
}

function showRumour() {
    $("first-rumour").textContent = `Word at the market: ${game.stalls[0].secret.rumour}`;
    const best = readBest();
    $("best").textContent = best ? `Your best night: ${best} coins left over.` : "";
}

function openStall() {
    $("keeper").innerHTML = ART[keeper().id];
    $("keeper-name").textContent = `${keeper().name}, ${keeper().trade}`;
    show("stall");
    $("keeper-item").textContent = `${keeper().item} · asking ${keeper().ask}`;
    $("log").replaceChildren();
    $("next").hidden = true;
    $("talk").hidden = true;
    $("say").hidden = false;
    $("leave").hidden = false;
    mood("neutral");
    render();
    if (game.stall > 0) addLine("note", `Word at the market: ${stall().secret.rumour}`);
    talk();
}

function closeStall() {
    const sold = stall().status === "sold";
    say(sold ? `Sold for ${stall().paid} coins.` : "You walked away empty-handed.");
    mood(sold ? "happy" : "cross");
    $("say").hidden = true;
    $("leave").hidden = true;
    $("next").hidden = false;
    $("next").textContent = game.stall === KEEPERS.length - 1 ? "See how you did" : "Next stall";
    $("talk").hidden = true;
    $("next").focus();
}

function finish() {
    const { bought, coinsLeft, stars } = result(game);
    $("stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    $("stars").setAttribute("aria-label", `${stars} of 3 stars`);
    $("verdict").textContent =
        bought === KEEPERS.length
            ? `You made the festival with ${coinsLeft} coins to spare.`
            : `You arrive with ${bought} of ${KEEPERS.length} things and ${coinsLeft} coins.`;
    show("end");
    $("basket").replaceChildren(
        ...KEEPERS.map((shop, index) => {
            const item = document.createElement("li");
            const { status, paid } = game.stalls[index];
            item.textContent = status === "sold" ? `${shop.item}: ${paid} coins (asked ${shop.ask})` : `${shop.item}: missed`;
            return item;
        }),
    );
    const best = readBest();
    if (bought === KEEPERS.length && coinsLeft > best) saveBest(coinsLeft);
}

// ---------------------------------------------------------------- voice

function hangUp() {
    const current = live;
    live = null;
    if (!current) return;
    current.abort.abort(); // also cancels a connection still opening
    current.session?.close();
    for (const track of current.mic?.getTracks() ?? []) track.stop();
    clearTimeout(current.quiet);
    current.context.close();
    speaker.srcObject = null;
    $("keeper").classList.remove("talking");
}

/** A stall still open waits for Talk again; a settled one closes. */
function endCall(message) {
    hangUp();
    if (stall().status !== "open") return closeStall();
    say(message);
    $("talk").hidden = false;
    $("leave").disabled = false;
}

async function talk() {
    if (!connect.apiKey) return endCall("Connect your Pollinations account to keep haggling.");
    hangUp();
    if (document.activeElement === $("talk")) $("keeper-name").focus();
    $("talk").hidden = true;
    $("leave").disabled = true;
    const context = new AudioContext({ sampleRate: 24000 }); // PCM16 at 24 kHz both ways
    const mine = { context, abort: new AbortController(), playing: new Set(), playAt: 0, replies: [], answering: false };
    live = mine;
    const output = context.createMediaStreamDestination();
    speaker.srcObject = output.stream;
    say("Walking up to the stall…");

    let source = null;
    try {
        const mic = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (live !== mine) {
            for (const track of mic.getTracks()) track.stop();
            return;
        }
        mine.mic = mic;
        source = context.createMediaStreamSource(mic);
    } catch {
        if (live !== mine) return;
        addLine("note", "No microphone, so type your side of the haggle below.");
    }

    try {
        const session = await P.connectRealtime({
            apiKey: connect.apiKey,
            model: MODEL,
            signal: mine.abort.signal,
            session: {
                type: "realtime",
                instructions: instructions(keeper(), stall()),
                tools: TOOLS,
                tool_choice: "auto",
                audio: {
                    input: { turn_detection: { type: "server_vad", threshold: 0.6, silence_duration_ms: 700 } },
                    output: { voice: keeper().voice },
                },
            },
        });
        if (live !== mine) return session.close();
        mine.session = session;
        $("leave").disabled = false;
    } catch (error) {
        if (live === mine) endCall(error.message);
        return;
    }

    listen(mine, output);
    try {
        if (source) await sendMicrophone(mine, source);
    } catch {
        if (live === mine) {
            for (const track of mine.mic?.getTracks() ?? []) track.stop();
            source = null;
            addLine("note", "The microphone could not start, so type your side of the haggle below.");
        }
    }
    if (live !== mine) return;
    say(source ? "Speak when you like. Name your price." : "Type your offer below.");
    userLine("(The buyer walks up to your stall. Greet them and name your price.)");
    stayAwake();
}

/** Say something to the keeper as text, and have them answer. */
function userLine(text) {
    live.session.send({
        type: "conversation.item.create",
        item: { type: "message", role: "user", content: [{ type: "input_text", text }] },
    });
    respond(live);
}

/** Only one response can run at a time, so a second request waits for the first. */
function respond(mine) {
    if (mine.answering) {
        mine.again = true;
        return;
    }
    mine.answering = true;
    mine.session.send({ type: "response.create" });
}

function stayAwake() {
    clearTimeout(live.quiet);
    live.quiet = setTimeout(() => endCall("The keeper got tired of waiting."), QUIET_LIMIT);
}

async function sendMicrophone(mine, source) {
    const worklet = `registerProcessor("tap", class extends AudioWorkletProcessor {
        buffer = new Float32Array(2400); used = 0;
        process([[channel]]) {
            for (const sample of channel ?? []) {
                this.buffer[this.used++] = sample;
                if (this.used === this.buffer.length) { this.port.postMessage(this.buffer.slice()); this.used = 0; }
            }
            return true;
        }
    });`;
    const url = URL.createObjectURL(new Blob([worklet], { type: "text/javascript" }));
    await mine.context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    if (live !== mine) return;
    const tap = new AudioWorkletNode(mine.context, "tap");
    tap.port.onmessage = ({ data }) => {
        if (live !== mine || stall().status !== "open") return;
        try {
            mine.session.send({ type: "input_audio_buffer.append", audio: P.pcm16ToBase64(data) });
        } catch {
            // the socket is closing; `closed` handles it
        }
    };
    source.connect(tap);
}

function listen(mine, output) {
    const { session, context, playing } = mine;
    const on = (type, handler) =>
        session.on(type, (event) => {
            if (live === mine) handler(event);
        });
    let reply = null;

    on("response.created", () => {
        mine.answering = true;
        reply = null;
    });
    on("response.output_audio.delta", ({ delta }) => {
        const samples = P.base64ToPcm16(delta);
        const buffer = context.createBuffer(1, samples.length, 24000);
        buffer.copyToChannel(samples, 0);
        const node = context.createBufferSource();
        node.buffer = buffer;
        node.connect(output);
        node.onended = () => {
            playing.delete(node);
            if (live === mine && !playing.size) {
                $("keeper").classList.remove("talking");
                leaveWhenDone(mine);
            }
        };
        playing.add(node);
        $("keeper").classList.add("talking");
        mine.playAt = Math.max(mine.playAt, context.currentTime);
        node.start(mine.playAt);
        mine.playAt += buffer.duration;
    });
    on("response.output_audio_transcript.delta", ({ delta }) => {
        reply ??= addLine("keeper");
        reply.textContent += delta;
        reply.scrollIntoView({ block: "nearest" });
    });
    on("input_audio_buffer.speech_started", () => {
        stayAwake();
        for (const node of playing) node.stop();
        playing.clear();
        mine.playAt = 0;
        $("keeper").classList.remove("talking");
    });
    on("response.function_call_arguments.done", ({ call_id, name, arguments: text }) => {
        let args = {};
        try {
            args = JSON.parse(text || "{}") ?? {};
        } catch {}
        const outcome = act(game, name, args);
        describe(name, args, outcome);
        render();
        mine.replies.push({ type: "function_call_output", call_id, output: JSON.stringify(outcome) });
    });
    on("response.done", () => {
        mine.answering = false;
        stayAwake();
        if (mine.replies.length) {
            for (const item of mine.replies.splice(0)) session.send({ type: "conversation.item.create", item });
            respond(mine);
        } else if (mine.again) {
            mine.again = false;
            respond(mine);
        } else {
            leaveWhenDone(mine);
        }
    });
    on("error", ({ error }) => say(error?.message ?? "Something went wrong."));
    session.closed.then(({ reason }) => {
        if (live !== mine) return;
        if (stall().status === "open") return endCall(reason || "The conversation dropped.");
        // Nothing more will arrive; queued audio can still end, and its onended re-runs leaveWhenDone.
        mine.answering = false;
        mine.replies.length = 0;
        leaveWhenDone(mine);
    });
}

/** Once the deal is over and the goodbye has played, close the session. */
function leaveWhenDone(mine) {
    if (stall().status === "open" || mine.answering || mine.replies.length || mine.playing.size) return;
    hangUp();
    closeStall();
}

/** Show what the rules did, so the price is never a mystery. */
function describe(name, args, outcome) {
    const notes = {
        sold: `Deal at ${outcome.price} coins.`,
        counter: `New price: ${outcome.price}.`,
        insulted: "That offer stung.",
        no_movement: "You already offered that.",
        firm: `Final price: ${outcome.price}.`,
        moved: `You found the soft spot. Price drops to ${outcome.price}.`,
        called_back: `Wait! Come back for ${outcome.price}.`,
        gone: "You leave the stall.",
        cannot_afford: "Your purse can't cover that.",
    };
    if (name === "offer") addLine("you", `You offer ${args.coins}.`);
    if (notes[outcome.decision]) addLine("note", notes[outcome.decision]);
    const moods = { sold: "happy", moved: "happy", insulted: "cross", no_movement: "cross", gone: "cross" };
    mood(moods[outcome.decision] ?? "neutral");
}

// ---------------------------------------------------------------- controls

function updateBegin() {
    const ready = Boolean(connect.apiKey);
    $("begin").disabled = !ready;
    $("begin").textContent = ready ? "Open the market" : "Connect above to play";
    if (!ready && live) endCall("Connect again to keep haggling.");
}
connect.addEventListener("change", updateBegin);

$("begin").onclick = openStall;
$("talk").onclick = talk;
// Walking away is a move like any other: the keeper may call you back once.
$("leave").onclick = () => {
    if (live?.session) {
        addLine("you", "You turn to leave.");
        userLine("I am leaving.");
        return;
    }
    hangUp();
    stall().status = "left";
    closeStall();
};
$("next").onclick = () => {
    if (!nextStall(game)) return;
    if (isOver(game)) finish();
    else openStall();
};
$("again").onclick = () => {
    game = newGame();
    showRumour();
    show("start");
};
$("say").onsubmit = (event) => {
    event.preventDefault();
    const text = $("line").value.trim();
    if (!text || !live?.session || stall().status !== "open") return;
    $("line").value = "";
    addLine("you", text);
    stayAwake();
    userLine(text);
};
const pause = () => live && endCall("Paused while the page was hidden. Press Talk again to carry on.");
document.addEventListener("visibilitychange", () => document.hidden && pause());
window.addEventListener("pagehide", pause);

showRumour();
updateBegin();
