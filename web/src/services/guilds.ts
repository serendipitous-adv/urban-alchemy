import "./guilds.css";
import { requireSupabase } from "../lib/supabase";
import { renderPlayerActionTrigger } from "./playerActions";
import { renderLocationFields, normalizeLocation } from "./locations";
import { listGuildForums, setForumAccessMode, listForumTopics, listForumPosts, createForumTopic, replyToForumTopic, deleteForumTopic, deleteForumPost, getForumAuthorProfiles, type GuildForum, type ForumTopic, type ForumPost, type ForumAuthorProfile } from "./communications";

type GuildDraft = { name: string; tagline: string; purpose: string; firstProject: string; locationCity: string; locationState: string; visibility: "public" | "private"; joinPolicy: "open" | "request" };
type GuildRow = { id: string; name: string; slug: string; tagline: string; purpose: string; first_project?: string | null; visibility: string; join_policy?: string; owner_id: string; profile_image_path?: string | null; cover_image_path?: string | null; location_city?: string | null; location_state?: string | null };
type MemberRow = { id: string; user_id: string; role: string; status: string; profile?: { display_name?: string; handle?: string | null; avatar_path?: string | null } };
type InviteRow = { id: string; use_count: number; max_uses: number | null; expires_at: string | null; revoked_at: string | null; created_at: string };
const DRAFT_KEY = "ua.guilds.draft.v1";
const INVITE_LINKS_KEY = "ua.guilds.invite-links.v1";
function inviteLinkKey(guildId: string, inviteId: string): string { return `${guildId}:${inviteId}`; }
function rememberInviteLink(guildId: string, inviteId: string, url: string): void {
  try { const links = JSON.parse(localStorage.getItem(INVITE_LINKS_KEY) || "{}"); links[inviteLinkKey(guildId, inviteId)] = url; localStorage.setItem(INVITE_LINKS_KEY, JSON.stringify(links)); } catch { /* Clipboard still receives the link; local persistence is best-effort. */ }
}
function getRememberedInviteLink(guildId: string, inviteId: string): string {
  try { const links = JSON.parse(localStorage.getItem(INVITE_LINKS_KEY) || "{}"); return typeof links[inviteLinkKey(guildId, inviteId)] === "string" ? links[inviteLinkKey(guildId, inviteId)] : ""; } catch { return ""; }
}
const emptyDraft = (): GuildDraft => ({ name: "", tagline: "", purpose: "", firstProject: "", locationCity: "", locationState: "", visibility: "public", joinPolicy: "open" });
let draft: GuildDraft = loadDraft();
let step = 0;
let createdGuild: GuildRow | null = null;
let inviteUrl = "";
let guilds: GuildRow[] = [];
let previewGuildId = "";
let guildMembershipStatuses: Record<string, string> = {};
let myGuilds: GuildRow[] = [];
let selectedGuild: GuildRow | null = null;
let selectedGuildMembers: MemberRow[] = [];
let selectedGuildInvites: InviteRow[] = [];
let selectedGuildForums: GuildForum[] = [];
let guildForumTopics: ForumTopic[] = [];
let guildForumPosts: ForumPost[] = [];
let guildForumAuthorProfiles: Record<string, ForumAuthorProfile> = {};
let guildForumTopicId = "";
let currentUserId = "";
let guildSessionGeneration = 0;
let guildSection = "Overview";
let editingGuild = false;
let pendingInviteToken = new URLSearchParams(window.location.search).get("guild_invite") || "";

