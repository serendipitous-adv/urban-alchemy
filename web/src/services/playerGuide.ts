/**
 * Shared player-facing handbook. Keep explanations grounded in shipped behavior;
 * mark unfinished areas clearly and expand entries as each console evolves.
 */
type GuideEntry = { console: string; title: string; keywords: string[]; body: string[]; status?: string };

const entries: GuideEntry[] = [
  { console: "Getting Started", title: "Your Lobby", keywords: ["home", "navigation", "back", "start", "console"], body: ["The Lobby is your home base. Each large instrument opens a different part of Urban Alchemy.", "Choose an instrument to open its console, then select one of its controls to enter that workspace.", "Use the Return to Lobby control to come home. Your browser's Back button follows your actual navigation history."] },
  { console: "World", title: "World Console", keywords: ["map", "patches", "places", "layers", "location"], body: ["World is the place for geographic context: Patches, places, and map layers.", "A Patch is a named area or place-based part of the wider world. Places and spatial layers help describe what is happening in a location.", "Some map and location tools are still being developed. If a control is marked as a preview or has no live data, it is not yet a complete feature."], status: "Growing" },
  { console: "Discovery", title: "Discovery Console", keywords: ["discover", "for you", "unexpected", "nearby", "recommendations"], body: ["Discovery is intended to help you find quests, people, guilds, and opportunities you might not have been looking for.", "For You and Unexpected are different ways to encounter things across the world. Nearby is intended for location-related discovery.", "Recommendations and discovery surfaces will expand as more world activity becomes available."], status: "Growing" },
  { console: "Quests", title: "Quests Console", keywords: ["side quest", "quest", "join", "create", "host", "players", "draft", "publish", "invite"], body: ["Quests are shared activities: things to do, make, explore, learn, improve, or bring people together around.", "Explore lets you browse available quests. My Quests helps you return to quests connected to your participation.", "Creating a quest begins with an idea and a guided builder. Review the details before publishing. A saved draft is not the same as a published quest.", "A Side Quest is designed for one player; a Quest is designed for three players. Some activities may be full. Follow the available invitation or lobby options shown on that quest.", "Only join or publish when the details, expectations, and any location or timing requirements make sense to you."], status: "Active; evolving" },
  { console: "Guilds", title: "Guilds Console", keywords: ["guild", "join", "create", "stewardship", "invite", "membership", "forum"], body: ["Guilds are groups of people organizing around a shared purpose, interest, or project.", "Explore is where you discover guilds. My Guilds distinguishes guilds you have joined from guilds you created.", "You can preview a guild before joining when a preview is available. Joining makes it part of your guild network.", "Guild creators have Stewardship tools for managing their guild and its invitations. Invite links can be shared with people you want to invite; revoke an invite if it should no longer work.", "Guild forums provide a place for persistent discussion and coordination. Some creation and management actions require an email-linked player account."], status: "Active; evolving" },
  { console: "Communications", title: "Communications Console", keywords: ["messages", "inbox", "notifications", "forums", "channels", "announcements", "direct"], body: ["Communications brings together personal conversations and shared discussion spaces.", "Messages are direct conversations with other players. Select a conversation to continue it, or use New Message to start one.", "Inbox contains notifications from activity across Urban Alchemy. Open a notification to return to the related activity when an action is provided.", "Forums contain persistent topics and replies. A forum can belong to a guild or be independent.", "Channels and Announcements are separate communication areas whose functionality is still being expanded. Notifications may also appear as on-screen prompts; use the close control when you are finished reading."], status: "Active; evolving" },
  { console: "Inventory", title: "Inventory Console", keywords: ["items", "collection", "balloons", "collectibles", "achievements", "rewards", "scaf", "history"], body: ["Inventory is your personal collection and progression space.", "Balloons and other collectibles represent items associated with your player. Achievements and quest history are intended to record milestones and participation.", "Rewards and SCAF are part of the planned reward and progression experience. The guide will be updated as those systems become available.", "The Player Guide instrument lives here. Open it whenever you need help understanding Urban Alchemy."], status: "Growing" },
  { console: "Players", title: "Players Console", keywords: ["profile", "discover", "following", "followers", "identity", "privacy", "email", "account"], body: ["Players is your identity and people network.", "Profile is where you view your player profile. Discover lets you find other discoverable players. Players are discoverable by default at this stage.", "Profile includes a compact, private Followers HUD with quick links to players who follow you.", "Feed shows recent updates from players you follow.", "An email-linked player account unlocks actions that require a verified identity. You can still enter as a guest, but guest access has fewer account features.", "Privacy controls are expected to grow. Do not share information publicly that you would not want other players to see."], status: "Active; evolving" },
  { console: "Telemetry", title: "Telemetry Console", keywords: ["metrics", "statistics", "players", "quests", "guilds", "patches", "visitors", "nodes", "live"], body: ["Telemetry shows aggregate information about activity across the Urban Alchemy world.", "Counts describe the wider platform, not a ranking of individual players. Some measures may update periodically rather than instantly.", "Telemetry is informational; it does not change your profile, memberships, or quest participation."], status: "Active; evolving" },
  { console: "Accounts & Community", title: "Guest and Email-Linked Players", keywords: ["guest", "sign up", "sign in", "sign out", "email", "account", "verified"], body: ["You can explore as a guest. Linking a verified email creates an email-linked player identity and unlocks features that require a confirmed account.", "Use the Sign in or Sign out controls in the player/account area. Never share sign-in links, passwords, or private account information with another person.", "If an action is unavailable, check whether it requires an email-linked account. The interface should explain this near the action."] },
  { console: "Community", title: "Participation & Good Practice", keywords: ["safety", "respect", "etiquette", "community", "report", "problem", "rules"], body: ["Treat other players with respect. Be clear about what you are proposing, what participation involves, and whether an activity has a real-world location or time.", "Do not post another person's private information without permission. Use care when sharing location details.", "If something breaks or behaves unexpectedly, use Report a Problem so the team can investigate. Include what you were trying to do and what happened."] },
];

function escapeGuideHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export function renderPlayerGuide(query = ""): string {
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = entries.filter(entry => [entry.console, entry.title, ...entry.keywords, ...entry.body].join(" ").toLocaleLowerCase().includes(normalized));
  const grouped = new Map<string, GuideEntry[]>();
  for (const entry of filtered) grouped.set(entry.console, [...(grouped.get(entry.console) ?? []), entry]);
  const results = [...grouped.entries()].map(([group, items]) => `
    <section class="player-guide-group">
      <h3>${escapeGuideHtml(group)}</h3>
      ${items.map(entry => `
        <article class="player-guide-entry">
          <div class="player-guide-entry-heading"><h4>${escapeGuideHtml(entry.title)}</h4>${entry.status ? `<span>${escapeGuideHtml(entry.status)}</span>` : ""}</div>
          ${entry.body.map(paragraph => `<p>${escapeGuideHtml(paragraph)}</p>`).join("")}
        </article>`).join("")}
    </section>`).join("");
  return `
    <section class="workspace-content panel player-guide">
      <div class="content-kicker">INVENTORY / PLAYER GUIDE</div>
      <h2>The Urban Alchemy Handbook.</h2>
      <p class="workspace-lead">A shared field guide to the consoles, tools, and customs of this world. Search by a console, feature, or question.</p>
      <label class="player-guide-search-label" for="player-guide-search">SEARCH THE GUIDE</label>
      <input id="player-guide-search" class="player-guide-search" type="search" placeholder="Try “join a guild” or “guest account”…" value="${escapeGuideHtml(query)}" autocomplete="off">
      <div class="player-guide-result-count" aria-live="polite">${filtered.length} ${filtered.length === 1 ? "guide entry" : "guide entries"}${normalized ? " found" : " available"}</div>
      <div id="player-guide-results">${results || '<div class="player-guide-empty">No guide entries match that search. Try another word or a console name.</div>'}</div>
      <p class="player-guide-update-note">This handbook is a living document. We will update it as Urban Alchemy gains new instruments and features.</p>
    </section>`;
}
