import "./guilds.css";
import { requireSupabase } from "../lib/supabase";

type GuildDraft = {
  name: string;
  tagline: string;
  purpose: string;
  firstProject: string;
  visibility: "public" | "private";
  joinPolicy: "open" | "request";
};
type GuildRow = { id: string; name: string; slug: string; tagline: string; purpose: string; visibility: string; owner_id: string };
const DRAFT_KEY = "ua.guilds.draft.v1";
const emptyDraft = (): GuildDraft => ({ name: "", tagline: "", purpose: "", firstProject: "", visibility: "public", joinPolicy: "open" });
let draft: GuildDraft = loadDraft();
let step = 0;
let createdGuild: GuildRow | null = null;
let inviteUrl = "";
let guilds: GuildRow[] = [];
let myGuilds: GuildRow[] = [];
let pendingInviteToken = new URLSearchParams(window.location.search).get("guild_invite") || "";

function loadDraft(): GuildDraft {
  try { return { ...emptyDraft(), ...JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}") }; }
  catch { return emptyDraft(); }
}
function saveDraft(): void { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }
function esc(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c] || c));
}
function stepFields(): string {
  if (step === 0) return `
    <label>GUILD NAME<input name="name" maxlength="48" required value="${esc(draft.name)}" placeholder="What will people call it?"></label>
    <label>SHORT INTRODUCTION<input name="tagline" maxlength="120" required value="${esc(draft.tagline)}" placeholder="A clear invitation in one sentence"></label>`;
  if (step === 1) return `
    <label>SHARED PURPOSE<textarea name="purpose" rows="5" maxlength="1200" required placeholder="What brings this guild together? What does it hope to make possible?">${esc(draft.purpose)}</textarea></label>
    <p class="guild-hint">A guild is more than a label. Give people a reason to gather.</p>`;
  if (step === 2) return `
    <label>FIRST PROJECT <span>(OPTIONAL)</span><textarea name="firstProject" rows="4" maxlength="1000" placeholder="A first thing to make, explore, organize, or try together">${esc(draft.firstProject)}</textarea></label>
    <p class="guild-hint">A guild can begin with a shared purpose before it has a project.</p>`;
  return `
    <fieldset><legend>DISCOVERY</legend>
      <label class="guild-choice"><input type="radio" name="visibility" value="public" ${draft.visibility === "public" ? "checked" : ""}> <span><strong>Public</strong><small>Anyone can discover this guild.</small></span></label>
      <label class="guild-choice"><input type="radio" name="visibility" value="private" ${draft.visibility === "private" ? "checked" : ""}> <span><strong>Private</strong><small>Only people with an invitation can find it.</small></span></label>
    </fieldset>
    <fieldset><legend>JOINING</legend>
      <label class="guild-choice"><input type="radio" name="joinPolicy" value="open" ${draft.joinPolicy === "open" ? "checked" : ""}> <span><strong>Open door</strong><small>People can join directly.</small></span></label>
      <label class="guild-choice"><input type="radio" name="joinPolicy" value="request" ${draft.joinPolicy === "request" ? "checked" : ""}> <span><strong>Request to join</strong><small>People ask to join; a guild steward approves them.</small></span></label>
    </fieldset>`;
}
function review(): string {
  return `<div class="guild-review"><span class="guild-kicker">YOUR GUILD</span><h3>${esc(draft.name)}</h3><p>${esc(draft.tagline)}</p><div class="guild-review-block"><small>PURPOSE</small><p>${esc(draft.purpose)}</p></div>${draft.firstProject ? `<div class="guild-review-block"><small>FIRST PROJECT</small><p>${esc(draft.firstProject)}</p></div>` : ""}<div class="guild-review-meta">${draft.visibility.toUpperCase()} · ${draft.joinPolicy === "open" ? "OPEN JOINING" : "REQUEST TO JOIN"}</div></div>`;
}
function wizard(identityKind: string): string {
  if (createdGuild) return `
    <div class="guild-success"><span class="guild-kicker">GUILD CREATED</span><h2>${esc(createdGuild.name)}</h2><p>Your guild now has a place in Urban Alchemy. Invite the first people you want to build it with.</p>
      ${inviteUrl ? `<div class="guild-invite-result"><label for="guild-invite-url">INVITATION LINK</label><input id="guild-invite-url" readonly value="${esc(inviteUrl)}"><button type="button" data-guild-action="copy-invite">COPY INVITE LINK</button></div>` : `<button class="guild-primary" data-guild-action="make-invite">CREATE INVITE LINK</button>`}
      <button class="guild-secondary" data-guild-action="new-guild">START ANOTHER GUILD</button>
    </div>`;
  const titles = ["Identity", "Purpose", "First project", "Participation", "Review"];
  return `
    <div class="guild-wizard">
      <div class="guild-wizard-head"><div><span class="guild-kicker">GUILD / CREATE</span><h2>Give your people a place to gather.</h2><p>Start with a purpose. The rest can grow with the guild.</p></div><span class="guild-step-count">0${step + 1} / 05</span></div>
      <div class="guild-progress">${titles.map((t,i)=>`<span class="${i <= step ? "done" : ""}"></span>`).join("")}</div>
      <div class="guild-step-title"><span>STEP 0${step+1}</span><h3>${titles[step]}</h3></div>
      ${step === 4 ? review() : `<form id="guild-create-form" class="guild-form">${stepFields()}</form>`}
      <div class="guild-wizard-actions">
        ${step > 0 ? '<button class="guild-secondary" type="button" data-guild-action="back">BACK</button>' : '<span></span>'}
        ${step < 4 ? '<button class="guild-primary" type="button" data-guild-action="next">CONTINUE ↗</button>' : identityKind === "EMAIL-LINKED PLAYER" ? '<button class="guild-primary" type="button" data-guild-action="publish">PUBLISH GUILD ↗</button>' : '<button class="guild-primary" type="button" data-guild-action="signup">SIGN UP TO PUBLISH ↗</button>'}
      </div>
      <p class="guild-draft-note">DRAFT SAVED ON THIS DEVICE · ${identityKind === "EMAIL-LINKED PLAYER" ? "Ready to publish when you are." : "No account needed to prepare it. An email-linked account is required to publish."}</p>
    </div>`;
}
function guildCard(g: GuildRow): string {
  return `<article class="guild-card"><div class="guild-card-mark">⌘</div><div><h3>${esc(g.name)}</h3><p>${esc(g.tagline || g.purpose || "A guild in the making.")}</p><small>${g.visibility.toUpperCase()} GUILD</small></div></article>`;
}
export function renderGuildsTab(tab: string, identityKind: string): string {
  if (pendingInviteToken) return `
    <section class="workspace-content panel guilds-panel"><span class="guild-kicker">GUILD INVITATION</span><h2>Someone saved you a place.</h2><p class="workspace-lead">Accept this invitation to join the guild. You'll need an email-linked account to become a member.</p>
      ${identityKind === "EMAIL-LINKED PLAYER" ? '<button class="guild-primary" data-guild-action="accept-invite">ACCEPT INVITATION ↗</button>' : '<button class="guild-primary" data-guild-action="signup">SIGN UP TO ACCEPT ↗</button>'}
    </section>`;
  if (tab === "Create") return `<section class="workspace-content panel guilds-panel">${wizard(identityKind)}</section>`;
  if (tab === "My guilds") return `<section class="workspace-content panel guilds-panel"><span class="guild-kicker">GUILDS / YOUR MEMBERSHIPS</span><h2>Where you gather.</h2><p class="workspace-lead">Guilds you belong to will appear here.</p>${myGuilds.length ? myGuilds.map(guildCard).join("") : '<div class="guild-empty">You have not joined a guild yet.</div>'}<button class="guild-secondary" data-guild-action="refresh">REFRESH</button></section>`;
  return `<section class="workspace-content panel guilds-panel"><div class="guild-explore-head"><div><span class="guild-kicker">GUILDS / EXPLORE</span><h2>Find your people. Make something happen.</h2><p class="workspace-lead">Guilds are groups organized around a shared purpose, craft, interest, or undertaking.</p></div><button class="guild-primary" data-guild-action="create">CREATE A GUILD ↗</button></div>${guilds.length ? guilds.map(guildCard).join("") : '<div class="guild-empty">The directory is quiet for now. This is a good moment to start the first guild.</div>'}</section>`;
}
export async function loadGuildDirectory(): Promise<void> {
  try {
    const client = requireSupabase() as any;
    const { data: publicRows } = await client.from("guilds").select("id,name,slug,tagline,purpose,visibility,owner_id").eq("status","published").eq("visibility","public").order("created_at",{ascending:false}).limit(50);
    guilds = (publicRows || []) as GuildRow[];
    const { data: mine } = await client.from("guild_memberships").select("guild:guilds(id,name,slug,tagline,purpose,visibility,owner_id)").eq("status","active");
    myGuilds = (mine || []).map((row: any) => row.guild).filter(Boolean) as GuildRow[];
  } catch (error) { console.warn("Guild directory:", error); }
}
export function saveGuildDraftFromForm(form: HTMLFormElement): void {
  if (form.id === "guild-create-form") collectForm(form);
}
function collectForm(form: HTMLFormElement): void {
  const values = new FormData(form);
  for (const key of ["name","tagline","purpose","firstProject"] as const) {
    const value = values.get(key);
    if (value !== null) draft[key] = String(value).trim();
  }
  const visibility = values.get("visibility");
  const joinPolicy = values.get("joinPolicy");
  if (visibility === "public" || visibility === "private") draft.visibility = visibility;
  if (joinPolicy === "open" || joinPolicy === "request") draft.joinPolicy = joinPolicy;
  saveDraft();
}
async function publishGuild(): Promise<void> {
  const client = requireSupabase() as any;
  const { data: { user }, error: userError } = await client.auth.getUser();
  if (userError) throw userError;
  if (!user || user.is_anonymous || !user.email_confirmed_at) throw new Error("Verify an email-linked account before publishing a guild.");
  const slug = draft.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48);
  if (!slug) throw new Error("Choose a guild name containing letters or numbers.");
  const { data, error } = await client.from("guilds").insert({
    owner_id: user.id, name: draft.name, slug, tagline: draft.tagline, purpose: draft.purpose,
    first_project: draft.firstProject || null, visibility: draft.visibility, join_policy: draft.joinPolicy, status: "published"
  }).select("id,name,slug,tagline,purpose,visibility,owner_id").single();
  if (error) throw error;
  const { error: memberError } = await client.from("guild_memberships").insert({ guild_id: data.id, user_id: user.id, role: "founder", status: "active" });
  if (memberError) throw memberError;
  createdGuild = data as GuildRow;
  localStorage.removeItem(DRAFT_KEY);
  draft = emptyDraft();
}
async function makeInvite(): Promise<void> {
  if (!createdGuild) throw new Error("Create a guild first.");
  const client = requireSupabase() as any;
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const tokenHash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,"0")).join("");
  const { error } = await client.from("guild_invites").insert({ guild_id: createdGuild.id, created_by: (await client.auth.getUser()).data.user.id, token_hash: tokenHash });
  if (error) throw error;
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("guild_invite", token);
  inviteUrl = url.toString();
}
export async function handleGuildsSubmit(form: HTMLFormElement, identityKind: string): Promise<boolean> {
  if (form.id !== "guild-create-form") return false;
  collectForm(form);
  if (step === 0 && (!draft.name || !draft.tagline)) throw new Error("Give your guild a name and a short introduction.");
  if (step === 1 && !draft.purpose) throw new Error("Describe the guild's shared purpose.");
  return true;
}
export async function handleGuildsAction(action: string, identityKind: string, onChange: () => void): Promise<boolean> {
  if (!action) return false;
  if (action === "next") {
    const form = document.querySelector<HTMLFormElement>("#guild-create-form");
    if (form) {
      const values = new FormData(form);
      for (const key of ["name","tagline","purpose","firstProject"] as const) {
        const value = values.get(key);
        if (value !== null) draft[key] = String(value).trim();
      }
      const vis = values.get("visibility"); const join = values.get("joinPolicy");
      if (vis === "public" || vis === "private") draft.visibility = vis;
      if (join === "open" || join === "request") draft.joinPolicy = join;
    }
    saveDraft();
    if (step === 0 && (!draft.name || !draft.tagline)) throw new Error("Give your guild a name and a short introduction.");
    if (step === 1 && !draft.purpose) throw new Error("Describe the guild's shared purpose.");
    step = Math.min(4, step + 1); onChange(); return true;
  }
  if (action === "back") { const form = document.querySelector<HTMLFormElement>("#guild-create-form"); if (form) collectForm(form); step = Math.max(0, step - 1); onChange(); return true; }
  if (action === "create") { step = 0; createdGuild = null; inviteUrl = ""; onChangeTab("Create", onChange); return true; }
  if (action === "signup") { document.dispatchEvent(new CustomEvent("ua:signup-for-guild")); return true; }
  if (action === "publish") { await publishGuild(); onChange(); return true; }
  if (action === "make-invite") { await makeInvite(); onChange(); return true; }
  if (action === "copy-invite") {
    if (!inviteUrl) throw new Error("Create an invitation link first.");
    await navigator.clipboard.writeText(inviteUrl); return true;
  }
  if (action === "new-guild") { createdGuild = null; inviteUrl = ""; step = 0; onChangeTab("Create", onChange); return true; }
  if (action === "refresh") { await loadGuildDirectory(); onChange(); return true; }
  if (action === "accept-invite") {
    const client = requireSupabase() as any;
    const { data: { user } } = await client.auth.getUser();
    if (!user || user.is_anonymous || !user.email_confirmed_at) throw new Error("Verify an email-linked account before accepting an invitation.");
    const { data, error } = await client.rpc("ua_join_guild_by_invite", { p_token: pendingInviteToken });
    if (error) throw error;
    pendingInviteToken = "";
    const url = new URL(window.location.href); url.searchParams.delete("guild_invite"); history.replaceState({}, "", url);
    await loadGuildDirectory(); onChange();
    return true;
  }
  return false;
}
function onChangeTab(tab: string, onChange: () => void): void {
  window.dispatchEvent(new CustomEvent("ua:guild-tab", { detail: tab }));
  onChange();
}
export function hasPendingGuildInvite(): boolean { return Boolean(pendingInviteToken); }
export function guildDraftExists(): boolean { return Boolean(draft.name || draft.tagline || draft.purpose || draft.firstProject); }
