import { createGlasshouseSession, getGlasshousePlayerView, applyGlasshouseAction, GLASSHOUSE_PLAYER_AVATARS, type GlasshouseSession } from "./glasshouse-session";
import type { GlasshouseSymbol } from "./glasshouse-engine";
import { glasshouseOperationBriefing } from "./glasshouse-dialogue";

const root = document.querySelector<HTMLDivElement>("#glasshouse-demo");
if (!root) throw new Error("Glasshouse demo root is missing.");

const styles = `
:root{color-scheme:dark;font-family:Inter,ui-sans-serif,system-ui,sans-serif;background:#080b0d;color:#e9e9e9;font-synthesis:none}
*{box-sizing:border-box}body{margin:0;min-width:320px;background:radial-gradient(ellipse at 50% -30%,#252525 0%,transparent 52%),#080b0d;color:#e9e9e9}
button,input,select{font:inherit}button{cursor:pointer}
.gh-shell{max-width:1120px;margin:auto;padding:22px 16px 42px}.gh-top{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #303638;padding:5px 0 18px}.gh-brand{font:600 11px ui-monospace,monospace;letter-spacing:2px;color:#d6d6d6}.gh-brand small{display:block;color:#777;font-size:9px;margin-top:6px}.gh-link{color:#aaa;text-decoration:none;font:10px ui-monospace,monospace}.gh-hero{padding:28px 0 22px}.gh-kicker{font:10px ui-monospace,monospace;letter-spacing:2px;color:#aaa}.gh-hero h1{font-size:clamp(34px,7vw,58px);letter-spacing:-2.5px;margin:10px 0 8px;font-weight:550}.gh-hero p{color:#999;max-width:650px;line-height:1.55;margin:0}.gh-panel{border:1px solid #303638;background:linear-gradient(145deg,#151a1b,#0d1113);padding:18px;margin:14px 0}.gh-start{max-width:580px;margin:30px auto}.gh-label{display:block;font:9px ui-monospace,monospace;letter-spacing:1.2px;color:#999;margin:15px 0 7px}.gh-input,.gh-select{width:100%;background:#090d0f;border:1px solid #3a4244;color:#eee;padding:12px;border-radius:2px}.gh-avatar-grid{display:flex;flex-wrap:wrap;gap:7px}.gh-avatar{font-size:21px;padding:7px 9px;background:#111719;border:1px solid #3a4244;border-radius:3px}.gh-avatar[aria-pressed=true]{border-color:#eee;background:#25292a}.gh-primary,.gh-secondary,.gh-symbol{border:1px solid #6a7071;background:#d9d9d9;color:#111;padding:11px 14px;font:600 10px ui-monospace,monospace;letter-spacing:.7px}.gh-primary{margin-top:18px}.gh-secondary{background:#171c1e;color:#ddd;border-color:#4a5152}.gh-primary:disabled,.gh-secondary:disabled{opacity:.4;cursor:not-allowed}.gh-layout{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:14px;align-items:start}.gh-panel-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:13px}.gh-panel-head h2{font-size:16px;font-weight:550;margin:0}.gh-mono{font:9px ui-monospace,monospace;letter-spacing:1px;color:#8e9697}.gh-gates{display:grid;grid-template-columns:repeat(4,1fr);gap:7px;margin:12px 0}.gh-gate{border:1px solid #343b3d;background:#0b1012;padding:10px 6px;text-align:center}.gh-gate strong{display:block;font:10px ui-monospace,monospace;color:#ddd}.gh-gate small{display:block;margin-top:5px;color:#888;font-size:9px}.gh-gate[data-state=opened]{border-color:#aeb6b2;background:#1b2220}.gh-role{padding:12px;border-left:2px solid #b8b8b8;background:#171c1d;color:#ddd;line-height:1.5;font-size:13px}.gh-role small{display:block;font:9px ui-monospace,monospace;letter-spacing:1px;color:#999;margin-bottom:5px}.gh-clue{font:13px ui-monospace,monospace;color:#f1f1f1;margin-top:7px}.gh-chat{height:390px;overflow:auto;padding:4px 2px 12px;display:flex;flex-direction:column;gap:12px}.gh-message{display:grid;grid-template-columns:30px minmax(0,1fr);gap:9px;align-items:start}.gh-face{width:28px;height:28px;border:1px solid #42494a;background:#1a2021;display:grid;place-items:center;font-size:16px}.gh-message strong{font-size:11px;color:#ddd}.gh-message p{font-size:12px;line-height:1.5;color:#b7bcbc;margin:3px 0 0;overflow-wrap:anywhere}.gh-message[data-kind=system] .gh-face{font-size:9px;color:#aaa}.gh-message[data-kind=system] p{color:#92999a}.gh-compose{display:flex;gap:7px;border-top:1px solid #303638;padding-top:12px}.gh-compose input{flex:1;min-width:0}.gh-submit-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:7px}.gh-symbol{font-size:22px;padding:10px 4px;background:#121819;color:#eee;border-color:#404849}.gh-symbol[aria-pressed=true]{background:#ddd;color:#111;border-color:#fff}.gh-sequence{min-height:39px;display:flex;gap:8px;align-items:center;color:#aaa;font:11px ui-monospace,monospace}.gh-sequence b{font-size:21px;color:#eee;min-width:22px;text-align:center}.gh-roster{display:grid;gap:8px}.gh-person{display:flex;align-items:center;gap:9px;font-size:11px;color:#bbb}.gh-person .gh-face{flex:none}.gh-person small{display:block;color:#777;font-size:9px;margin-top:3px}.gh-person button{margin-left:auto;flex:none;background:#171c1e;border:1px solid #4a5152;color:#ddd;padding:5px 7px;font:8px ui-monospace,monospace}.gh-person button:disabled{opacity:.35}.gh-offer{border:1px solid #6b6252;background:#201d18;padding:12px;margin-top:12px}.gh-offer p{font-size:12px;line-height:1.5;color:#d0c6b7}.gh-actions{display:flex;gap:7px;flex-wrap:wrap}.gh-result{padding:18px;border:1px solid #777;background:#171b1c;margin:12px 0}.gh-result h2{margin:0 0 6px}.gh-debrief{border-color:#a6aaa7;background:linear-gradient(145deg,#202625,#121718)}.gh-debrief-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:16px 0}.gh-debrief-grid div,.gh-ledger-row{padding:10px;border:1px solid #41494a;background:#0c1112}.gh-debrief-grid small,.gh-debrief-grid strong,.gh-ledger-row span{display:block}.gh-debrief-grid small{font:9px ui-monospace,monospace;color:#8e9697;margin-bottom:7px}.gh-debrief-grid strong{font:17px ui-monospace,monospace}.gh-final-ledger{display:grid;gap:7px;margin:14px 0}.gh-ledger-row strong{display:block;font:10px ui-monospace,monospace;margin-bottom:7px}.gh-ledger-row span{font:11px ui-monospace,monospace;color:#aab0b0;margin-top:3px}.gh-result h3{font:10px ui-monospace,monospace;letter-spacing:1px;margin:18px 0 8px}.gh-final-roster{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.gh-final-roster div{padding:8px;background:#0c1112;border:1px solid #343b3d}.gh-final-roster b,.gh-final-roster span{display:block;font-size:10px}.gh-final-roster span{color:#999;margin-top:5px;font:9px ui-monospace,monospace}.gh-muted{color:#888;font-size:11px;line-height:1.5}.gh-notice{min-height:18px;color:#c4c4c4;font:10px ui-monospace,monospace;margin-top:8px}.gh-footer{color:#666;font:9px ui-monospace,monospace;line-height:1.6;padding-top:16px}
@media(max-width:760px){.gh-layout{grid-template-columns:1fr}.gh-chat{height:330px}.gh-sidebar{display:grid;grid-template-columns:1fr 1fr;gap:10px}.gh-sidebar .gh-panel{margin:0}.gh-panel{padding:14px}.gh-shell{padding:15px 12px 30px}}
@media(max-width:440px){.gh-sidebar{grid-template-columns:1fr}.gh-gates{gap:4px}.gh-gate{padding:8px 2px}.gh-compose{flex-wrap:wrap}.gh-compose input{flex-basis:100%}}
`;
const style = document.createElement("style");
style.textContent = styles;
document.head.append(style);