function loadDraft(): GuildDraft { try { return { ...emptyDraft(), ...JSON.parse(localStorage.getItem(DRAFT_KEY) || "{}") }; } catch { return emptyDraft(); } }
function saveDraft(): void { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); }
function esc(value: string): string { return String(value || "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c] || c)); }
function publicImage(path?: string | null): string { if (!path) return ""; const { data } = requireSupabase().storage.from("guild-assets").getPublicUrl(path); return data.publicUrl; }
function forumAuthorLabel(authorId: string): string { const profile = guildForumAuthorProfiles[authorId]; return profile?.handle ? "@" + profile.handle : profile?.display_name || "Player"; }
function stepFields(): string {
  if (step === 0) return `<label>GUILD NAME<input name="name" maxlength="48" required value="${esc(draft.name)}" placeholder="What will people call it?"></label><label>SHORT INTRODUCTION<input name="tagline" maxlength="120" required value="${esc(draft.tagline)}" placeholder="A clear invitation in one sentence"></label>`;
  if (step === 1) return `<label>SHARED PURPOSE<textarea name="purpose" rows="5" maxlength="1200" required placeholder="What brings this guild together? What does it hope to make possible?">${esc(draft.purpose)}</textarea></label><p class="guild-hint">A guild is more than a label. Give people a reason to gather.</p>`;
  if (step === 2) return `<label>FIRST PROJECT <span>(OPTIONAL)</span><textarea name="firstProject" rows="4" maxlength="1000" placeholder="A first thing to make, explore, organize, or try together">${esc(draft.firstProject)}</textarea></label><p class="guild-hint">A guild can begin with a shared purpose before it has a project.</p><div class="guild-location-field"><span class="guild-kicker">LOCATION / OPTIONAL</span>${renderLocationFields("guild-create",draft.locationCity,draft.locationState)}</div>`;
  return `<fieldset><legend>DISCOVERY</legend><label class="guild-choice"><input type="radio" name="visibility" value="public" ${draft.visibility === "public" ? "checked" : ""}> <span><strong>Public</strong><small>Anyone can discover this guild.</small></span></label><label class="guild-choice"><input type="radio" name="visibility" value="private" ${draft.visibility === "private" ? "checked" : ""}> <span><strong>Private</strong><small>Only people with an invitation can find it.</small></span></label></fieldset><fieldset><legend>JOINING</legend><label class="guild-choice"><input type="radio" name="joinPolicy" value="open" ${draft.joinPolicy === "open" ? "checked" : ""}> <span><strong>Open door</strong><small>People can join directly.</small></span></label><label class="guild-choice"><input type="radio" name="joinPolicy" value="request" ${draft.joinPolicy === "request" ? "checked" : ""}> <span><strong>Request to join</strong><small>People ask to join; a steward approves them.</small></span></label></fieldset>`;
}
function review(): string { return `<div class="guild-review"><span class="guild-kicker">YOUR GUILD</span><h3>${esc(draft.name)}</h3><p>${esc(draft.tagline)}</p><div class="guild-review-block"><small>PURPOSE</small><p>${esc(draft.purpose)}</p></div>${draft.firstProject ? `<div class="guild-review-block"><small>FIRST PROJECT</small><p>${esc(draft.firstProject)}</p></div>` : ""}${draft.locationCity&&draft.locationState?`<div class="guild-review-block"><small>LOCATION</small><p>${esc(draft.locationCity)}, ${esc(draft.locationState)}</p></div>`:""}<div class="guild-review-meta">${draft.visibility.toUpperCase()} · ${draft.joinPolicy === "open" ? "OPEN JOINING" : "REQUEST TO JOIN"}</div></div>`; }
function wizard(identityKind: string): string {
  if (createdGuild) return `<div class="guild-success"><span class="guild-kicker">GUILD CREATED</span><h2>${esc(createdGuild.name)}</h2><p>Your guild now has a place in Urban Alchemy. Invite the first people you want to build it with.</p>${inviteUrl ? `<div class="guild-invite-result"><label>INVITATION LINK</label><input readonly value="${esc(inviteUrl)}"><button data-guild-action="copy-invite">COPY INVITE LINK</button></div>` : '<button class="guild-primary" data-guild-action="make-invite">CREATE INVITE LINK</button>'}<button class="guild-secondary" data-guild-id="${createdGuild.id}">ENTER YOUR GUILD ↗</button><button class="guild-secondary" data-guild-action="new-guild">START ANOTHER GUILD</button></div>`;
  const titles = ["Identity", "Purpose", "First project", "Participation", "Review"];
  return `<div class="guild-wizard"><div class="guild-wizard-head"><div><span class="guild-kicker">GUILD / CREATE</span><h2>Give your people a place to gather.</h2><p>Start with a purpose. The rest can grow with the guild.</p></div><span class="guild-step-count">0${step + 1} / 05</span></div><div class="guild-progress">${titles.map((t,i)=>`<span class="${i <= step ? "done" : ""}"></span>`).join("")}</div><div class="guild-step-title"><span>STEP 0${step+1}</span><h3>${titles[step]}</h3></div>${step === 4 ? review() : `<form id="guild-create-form" class="guild-form">${stepFields()}</form>`}<div class="guild-wizard-actions">${step > 0 ? '<button class="guild-secondary" type="button" data-guild-action="back">BACK</button>' : '<span></span>'}${step < 4 ? '<button class="guild-primary" type="button" data-guild-action="next">CONTINUE ↗</button>' : identityKind === "EMAIL-LINKED PLAYER" ? '<button class="guild-primary" type="button" data-guild-action="publish">PUBLISH GUILD ↗</button>' : '<button class="guild-primary" type="button" data-guild-action="signup">SIGN UP TO PUBLISH ↗</button>'}</div><p class="guild-draft-note">DRAFT SAVED ON THIS DEVICE · ${identityKind === "EMAIL-LINKED PLAYER" ? "Ready to publish when you are." : "No account needed to prepare it. An email-linked account is required to publish."}</p></div>`;
}
function guildCard(g: GuildRow, relationship: "created" | "member" | "explore" = "explore"): string {
  const img = publicImage(g.profile_image_path);
  const cover = publicImage(g.cover_image_path);
  const coverStyle = cover ? ` style="background-image:linear-gradient(180deg,rgba(5,13,9,.02) 10%,rgba(5,13,9,.72) 100%),url('${esc(cover)}')"` : "";
  return `<button class="guild-card guild-card-button guild-explore-card" data-guild-id="${g.id}">
    <span class="guild-explore-cover${cover ? " has-cover" : ""}"${coverStyle}><span class="guild-explore-cover-label">GUILD / ${g.visibility.toUpperCase()}</span></span>
    <span class="guild-explore-content"><span class="guild-explore-avatar">${img ? `<img src="${esc(img)}" alt="">` : "⌘"}</span><span class="guild-card-copy"><strong>${esc(g.name)}</strong>${relationship !== "explore" ? `<span class="guild-card-role guild-card-role-${relationship}">${relationship === "created" ? "CREATED BY YOU" : "MEMBER"}</span>` : ""}<span>${esc(g.tagline || g.purpose || "A guild in the making.")}</span>${g.location_city&&g.location_state?`<small class="guild-card-location">⌖ ${esc(g.location_city)}, ${esc(g.location_state)}</small>`:""}<small>ENTER GUILD HOME ↗</small></span></span>
  </button>`;
}
function guildHome(identityKind: string): string {
  if (!selectedGuild) return "";
  const g = selectedGuild, owner = currentUserId === g.owner_id, cover = publicImage(g.cover_image_path), avatar = publicImage(g.profile_image_path);
  const membership = guildMembershipStatuses[g.id] || (owner ? "active" : "");
  const joinPanel = membership === "active" ? "" : membership === "requested"
    ? `<div class="guild-join-panel guild-join-pending"><span><strong>REQUEST PENDING</strong><small>Your request to join is awaiting a steward.</small></span></div>`
    : `<div class="guild-join-panel"><span><strong>BE PART OF THIS GUILD</strong><small>${g.join_policy === "request" ? "Send a request to join this gathering." : "Join this gathering and take part."}</small></span><button class="guild-primary guild-home-join" data-guild-home-join="${g.id}">${identityKind === "EMAIL-LINKED PLAYER" ? (g.join_policy === "request" ? "REQUEST TO JOIN ↗" : "JOIN GUILD ↗") : "SIGN UP TO JOIN ↗"}</button></div>`;
  const nav = ["Overview", "Projects", "People", "Communications", ...(owner ? ["Stewardship"] : [])];
  const hero = `<div class="guild-home-cover" ${cover ? `style="background-image:linear-gradient(90deg,rgba(5,15,11,.72),rgba(5,15,11,.15)),url('${esc(cover)}')"` : ""}><div class="guild-home-identity"><div class="guild-home-avatar">${avatar ? `<img src="${esc(avatar)}" alt="">` : "⌘"}</div><div><span class="guild-kicker">A GUILD IN URBAN ALCHEMY</span><h2>${esc(g.name)}</h2><p>${esc(g.tagline)}</p>${g.location_city&&g.location_state?`<span class="guild-home-location">⌖ ${esc(g.location_city)}, ${esc(g.location_state)}</span>`:""}</div></div></div>`;
  let body = "";
  if (guildSection === "Overview") body = `<div class="guild-home-columns"><article class="guild-home-card guild-home-purpose"><span class="guild-kicker">WHY WE GATHER</span><h3>Our purpose</h3><p>${esc(g.purpose)}</p></article><article class="guild-home-card"><span class="guild-kicker">AT THE WORKBENCH</span><h3>First project</h3><p>${esc(g.first_project || "No project has been named yet. A shared undertaking can take shape here.")}</p></article><article class="guild-home-card"><span class="guild-kicker">THE PEOPLE</span><h3>${selectedGuildMembers.filter(m=>m.status==="active").length} members</h3><p>${selectedGuildMembers.slice(0,4).map(m=>renderPlayerActionTrigger(m.user_id, m.profile?.display_name || "Player", m.profile?.handle)).join(" · ") || "The first gathering is just beginning."}</p><button class="guild-inline-action" data-guild-section="People">MEET THE PEOPLE ↗</button></article></div>`;
  if (guildSection === "Projects") body = `<div class="guild-home-card"><span class="guild-kicker">SHARED WORK</span><h3>First project</h3><p>${esc(g.first_project || "This Guild has not named a first project yet.")}</p><p class="guild-hint">Projects will become shared platform resources. This home currently shows the Guild's introductory project note.</p></div>`;
  if (guildSection === "People") body = `<div class="guild-home-card"><span class="guild-kicker">THE GATHERING</span><h3>${selectedGuildMembers.length} members</h3>${selectedGuildMembers.map(m=>`<div class="guild-person-row"><span><strong>${renderPlayerActionTrigger(m.user_id, m.profile?.display_name || "Player", m.profile?.handle, m.profile?.avatar_path)}</strong><small>${m.role === "founder" ? "FOUNDER" : esc(m.role.toUpperCase())} · ACTIVE</small></span></div>`).join("") || "<p>No visible members yet.</p>"}</div>`;
  if (guildSection === "Communications") {
    const forum = selectedGuildForums.find(item => item.is_primary)?.forum ?? selectedGuildForums[0]?.forum;
    const topic = guildForumTopics.find(item => item.id === guildForumTopicId);
    const discussion = topic
      ? `<div class="guild-forum-thread conversation-thread"><div class="conversation-thread-heading"><div><span class="guild-kicker">GUILD DISCUSSION</span><h3>${esc(topic.title)}</h3><p>${guildForumPosts.length} ${guildForumPosts.length === 1 ? "contribution" : "contributions"}</p></div><button class="conversation-back" data-guild-topic-back>← ALL DISCUSSIONS</button></div><div class="conversation-history" aria-label="Discussion posts">${guildForumPosts.map((post,i)=>`<article class="conversation-post forum-message" data-forum-post="${post.id}" data-post-topic="${post.topic_id}" data-post-can-edit="${currentUserId === post.author_id}"><div class="conversation-post-meta"><span>${renderPlayerActionTrigger(post.author_id, guildForumAuthorProfiles[post.author_id]?.display_name || "Player", guildForumAuthorProfiles[post.author_id]?.handle, guildForumAuthorProfiles[post.author_id]?.avatar_path)}</span><small>${new Date(post.created_at).toLocaleString()}${post.edited_at ? " · EDITED" : ""}</small></div><p>${esc(post.body)}</p></article>`).join("") || '<div class="guild-empty">The conversation is ready for its first contribution.</div>'}</div>${identityKind === "EMAIL-LINKED PLAYER" && topic.status === "open" ? `<form id="guild-forum-reply-form" class="conversation-composer"><label for="guild-forum-reply">YOUR REPLY</label><textarea id="guild-forum-reply" name="body" rows="3" maxlength="10000" required placeholder="Add a thought, answer, or useful next step…"></textarea><div class="conversation-compose-footer"><small>Keep the conversation moving.</small><button class="guild-primary" type="submit">POST REPLY ↗</button></div></form>` : '<p class="guild-hint conversation-locked">This discussion is closed or your account cannot reply.</p>'}</div>`
      : `<div class="conversation-browser"><div class="conversation-list-panel"><div class="conversation-panel-heading"><span class="guild-kicker">OPEN DISCUSSIONS</span><span>${guildForumTopics.length} TOPICS</span></div><div class="guild-forum-topic-list">${guildForumTopics.map(item=>`<button class="conversation-topic guild-forum-topic" data-guild-topic="${item.id}" data-guild-can-delete="${currentUserId === item.author_id || owner}" aria-label="Open discussion ${esc(item.title)}"><span class="conversation-topic-mark">◇</span><span class="guild-card-copy"><strong>${esc(item.title)}</strong><small>${item.status.toUpperCase()} · UPDATED ${new Date(item.last_activity_at).toLocaleString()}</small></span><span class="conversation-topic-arrow">›</span></button>`).join("") || '<div class="guild-empty">No discussions yet. Start the first one.</div>'}</div></div><aside class="conversation-compose-panel"><span class="guild-kicker">ADD TO THE CONVERSATION</span><h4>Start a discussion</h4><p>Share a question, idea, or proposal. Give people enough context to respond.</p>${identityKind === "EMAIL-LINKED PLAYER" ? `<form id="guild-forum-topic-form" class="conversation-composer"><label for="guild-forum-topic-title">DISCUSSION TITLE</label><input id="guild-forum-topic-title" name="title" maxlength="140" required placeholder="What would you like to discuss?"><label for="guild-forum-topic-body">OPENING THOUGHT</label><textarea id="guild-forum-topic-body" name="body" rows="5" maxlength="10000" required placeholder="Set the scene. What should people know?"></textarea><button class="guild-primary" type="submit">PUBLISH DISCUSSION ↗</button></form>` : '<p class="guild-hint">An email-linked player account is required to start a discussion.</p>'}</aside></div>`;
    body = forum
      ? `<div class="guild-home-card guild-forum-home"><div class="guild-forum-heading"><div><span class="guild-kicker">THE GUILD FORUM</span><h3>${esc(forum.name)}</h3><p>${esc(forum.description || "A persistent place for questions, ideas, proposals and ongoing discussion.")}</p></div><span class="guild-forum-access">${forum.access_mode === "public" ? "PUBLIC" : "MEMBERS"}</span></div>${discussion}${owner ? `<form id="guild-forum-access-form" class="guild-form conversation-access-form"><label>WHO CAN READ THIS FORUM<select name="accessMode"><option value="public" ${forum.access_mode === "public" ? "selected" : ""}>Public · anyone can read</option><option value="guild_members" ${forum.access_mode === "guild_members" ? "selected" : ""}>Guild members only</option></select></label><button class="guild-secondary" type="submit">SAVE ACCESS</button></form>` : ""}</div>`
      : `<div class="guild-home-card"><span class="guild-kicker">THE GUILD FORUM</span><h3>Forum not available</h3><p>The Guild forum has not been connected yet. Refresh the Guild after the Communications migration has been applied.</p></div>`;
  }
  if (guildSection === "Stewardship") body = owner ? `<div class="guild-steward-grid"><div class="guild-home-card"><span class="guild-kicker">GUILD IDENTITY</span><h3>Shape this home</h3>${editingGuild ? `<form id="guild-edit-form" class="guild-form"><label>GUILD NAME<input name="name" maxlength="48" required value="${esc(g.name)}"></label><label>SHORT INTRODUCTION<input name="tagline" maxlength="120" required value="${esc(g.tagline)}"></label><label>PURPOSE<textarea name="purpose" rows="5" maxlength="1200" required>${esc(g.purpose)}</textarea></label><label>FIRST PROJECT<textarea name="firstProject" rows="4" maxlength="1000">${esc(g.first_project || "")}</textarea></label><div class="guild-location-field"><span class="guild-kicker">LOCATION / OPTIONAL</span>${renderLocationFields("guild-edit",g.location_city||"",g.location_state||"")}</div><label>DISCOVERY<select name="visibility"><option value="public" ${g.visibility==="public"?"selected":""}>Public</option><option value="private" ${g.visibility==="private"?"selected":""}>Private</option></select></label><label>JOINING<select name="joinPolicy"><option value="open" ${g.join_policy==="open"?"selected":""}>Open</option><option value="request" ${g.join_policy==="request"?"selected":""}>Request to join</option></select></label><button class="guild-primary" type="submit">SAVE DETAILS</button><button class="guild-secondary" type="button" data-guild-action="cancel-edit">CANCEL</button></form>` : `<p>Edit the Guild's public identity and participation settings.</p><button class="guild-primary" data-guild-action="edit-guild">EDIT GUILD DETAILS</button>`}</div><div class="guild-home-card"><span class="guild-kicker">IMAGES</span><h3>Make it feel like home</h3><p>Profile image and cover image · JPG, PNG or WebP · up to 5 MB.</p><div class="guild-image-actions"><label class="guild-upload">UPLOAD PROFILE IMAGE<input type="file" accept="image/jpeg,image/png,image/webp" data-guild-upload="profile"></label><label class="guild-upload">UPLOAD COVER IMAGE<input type="file" accept="image/jpeg,image/png,image/webp" data-guild-upload="cover"></label></div></div><div class="guild-home-card"><span class="guild-kicker">INVITATIONS</span><h3>Bring someone in</h3><p>Original invitation URLs cannot be recovered because only secure token hashes are stored. Create a fresh link whenever you need one.</p><button class="guild-primary" data-guild-action="create-managed-invite">CREATE NEW INVITE LINK</button>${selectedGuildInvites.map(inv=>`<div class="guild-invite-row"><span><strong>${new Date(inv.created_at).toLocaleDateString()}</strong><small>${inv.revoked_at ? "REVOKED" : inv.expires_at && new Date(inv.expires_at)<new Date() ? "EXPIRED" : "ACTIVE"} · ${inv.use_count} uses${inv.max_uses ? " / "+inv.max_uses : ""}</small></span>${!inv.revoked_at ? `<div class="guild-invite-actions"><button class="guild-invite-copy" data-guild-action="copy-managed-invite" data-invite-id="${inv.id}" ${getRememberedInviteLink(g.id, inv.id) ? "" : 'disabled title="This older link cannot be recovered. Create a new invite link to copy it."'}>COPY LINK</button><button data-guild-action="revoke-invite" data-invite-id="${inv.id}">REVOKE</button></div>` : ""}</div>`).join("")}</div></div>` : '<p>Stewardship controls are available to the Guild owner.</p>';
  return `<section class="guild-home"><button class="guild-back" data-guild-action="back-directory">← ALL GUILDS</button>${hero}${joinPanel}<div class="guild-home-nav">${nav.map(n=>`<button class="${guildSection===n?"active":""}" data-guild-section="${n}">${n}</button>`).join("")}</div><div class="guild-home-content">${body}</div></section>`;
}

export function showGuildPreview(id: string): void { previewGuildId = id; }
export function closeGuildPreview(): void { previewGuildId = ""; }
export function clearSelectedGuild(): void {
  selectedGuild = null;
  selectedGuildMembers = [];
  selectedGuildInvites = [];
  selectedGuildForums = [];
  guildForumTopics = [];
  guildForumPosts = [];
  guildForumAuthorProfiles = {};
  guildForumTopicId = "";
  guildSection = "Overview";
  editingGuild = false;
}

export function resetGuildPlayerState(): void {
  guildSessionGeneration++;
  currentUserId = "";
  myGuilds = [];
  guildMembershipStatuses = {};
  previewGuildId = "";
  createdGuild = null;
  inviteUrl = "";
  step = 0;
  clearSelectedGuild();
}
export function renderGuildPreview(identityKind: string): string {
  const g = [...guilds, ...myGuilds].find(item => item.id === previewGuildId);
  if (!g) return "";
  const img = publicImage(g.profile_image_path);
  const membership = guildMembershipStatuses[g.id] || "";
  const joinLabel = membership === "active" ? "ALREADY A MEMBER" : membership === "requested" ? "REQUEST SENT" : identityKind !== "EMAIL-LINKED PLAYER" ? "SIGN UP TO JOIN" : g.join_policy === "request" ? "REQUEST TO JOIN" : "JOIN GUILD";
  const joinDisabled = membership === "active" || membership === "requested";
  return `<div class="guild-preview-backdrop" data-guild-preview-backdrop><section class="guild-preview-tile" role="dialog" aria-modal="true" aria-label="Guild preview">
    <button class="guild-preview-close" data-guild-preview-close aria-label="Close preview">×</button>
    <div class="guild-preview-identity"><div class="guild-card-mark">${img ? `<img src="${esc(img)}" alt="">` : "⌘"}</div><div><span class="guild-kicker">GUILD PREVIEW</span><h3>${esc(g.name)}</h3><p>${esc(g.tagline || "A gathering in Urban Alchemy")}</p></div></div>
    <p class="guild-preview-purpose">${esc(g.purpose || "This Guild is taking shape.")}</p>
    ${g.first_project ? `<div class="guild-preview-project"><span class="guild-kicker">FIRST PROJECT</span><p>${esc(g.first_project)}</p></div>` : ""}
    <div class="guild-preview-meta"><span>${g.visibility.toUpperCase()} GUILD</span><span>${g.join_policy === "open" ? "OPEN TO JOIN" : "REQUEST TO JOIN"}</span></div>
    <div class="guild-preview-actions"><button class="guild-primary guild-preview-join" data-guild-preview-join="${g.id}" ${joinDisabled ? "disabled" : ""}>${joinLabel}</button><button class="guild-secondary guild-preview-enter" data-guild-preview-open="${g.id}">VIEW GUILD ↗</button></div>
  </section></div>`;
}

export function renderGuildsTab(tab: string, identityKind: string): string {
  if (pendingInviteToken) return `<section class="workspace-content panel guilds-panel"><span class="guild-kicker">GUILD INVITATION</span><h2>Someone saved you a place.</h2><p class="workspace-lead">Accept this invitation to join the Guild. You'll need an email-linked account to become a member.</p>${identityKind === "EMAIL-LINKED PLAYER" ? '<button class="guild-primary" data-guild-action="accept-invite">ACCEPT INVITATION ↗</button>' : '<button class="guild-primary" data-guild-action="signup">SIGN UP TO ACCEPT ↗</button>'}</section>`;
  if (selectedGuild) return `<section class="workspace-content panel guilds-panel">${guildHome(identityKind)}</section>`;
  if (tab === "Create") return `<section class="workspace-content panel guilds-panel"><div class="guild-create-separator"><button class="guild-create-tile" data-guild-action="create"><span class="guild-create-icon">＋</span><span><strong>CREATE A GUILD</strong><small>Start a new gathering</small></span><span class="guild-create-arrow">↗</span></button></div>${wizard(identityKind)}</section>`;
  if (tab === "My guilds") return `<section class="workspace-content panel guilds-panel"><span class="guild-kicker">GUILDS / YOUR MEMBERSHIPS</span><h2>Where you gather.</h2><p class="workspace-lead">Guilds you belong to will appear here.</p>${myGuilds.length ? myGuilds.map(g => guildCard(g, g.owner_id === currentUserId ? "created" : "member")).join("") : '<div class="guild-empty">You have not joined a Guild yet.</div>'}<button class="guild-secondary" data-guild-action="refresh">REFRESH</button>${renderGuildPreview(identityKind)}</section>`;
  return `<section class="workspace-content panel guilds-panel"><div class="guild-explore-head"><div><span class="guild-kicker">GUILDS / EXPLORE</span><h2>Find your people. Make something happen.</h2><p class="workspace-lead">Guilds are groups organized around a shared purpose, craft, interest, or undertaking.</p></div></div>${guilds.length ? `<div class="guild-explore-grid">${guilds.map(g => guildCard(g)).join("")}</div>` : '<div class="guild-empty"><strong>Nothing new to see here.</strong><p>You\'ve explored all the Guilds available to you. Check back later as new Guilds appear.</p></div>'}${renderGuildPreview(identityKind)}</section>`;
}
export async function loadGuildDirectory(): Promise<void> {
  const generation = guildSessionGeneration;
  try {
    const client = requireSupabase() as any;
    const { data: auth } = await client.auth.getUser();
    const nextCurrentUserId = auth.user?.id || "";
    const fields = "id,name,slug,tagline,purpose,first_project,visibility,join_policy,owner_id,profile_image_path,cover_image_path,location_city,location_state";
    const { data: publicRows } = await client.from("guilds").select(fields).eq("status","published").eq("visibility","public").order("created_at",{ascending:false}).limit(50);
    const publicGuilds = (publicRows || []) as GuildRow[];
    let nextMyGuilds: GuildRow[] = [];
    if (nextCurrentUserId) {
      const { data: mine } = await client.from("guild_memberships").select("guild:guilds("+fields+")").eq("user_id", nextCurrentUserId).eq("status","active");
      const uniqueGuilds = new Map<string, GuildRow>();
      for (const row of (mine || []) as any[]) {
        const guild = row.guild as GuildRow | null;
        if (guild?.id && !uniqueGuilds.has(guild.id)) uniqueGuilds.set(guild.id, guild);
      }
      nextMyGuilds = [...uniqueGuilds.values()];
    }
    let nextMembershipStatuses: Record<string, string> = {};
    if (nextCurrentUserId) {
      const { data: memberships } = await client.from("guild_memberships").select("guild_id,status").eq("user_id",nextCurrentUserId);
      nextMembershipStatuses = Object.fromEntries((memberships || []).map((item:any)=>[item.guild_id,item.status]));
    }
    if (generation !== guildSessionGeneration) return;
    currentUserId = nextCurrentUserId;
    myGuilds = nextMyGuilds;
    guildMembershipStatuses = nextMembershipStatuses;
    // Explore is a discovery list, not a second copy of My Guilds. Filter here
    // in the directory data layer so active memberships never reach the cards.
    guilds = publicGuilds.filter(guild => guildMembershipStatuses[guild.id] !== "active");
  } catch (error) { if (generation === guildSessionGeneration) console.warn("Guild directory:", error); }
}
export async function openGuild(id: string): Promise<void> {
  const generation = guildSessionGeneration;
  const requestedUserId = currentUserId;
  const client = requireSupabase() as any;
  const { data, error } = await client.from("guilds").select("id,name,slug,tagline,purpose,first_project,visibility,join_policy,owner_id,profile_image_path,cover_image_path,location_city,location_state").eq("id",id).single();
  if (error) throw error;
  if (generation !== guildSessionGeneration) return;
  let nextForums: GuildForum[] = [];
  try { nextForums = await listGuildForums(id); }
  catch (error) { console.warn("Guild Communications forums:", error); }
  const { data: memberships, error: membershipError } = await client.rpc("ua_list_public_guild_members", { p_guild_id: id });
  if (membershipError) throw membershipError;
  const nextMembers = (memberships || []).map((m:any)=>({
    id: m.user_id,
    user_id: m.user_id,
    role: m.role,
    status: m.status,
    profile: { display_name: m.display_name, handle: m.handle, avatar_path: m.avatar_path }
  }));
  let nextInvites: InviteRow[] = [];
  if (requestedUserId && requestedUserId === (data as GuildRow).owner_id) {
    const { data: invites } = await client.from("guild_invites").select("id,use_count,max_uses,expires_at,revoked_at,created_at").eq("guild_id",id).order("created_at",{ascending:false});
    nextInvites = (invites || []) as InviteRow[];
  }
  if (generation !== guildSessionGeneration || requestedUserId !== currentUserId) return;
  selectedGuild = data as GuildRow;
  guildSection = "Overview";
  editingGuild = false;
  guildForumTopics = [];
  guildForumPosts = [];
  guildForumTopicId = "";
  selectedGuildForums = nextForums;
  selectedGuildMembers = nextMembers;
  selectedGuildInvites = nextInvites;
}
export function saveGuildDraftFromForm(form: HTMLFormElement): void { if (form.id === "guild-create-form") collectForm(form); }
function collectForm(form: HTMLFormElement): void {
  const values = new FormData(form);
  for (const key of ["name","tagline","purpose","firstProject"] as const) { const value=values.get(key); if(value!==null) draft[key]=String(value).trim(); }
  if(values.has("locationCity")||values.has("locationState")){
    draft.locationCity=String(values.get("locationCity")||"").trim(); draft.locationState=String(values.get("locationState")||"").trim();
    normalizeLocation(draft.locationCity,draft.locationState);
  }
  const visibility=values.get("visibility"), joinPolicy=values.get("joinPolicy");
  if(visibility==="public"||visibility==="private") draft.visibility=visibility;
  if(joinPolicy==="open"||joinPolicy==="request") draft.joinPolicy=joinPolicy;
  saveDraft();
}
async function publishGuild(): Promise<void> {
  const client=requireSupabase() as any; const {data:{user},error:userError}=await client.auth.getUser();
  if(userError) throw userError; if(!user||user.is_anonymous||!user.email_confirmed_at) throw new Error("Verify an email-linked account before publishing a Guild.");
  const slug=draft.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,48);
  if(!slug) throw new Error("Choose a Guild name containing letters or numbers.");
  const {data,error}=await client.from("guilds").insert({owner_id:user.id,name:draft.name,slug,tagline:draft.tagline,purpose:draft.purpose,first_project:draft.firstProject||null,visibility:draft.visibility,join_policy:draft.joinPolicy,location_city:normalizeLocation(draft.locationCity,draft.locationState).city,location_state:normalizeLocation(draft.locationCity,draft.locationState).state,status:"published"}).select("id,name,slug,tagline,purpose,visibility,owner_id").single();
  if(error) throw error;
  const {error:memberError}=await client.from("guild_memberships").insert({guild_id:data.id,user_id:user.id,role:"founder",status:"active"});
  if(memberError) throw memberError; createdGuild=data as GuildRow; localStorage.removeItem(DRAFT_KEY); draft=emptyDraft();
  await loadGuildDirectory();
}
async function makeInvite(guildId: string): Promise<{ id: string; url: string }> {
  const client=requireSupabase() as any; const {data:{user}}=await client.auth.getUser();
  if(!user||user.is_anonymous||!user.email_confirmed_at) throw new Error("A verified player account is required.");
  const bytes=crypto.getRandomValues(new Uint8Array(24)); const token=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token));
  const tokenHash=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  const {data,error}=await client.from("guild_invites").insert({guild_id:guildId,created_by:user.id,token_hash:tokenHash}).select("id").single();
  if(error) throw error;
  const url=new URL(window.location.href); url.search=""; url.hash=""; url.searchParams.set("guild_invite",token); return { id: data.id as string, url: url.toString() };
}
export async function handleGuildImageUpload(file: File, slot: "profile"|"cover"): Promise<void> {
  if(!selectedGuild||currentUserId!==selectedGuild.owner_id) throw new Error("Only the Guild owner can change its images.");
  if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024) throw new Error("Choose a JPG, PNG or WebP image under 5 MB.");
  const client=requireSupabase() as any; const ext=file.type==="image/png"?"png":file.type==="image/webp"?"webp":"jpg";
  const path=`${selectedGuild.id}/${currentUserId}/${slot}-${Date.now()}.${ext}`;
  const {error:uploadError}=await client.storage.from("guild-assets").upload(path,file,{contentType:file.type,upsert:false});
  if(uploadError) throw uploadError;
  const column=slot==="profile"?"profile_image_path":"cover_image_path";
  const {error}=await client.from("guilds").update({[column]:path}).eq("id",selectedGuild.id);
  if(error) throw error;
  selectedGuild={...selectedGuild,[column]:path};
}
export async function handleGuildsSubmit(form: HTMLFormElement, identityKind: string): Promise<boolean> {
  if(form.id==="guild-create-form"){collectForm(form);if(step===0&&(!draft.name||!draft.tagline))throw new Error("Give your Guild a name and a short introduction.");if(step===1&&!draft.purpose)throw new Error("Describe the Guild's shared purpose.");return true;}
  if(form.id==="guild-forum-topic-form"){ const forum=selectedGuildForums.find(item=>item.is_primary)?.forum ?? selectedGuildForums[0]?.forum; if(!forum) throw new Error("Guild forum unavailable."); const values=new FormData(form); const id=await createForumTopic(forum.id,String(values.get("title")||""),String(values.get("body")||"")); guildForumTopics=await listForumTopics(forum.id); await openGuildForumTopic(id); return true; }
  if(form.id==="guild-forum-reply-form"){ if(!guildForumTopicId) throw new Error("Open a discussion first."); const values=new FormData(form); await replyToForumTopic(guildForumTopicId,String(values.get("body")||"")); guildForumPosts=await listForumPosts(guildForumTopicId); const forum=selectedGuildForums.find(item=>item.is_primary)?.forum ?? selectedGuildForums[0]?.forum; if(forum) guildForumTopics=await listForumTopics(forum.id); return true; }
  if(form.id==="guild-forum-access-form"){
    if(!selectedGuild || currentUserId!==selectedGuild.owner_id) throw new Error("Only the Guild originator can change forum access.");
    const forum=selectedGuildForums.find(item=>item.is_primary)?.forum ?? selectedGuildForums[0]?.forum;
    const accessMode=String(new FormData(form).get("accessMode"));
    if(!forum || (accessMode!=="public" && accessMode!=="guild_members")) throw new Error("Choose a valid forum access setting.");
    await setForumAccessMode(forum.id, accessMode);
    selectedGuildForums=await listGuildForums(selectedGuild.id);
    return true;
  }
  if(form.id==="guild-edit-form"){
    const values=new FormData(form), name=String(values.get("name")||"").trim(), tagline=String(values.get("tagline")||"").trim(), purpose=String(values.get("purpose")||"").trim();
    if(!selectedGuild||currentUserId!==selectedGuild.owner_id) throw new Error("Only the Guild owner can edit these details.");
    if(name.length<2||name.length>48||tagline.length<2||tagline.length>120||purpose.length<5||purpose.length>1200) throw new Error("Check the Guild name, introduction and purpose lengths.");
    const visibility=String(values.get("visibility")), joinPolicy=String(values.get("joinPolicy"));
    const {error}=await (requireSupabase() as any).from("guilds").update({name,tagline,purpose,first_project:String(values.get("firstProject")||"").trim()||null,location_city:normalizeLocation(values.get("locationCity"),values.get("locationState")).city,location_state:normalizeLocation(values.get("locationCity"),values.get("locationState")).state,visibility,join_policy:joinPolicy}).eq("id",selectedGuild.id);
    if(error) throw error;
    await openGuild(selectedGuild.id); editingGuild=false; return true;
  }
  return false;
}
export async function joinGuildFromPreview(guildId: string, identityKind: string): Promise<string> {
  if (identityKind !== "EMAIL-LINKED PLAYER") {
    document.dispatchEvent(new CustomEvent("ua:signup-for-guild"));
    return "Sign up with an email-linked account to join a Guild.";
  }
  const { data, error } = await (requireSupabase() as any).rpc("ua_join_guild", { p_guild_id: guildId });
  if (error) throw error;
  await loadGuildDirectory();
  return data === "requested" ? "Membership request sent." : "You joined the Guild.";
}