let session: GlasshouseSession | null = null;
let playerId = "glasshouse-human";
let playerName = "PLAYER";
let avatar: string = GLASSHOUSE_PLAYER_AVATARS[0];
let selected: GlasshouseSymbol[] = [];
let privateTarget = "";
let acknowledgedOperations = 0;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}
function seat(id: string) { return session?.seats.find(item => item.id === id); }
function clueText(): string {
  if (!session) return "";
  const view = getGlasshousePlayerView(session, playerId);
  const position = view.clue.position + 1;
  return view.clue.kind === "exact"
    ? `Position ${position} is ${view.clue.symbol}.`
    : `Position ${position} is NOT ${view.clue.symbol}.`;
}
function renderStart(): void {
  root!.innerHTML = `<main class="gh-shell"><header class="gh-top"><div class="gh-brand">URBAN ALCHEMY<small>INDEPENDENT GAME DEMO</small></div><a class="gh-link" href="./">RETURN TO LOBBY ↗</a></header><section class="gh-hero"><div class="gh-kicker">SOCIAL DEDUCTION / CLOCK-FREE</div><h1>The Glasshouse</h1><p>Four security gates. A crew with incomplete information. Someone knows the answers and would prefer you didn't open the doors.</p></section><section class="gh-panel gh-start"><div class="gh-panel-head"><h2>Enter the crew</h2><span class="gh-mono">SOLO DEMO · 1 HUMAN + 5 CHARACTERS</span></div><label class="gh-label" for="gh-name">YOUR CALLSIGN</label><input class="gh-input" id="gh-name" maxlength="28" value="Player" autocomplete="nickname" /><span class="gh-label">CHOOSE YOUR EMOJI PORTRAIT</span><div class="gh-avatar-grid">${GLASSHOUSE_PLAYER_AVATARS.map((item, index) => `<button type="button" class="gh-avatar" data-avatar="${item}" aria-pressed="${index === 0}">${item}</button>`).join("")}</div><p class="gh-muted" style="margin-top:15px">Your role is assigned secretly. The other five seats are driven by deterministic characters. This is a local demo on this device, not a shared online room.</p><button class="gh-primary" id="gh-start">OPEN THE GLASSHOUSE ↗</button></section><p class="gh-footer">No timers. No scanning. No host duties. The crew acts when you do.</p></main>`;
  root!.querySelectorAll<HTMLButtonElement>("[data-avatar]").forEach(button => button.addEventListener("click", () => {
    avatar = button.dataset.avatar ?? avatar;
    root!.querySelectorAll("[data-avatar]").forEach(item => item.setAttribute("aria-pressed", String(item === button)));
  }));
  root!.querySelector<HTMLButtonElement>("#gh-start")!.addEventListener("click", () => {
    const input = root!.querySelector<HTMLInputElement>("#gh-name")!;
    playerName = input.value.trim().slice(0, 28) || "Player";
    session = createGlasshouseSession(Math.floor(Math.random() * 2_000_000_000) + 1, [{ id: playerId, name: playerName, avatar }]);
    selected = [];
    acknowledgedOperations = 0;
    renderGame();
  });
}
function renderGame(notice = ""): void {
  if (!session) return;
  const view = getGlasshousePlayerView(session, playerId);
  const active = session.operations[view.operation];
  const briefing = glasshouseOperationBriefing(view.operation);
  const humanSubmitted = Boolean(view.submissions[playerId]);
  const completedOperations = session.operations.filter(operation => operation.resolved).length;
  const awaitingDebrief = !view.finished && completedOperations > acknowledgedOperations;
  const lastResolved = awaitingDebrief ? session.operations[completedOperations - 1] : null;
  const roster = session.seats.map(person => `<div class="gh-person"><span class="gh-face">${person.avatar}</span><div>${escapeHtml(person.name)}<small>${person.human ? "YOU" : "CREW MEMBER"}</small></div>${!person.human ? `<button type="button" data-interrogate="${person.id}" ${humanSubmitted || view.interrogationsRemaining === 0 || view.interrogatedPlayers.includes(person.id) ? "disabled" : ""}>${view.interrogatedPlayers.includes(person.id) ? "ASKED" : "QUESTION"}</button>` : ""}</div>`).join("");
  const messages = view.messages.map(message => {
    const person = seat(message.from);
    const isSystem = message.kind === "system";
    return `<article class="gh-message" data-kind="${message.kind}"><span class="gh-face">${isSystem ? "·" : person?.avatar ?? "?"}</span><div><strong>${isSystem ? "GLASSHOUSE" : escapeHtml(person?.name ?? "Unknown")}</strong><p>${escapeHtml(message.text)}</p></div></article>`;
  }).join("");
  const offers = view.pendingDoubleAgentOffers.map(botId => {
    const person = seat(botId);
    return `<section class="gh-offer"><div class="gh-mono">PRIVATE APPROACH · ${escapeHtml(person?.name ?? "UNKNOWN")}</div><p>This is a real defection offer, not a free clue. If you accept, they secretly change sides and reveal the true sequence to you. They will submit the correct sequence only if you do the same. If you betray the pact, they will betray you on the gate. The rest of the crew will not be told.</p><div class="gh-actions"><button class="gh-primary" data-offer="accept" data-bot="${botId}">ACCEPT PACT</button><button class="gh-secondary" data-offer="reject" data-bot="${botId}">REJECT PRIVATELY</button></div></section>`;
  }).join("");
  const result = view.finished ? `<section class="gh-result"><div class="gh-mono">FINAL OUTCOME · CASE CLOSED</div><h2>${view.winner === "operators" ? "The Operators prevail." : "The Infiltrators prevail."}</h2><p class="gh-muted">The crew opened ${view.openedGates} of four gates. The winning side needed three. Here is the complete incident record.</p><div class="gh-final-ledger">${session.operations.map((operation, index) => `<div class="gh-ledger-row"><strong>GATE 0${index + 1} · ${glasshouseOperationBriefing(index).title} · ${operation.outcome === "opened" ? "OPENED" : "FAILED"}</strong><span>Correct: ${operation.scenario.solution.join(" ")}</span><span>Attempted: ${operation.attempted?.join(" ") ?? "No sequence"}</span></div>`).join("")}</div><h3>WHO WAS WHO</h3><div class="gh-final-roster">${session.seats.map(person => `<div><b>${person.avatar} ${escapeHtml(person.name)}</b><span>${session!.defectedBots.includes(person.id) ? "OPERATOR · DEFECTED" : session!.operations[3].scenario.players[person.seat].allegiance.toUpperCase()}</span></div>`).join("")}</div><p class="gh-muted">Every decision helped determine this ending.</p><button class="gh-primary" id="gh-again">PLAY AGAIN · NEW CREW</button></section>` : "";
  const debrief = awaitingDebrief && lastResolved ? `<section class="gh-result gh-debrief"><div class="gh-mono">OPERATION 0${completedOperations} · ${glasshouseOperationBriefing(completedOperations - 1).title} · DEBRIEF</div><h2>${lastResolved.outcome === "opened" ? "The gate is open." : "The gate held."}</h2><p>${lastResolved.outcome === "opened" ? glasshouseOperationBriefing(completedOperations - 1).opened : glasshouseOperationBriefing(completedOperations - 1).sealed}</p><div class="gh-debrief-grid"><div><small>CREW ATTEMPT</small><strong>${lastResolved.attempted?.join(" ") ?? "NO CONSENSUS"}</strong></div><div><small>ACTUAL SEQUENCE</small><strong>${lastResolved.scenario.solution.join(" ")}</strong></div></div><p class="gh-muted">${completedOperations} of 4 operations resolved · ${session.operations.filter(operation => operation.outcome === "opened").length} gates open · ${4 - completedOperations} remaining.</p><button class="gh-primary" id="gh-continue">${`BEGIN OPERATION 0${completedOperations + 1} ↗`}</button></section>` : "";
  const privateIntel = view.privateIntel ? `<div class="gh-role" style="margin-top:8px"><small>PRIVATE PACT INTELLIGENCE</small><div class="gh-clue">${view.privateIntel.join(" ")}</div></div>` : "";
  root!.innerHTML = `<main class="gh-shell"><header class="gh-top"><div class="gh-brand">THE GLASSHOUSE<small>URBAN ALCHEMY / SOLO DEMO</small></div><a class="gh-link" href="./">EXIT DEMO ↗</a></header><section class="gh-hero"><div class="gh-kicker">${view.finished ? "FINAL REPORT" : awaitingDebrief ? "DEBRIEF" : `OPERATION ${view.operation + 1} / 4 · ${humanSubmitted ? "COMMITMENT LOCKED" : "INVESTIGATION"}`} · ${view.openedGates} GATES OPEN</div><h1>${view.finished ? "The Glasshouse" : briefing.title}</h1><p>${view.finished ? "The incident record is complete. See what your crew made of its choices." : `${briefing.objective} ${briefing.pressure}`}</p></section><div class="gh-gates">${session.operations.map((operation, index) => `<div class="gh-gate" data-state="${operation.outcome ?? "sealed"}"><strong>GATE 0${index + 1}</strong><small>${operation.outcome === "opened" ? "OPEN" : operation.outcome === "failed" ? "SEALED" : index === view.operation ? "CURRENT" : "PENDING"}</small></div>`).join("")}</div>${result}${debrief}<div class="gh-layout" style="${awaitingDebrief || view.finished ? "display:none" : ""}"><section><section class="gh-panel"><div class="gh-panel-head"><h2>Private briefing</h2><span class="gh-mono">ONLY YOU CAN SEE THIS</span></div><div class="gh-role"><small>YOUR ALLEGIANCE</small>${view.role === "operator" ? "OPERATOR — identify and submit the correct sequence." : "INFILTRATOR — you know the correct sequence. Mislead the crew without revealing yourself."}</div><div class="gh-role" style="margin-top:8px"><small>YOUR PRIVATE CLUE</small><div class="gh-clue">${escapeHtml(clueText())}</div></div>${view.infiltratorSolution ? `<div class="gh-role" style="margin-top:8px"><small>INFILTRATOR INTELLIGENCE</small><div class="gh-clue">${view.infiltratorSolution.join(" ")}</div></div>` : ""}${privateIntel}${offers}</section><section class="gh-panel"><div class="gh-panel-head"><h2>Crew channel</h2><span class="gh-mono">PUBLIC DISCUSSION</span></div><div class="gh-chat" id="gh-chat" aria-live="polite">${messages}</div><form class="gh-compose" id="gh-chat-form"><input class="gh-input" id="gh-chat-text" maxlength="500" placeholder="Say something to the crew…" ${view.finished ? "disabled" : ""} required /><button class="gh-secondary" type="submit" ${view.finished ? "disabled" : ""}>SEND</button></form><div class="gh-notice" role="status">${escapeHtml(notice)}</div></section><section class="gh-panel"><div class="gh-panel-head"><h2>Commit your sequence</h2><span class="gh-mono">${humanSubmitted ? "SUBMITTED" : "ONE SUBMISSION"}</span></div><p class="gh-muted">Choose three symbols in order. The crew's most-submitted sequence is attempted. A tie fails the gate.</p><div class="gh-sequence">YOUR SEQUENCE: ${[0,1,2].map(index => `<b>${selected[index] ?? "—"}</b>`).join("")}</div><div class="gh-submit-grid">${(["◆","●","▲","■","★"] as GlasshouseSymbol[]).map(symbol => `<button type="button" class="gh-symbol" data-symbol="${symbol}" aria-label="Add ${symbol}" ${humanSubmitted || view.finished ? "disabled" : ""}>${symbol}</button>`).join("")}</div><div class="gh-actions" style="margin-top:12px"><button type="button" class="gh-secondary" id="gh-undo" ${!selected.length || humanSubmitted || view.finished ? "disabled" : ""}>UNDO</button><button type="button" class="gh-secondary" id="gh-clear" ${!selected.length || humanSubmitted || view.finished ? "disabled" : ""}>CLEAR</button><button type="button" class="gh-primary" id="gh-submit" ${selected.length !== 3 || humanSubmitted || view.finished ? "disabled" : ""}>SUBMIT SEQUENCE</button></div><p class="gh-muted" style="margin-top:12px">${humanSubmitted ? "Your sequence is locked for this gate. The crew's decision is recorded above." : "You can discuss for as long as you like. Nothing advances until you submit."}</p></section></section><aside class="gh-sidebar"><section class="gh-panel"><div class="gh-panel-head"><h2>The crew</h2><span class="gh-mono">6 SEATS</span></div><p class="gh-muted">Question two crew members per operation. Their clue becomes public; compare it with what they and everyone else have said.</p><div class="gh-roster">${roster}</div><div class="gh-notice">${view.interrogationsRemaining} QUESTIONS REMAINING</div></section><section class="gh-panel"><div class="gh-panel-head"><h2>Private message</h2><span class="gh-mono">ONE RECIPIENT</span></div><form id="gh-private-form"><label class="gh-label" for="gh-target">SEND TO</label><select class="gh-select" id="gh-target"><option value="">Choose a crew member</option>${session.seats.filter(person => person.id !== playerId).map(person => `<option value="${person.id}" ${privateTarget === person.id ? "selected" : ""}>${escapeHtml(person.avatar)} ${escapeHtml(person.name)}</option>`).join("")}</select><label class="gh-label" for="gh-private-text">PRIVATE MESSAGE</label><input class="gh-input" id="gh-private-text" maxlength="500" placeholder="Only they can read this…" required /><button class="gh-secondary" style="margin-top:9px" type="submit">SEND PRIVATELY</button></form></section></aside></div><p class="gh-footer">DEMO SCOPE: local solo session, scripted crew, no shared room or server persistence. No clocks, timers, scanning, or host intervention.</p></main>`;
  const chat = root!.querySelector<HTMLElement>("#gh-chat");
  if (chat) chat.scrollTop = chat.scrollHeight;
  root!.querySelector<HTMLFormElement>("#gh-chat-form")?.addEventListener("submit", event => {
    event.preventDefault();
    const input = root!.querySelector<HTMLInputElement>("#gh-chat-text")!;
    const text = input.value.trim();
    if (!text) return;
    try { applyGlasshouseAction(session!, { type: "public_message", playerId, text }); renderGame(); }
    catch (error) { renderGame(error instanceof Error ? error.message : "Message could not be sent."); }
  });
  root!.querySelector<HTMLFormElement>("#gh-private-form")?.addEventListener("submit", event => {
    event.preventDefault();
    const target = root!.querySelector<HTMLSelectElement>("#gh-target")!.value;
    const input = root!.querySelector<HTMLInputElement>("#gh-private-text")!;
    if (!target || !input.value.trim()) { renderGame("Choose a recipient and write a message."); return; }
    privateTarget = target;
    try { applyGlasshouseAction(session!, { type: "private_message", playerId, targetId: target, text: input.value.trim() }); renderGame("Private message sent."); }
    catch (error) { renderGame(error instanceof Error ? error.message : "Private message failed."); }
  });
  root!.querySelectorAll<HTMLButtonElement>("[data-interrogate]").forEach(button => button.addEventListener("click", () => {
    const targetId = button.dataset.interrogate;
    if (!targetId) return;
    try { applyGlasshouseAction(session!, { type: "interrogate", playerId, targetId }); renderGame(`You questioned ${seat(targetId)?.name ?? "the crew member"}. Their answer is on the public record.`); }
    catch (error) { renderGame(error instanceof Error ? error.message : "Question could not be asked."); }
  }));
  root!.querySelectorAll<HTMLButtonElement>("[data-symbol]").forEach(button => button.addEventListener("click", () => {
    if (selected.length >= 3) return;
    selected.push(button.dataset.symbol as GlasshouseSymbol);
    renderGame();
  }));
  root!.querySelector<HTMLButtonElement>("#gh-undo")?.addEventListener("click", () => { selected.pop(); renderGame(); });
  root!.querySelector<HTMLButtonElement>("#gh-clear")?.addEventListener("click", () => { selected = []; renderGame(); });
  root!.querySelector<HTMLButtonElement>("#gh-submit")?.addEventListener("click", () => {
    if (selected.length !== 3) return;
    try { applyGlasshouseAction(session!, { type: "submit_sequence", playerId, sequence: [...selected] }); selected = []; renderGame(); }
    catch (error) { renderGame(error instanceof Error ? error.message : "Sequence could not be submitted."); }
  });
  root!.querySelectorAll<HTMLButtonElement>("[data-offer]").forEach(button => button.addEventListener("click", () => {
    const botId = button.dataset.bot;
    if (!botId) return;
    try {
      applyGlasshouseAction(session!, { type: button.dataset.offer === "accept" ? "accept_double_agent" : "reject_double_agent", playerId, botId });
      renderGame(button.dataset.offer === "accept" ? "Pact accepted. Keep your side of the agreement." : "Offer rejected privately.");
    } catch (error) { renderGame(error instanceof Error ? error.message : "Offer could not be processed."); }
  }));
  root!.querySelector<HTMLButtonElement>("#gh-continue")?.addEventListener("click", () => {
    acknowledgedOperations = session!.operations.filter(operation => operation.resolved).length;
    renderGame();
  });
  root!.querySelector<HTMLButtonElement>("#gh-again")?.addEventListener("click", () => { session = null; acknowledgedOperations = 0; renderStart(); });
}
renderStart();