export async function handleGuildsAction(action: string, identityKind: string, onChange: () => void, target?: HTMLElement): Promise<boolean> {
  if(!action)return false;
  if(action==="next"){const form=document.querySelector<HTMLFormElement>("#guild-create-form");if(form)collectForm(form);if(step===0&&(!draft.name||!draft.tagline))throw new Error("Give your Guild a name and a short introduction.");if(step===1&&!draft.purpose)throw new Error("Describe the Guild's shared purpose.");step=Math.min(4,step+1);onChange();return true;}
  if(action==="back"){const form=document.querySelector<HTMLFormElement>("#guild-create-form");if(form)collectForm(form);step=Math.max(0,step-1);onChange();return true;}
  if(action==="create"){step=0;createdGuild=null;inviteUrl="";selectedGuild=null;window.dispatchEvent(new CustomEvent("ua:guild-tab",{detail:"Create"}));onChange();return true;}
  if(action==="signup"){document.dispatchEvent(new CustomEvent("ua:signup-for-guild"));return true;}
  if(action==="publish"){await publishGuild();onChange();return true;}
  if(action==="make-invite"){if(!createdGuild)throw new Error("Create a Guild first.");const invite=await makeInvite(createdGuild.id);inviteUrl=invite.url;rememberInviteLink(createdGuild.id,invite.id,invite.url);onChange();return true;}
  if(action==="copy-invite"){if(!inviteUrl)throw new Error("Create an invitation link first.");await navigator.clipboard.writeText(inviteUrl);return true;}
  if(action==="new-guild"){createdGuild=null;inviteUrl="";step=0;window.dispatchEvent(new CustomEvent("ua:guild-tab",{detail:"Create"}));onChange();return true;}
  if(action==="refresh"){await loadGuildDirectory();onChange();return true;}
  if(action==="accept-invite"){const client=requireSupabase() as any;const {data:{user}}=await client.auth.getUser();if(!user||user.is_anonymous||!user.email_confirmed_at)throw new Error("Verify an email-linked account before accepting an invitation.");await client.rpc("ua_join_guild_by_invite",{p_token:pendingInviteToken});pendingInviteToken="";const url=new URL(window.location.href);url.searchParams.delete("guild_invite");history.replaceState({},"",url);await loadGuildDirectory();onChange();return true;}
  if(action==="edit-guild"){editingGuild=true;onChange();return true;}
  if(action==="cancel-edit"){editingGuild=false;onChange();return true;}
  if(action==="back-directory"){selectedGuild=null;await loadGuildDirectory();onChange();return true;}
  if(action==="create-managed-invite"){if(!selectedGuild)throw new Error("Open a Guild first.");const invite=await makeInvite(selectedGuild.id);rememberInviteLink(selectedGuild.id,invite.id,invite.url);await navigator.clipboard.writeText(invite.url);await openGuild(selectedGuild.id);onChange();return true;}
  if(action==="copy-managed-invite"){if(!selectedGuild)throw new Error("Open a Guild first.");const id=target?.dataset.inviteId;if(!id)throw new Error("Invitation not found.");const link=getRememberedInviteLink(selectedGuild.id,id);if(!link)throw new Error("This invite link cannot be recovered. Create a new invite link to copy it.");await navigator.clipboard.writeText(link);return true;}
  if(action==="revoke-invite"){const id=target?.dataset.inviteId;if(!id||!selectedGuild)throw new Error("Invitation not found.");const {error}=await (requireSupabase() as any).from("guild_invites").update({revoked_at:new Date().toISOString()}).eq("id",id).eq("guild_id",selectedGuild.id);if(error)throw error;await openGuild(selectedGuild.id);onChange();return true;}
  return false;
}
export async function setGuildSection(section: string): Promise<void> { if (!["Overview","Projects","People","Communications","Stewardship"].includes(section)) return; if (section === "Stewardship" && (!selectedGuild || !currentUserId || currentUserId !== selectedGuild.owner_id)) return; guildSection = section; guildForumTopicId = ""; guildForumPosts = []; if (section === "Communications") { const forum = selectedGuildForums.find(item => item.is_primary)?.forum ?? selectedGuildForums[0]?.forum; guildForumTopics = forum ? await listForumTopics(forum.id) : []; } }
export async function openGuildForumTopic(topicId: string): Promise<void> { const topic = guildForumTopics.find(item => item.id === topicId); if (!topic) throw new Error("Discussion not found."); guildForumTopicId = topicId; guildForumPosts = await listForumPosts(topicId); guildForumAuthorProfiles = await getForumAuthorProfiles(guildForumPosts.map(post => post.author_id)); }
export async function returnToGuildForumTopics(): Promise<void> { guildForumTopicId = ""; guildForumPosts = []; const forum = selectedGuildForums.find(item => item.is_primary)?.forum ?? selectedGuildForums[0]?.forum; guildForumTopics = forum ? await listForumTopics(forum.id) : []; }
export async function deleteGuildForumTopic(topicId: string): Promise<void> { await deleteForumTopic(topicId); guildForumTopics = guildForumTopics.filter(item => item.id !== topicId); if (guildForumTopicId === topicId) await returnToGuildForumTopics(); }
export async function refreshGuildForumPosts(topicId: string): Promise<void> { if (guildForumTopicId !== topicId) return; guildForumPosts = await listForumPosts(topicId); guildForumAuthorProfiles = await getForumAuthorProfiles(guildForumPosts.map(post => post.author_id)); }
export function hasPendingGuildInvite():boolean{return Boolean(pendingInviteToken);}
export function guildDraftExists():boolean{return Boolean(draft.name||draft.tagline||draft.purpose||draft.firstProject||draft.locationCity||draft.locationState);}

export async function deleteGuildForumPost(postId: string, topicId: string): Promise<void> {
  await deleteForumPost(postId);
  await refreshGuildForumPosts(topicId);
}

