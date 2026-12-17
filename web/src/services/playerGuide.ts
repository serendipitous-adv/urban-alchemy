/**
 * Shared player-facing handbook. Keep explanations grounded in shipped behavior;
 * mark unfinished areas clearly and expand entries as each console evolves.
 */
import "./playerGuide.css";

type GuideEntry = { console: string; title: string; keywords: string[]; body: string[]; status?: string; note?: string };

const entries: GuideEntry[] = [
  { console: "Getting Started", title: "Your Lobby", keywords: ["home", "navigation", "back", "console"], body: ["The Lobby is your home base. Each instrument opens a different part of Urban Alchemy.", "Choose an instrument, then select one of its controls to enter that workspace. Use Return to Lobby to come home. Your browser Back button follows your navigation history.", "You do not need to learn everything at once—open the tool that matches what you want to do."], note: "Start with Quests to find something to do, Players to meet people, or Guilds to organize around a shared purpose." },
  { console: "World", title: "World Console", keywords: ["map", "patches", "places", "layers", "location"], body: ["World provides geographic context: Patches, places, and map layers.", "A Patch is a named area or place-based part of the wider world. Places and spatial layers help describe what is happening in a location.", "Some map and location tools are still growing. A preview or empty data view is not a complete live feature."], status: "Growing" },
  { console: "Discovery", title: "Discovery Console", keywords: ["discover", "for you", "unexpected", "nearby"], body: ["Discovery is intended to help you encounter quests, people, guilds, and opportunities you might not have been looking for.", "For You and Unexpected are discovery surfaces. Nearby is intended for location-related discovery.", "Discovery will become more useful as more world activity and recommendations are connected."], status: "Growing" },
  { console: "Quests", title: "Quest Pages", keywords: ["quest", "explore", "my quests", "create", "publish", "template", "page", "banner"], body: ["A Quest is a reusable activity page—not an event with a built-in start date or expiration. A creator describes the purpose and ways people can participate.", "Use Explore to find quest pages. Use My Quests to return to pages connected to your participation. Open a page to read its details before joining.", "Creating a quest means building and publishing a page. A saved draft is private work in progress; it is not the same as a published quest.", "A Quest is designed around a group experience. A Side Quest is a smaller, primarily individual activity."], note: "Check the page for real-world timing, location, materials, or other expectations. These are not imposed universally by the platform.", status: "Active; evolving" },
  { console: "Quests", title: "Parties: Find or Start One", keywords: ["party", "parties", "reservation", "reserve", "join", "create party", "forming"], body: ["A Party is a group forming around a particular Quest. Open a quest and use its party area to see available parties or reserve a place.", "Joining a forming Party reserves your place in that group. When enough players have joined, the Party can coordinate its own date and practical details.", "The create-party setup is collapsed by default. Expand it when you are ready to enter the details.", "A Party is the group; an Experience is that group's attempt at doing the Quest."], status: "Active; evolving" },
  { console: "Quests", title: "Side Quests & Suggestions", keywords: ["side quest", "suggestion", "pending", "creator approval", "name", "description"], body: ["Side Quests appear as a simple list on the quest page. Each one has a name and a description.", "Players can propose a Side Quest for a shared Quest. A proposal remains pending until the quest creator reviews it.", "After a Side Quest is accepted, its name and description can only be changed with creator approval. Look for the status label to distinguish a pending proposal from an accepted Side Quest.", "Community contributions and change history keep suggestions connected to the quest they improve."], status: "Active; evolving" },
  { console: "Quests", title: "Party Lobby & Chat", keywords: ["party lobby", "chat", "message", "mention", "waiting"], body: ["The Party Lobby is the shared waiting-room conversation for players whose Parties are still forming.", "Tap the message field at the bottom of the chat to place the cursor and open your keyboard. Type your message, then send it.", "Mention another player with their @handle when you need to get their attention. A valid mention can notify that player and take them back to the Party Lobby.", "The Party Lobby is one shared conversation—not a recipient picker for choosing individual Parties."], status: "Active; evolving" },
  { console: "Guilds", title: "Guilds & Stewardship", keywords: ["guild", "join", "create", "stewardship", "invite", "membership", "forum"], body: ["Guilds are groups organizing around a shared purpose, interest, or project.", "Explore to discover guilds. My Guilds separates guilds you have joined from guilds you created.", "Guild creators have Stewardship tools for managing their guild and invitations. Share an invite link with someone you want to invite; revoke an invite if it should no longer work.", "Guild forums provide a place for persistent discussion and coordination. Some creation and management actions require an email-linked player account."], status: "Active; evolving" },
  { console: "Communications", title: "Messages, Forums & Inbox", keywords: ["messages", "inbox", "notifications", "forums", "channels", "announcements", "direct", "group"], body: ["Messages are private conversations with other players. Open a conversation to continue it, or use New Message to start one. Group conversations keep multiple players together.", "Forums hold persistent topics and replies. A forum can belong to a guild or be independent.", "Inbox collects notifications from activity across Urban Alchemy. Open a notification to return to the related activity when a destination is available.", "Channels and Announcements are separate areas whose functionality is still expanding. On-screen prompts can be dismissed with their close control."], status: "Active; evolving" },
  { console: "Players", title: "Profiles, Discover & Feed", keywords: ["profile", "discover", "following", "followers", "feed", "updates", "reaction", "thumbs up", "privacy"], body: ["Players is your identity and people network. Discover lets you find other discoverable players; players are discoverable by default at this stage.", "Your profile is your player page. The compact Followers HUD is private to you and provides quick links to people who follow you.", "Feed shows recent updates from players you follow. You can react to a post with a thumbs-up; the visible reaction count reflects the post's current reactions.", "Use profile and feed content thoughtfully. Do not post another person's private information or anything you would not want other players to see."], status: "Active; evolving" },
  { console: "Inventory", title: "Achievements, XP & Hall of Fame", keywords: ["inventory", "achievements", "xp", "experience points", "leaderboard", "hall of fame", "rewards", "scaf"], body: ["Inventory is your personal collection and progression space. The Achievements area records milestones associated with your participation.", "Eligible actions can unlock achievements and award XP. When an award is earned, you may receive an in-app notification.", "The Hall of Fame instrument presents a leaderboard. It is a public recognition surface, not a measure of anyone's personal worth.", "Rewards and SCAF/token functionality are still evolving. Do not assume an achievement or XP balance is redeemable for a token or cash value."], status: "Active; evolving" },
  { console: "Telemetry", title: "World Telemetry", keywords: ["metrics", "statistics", "players", "quests", "guilds", "visitors", "live"], body: ["World Telemetry shows aggregate information about activity across Urban Alchemy.", "Counts describe the wider platform, not a ranking of individual players. Some measures update periodically rather than instantly.", "Telemetry is informational; it does not change your profile, memberships, or quest participation."], status: "Active; evolving" },
  { console: "Accounts & Community", title: "Guest and Email-Linked Players", keywords: ["guest", "sign up", "sign in", "sign out", "email", "account", "verified", "devices", "session"], body: ["You can explore as a guest. Linking a verified email creates an email-linked player identity and unlocks actions that require a confirmed account.", "The Devices area shows session metadata and offers Sign Out All Other Devices.", "Never share sign-in links, passwords, or private account information. If an action is unavailable, check whether it requires an email-linked account."], status: "Active; evolving" },
  { console: "Community", title: "Participation & Good Practice", keywords: ["safety", "respect", "etiquette", "community", "report", "problem", "error", "ticket"], body: ["Be respectful and clear about what you are proposing, what participation involves, and whether an activity has a real-world location or time.", "Do not post another person's private information without permission. Use care when sharing location details and meeting people in person.", "If something breaks or behaves unexpectedly, use Report a Problem. Include what you were trying to do and what happened so the team can investigate."], status: "Community practice" },
];

function escapeGuideHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

export function renderPlayerGuide(query = ""): string {
  const normalized = query.trim().toLocaleLowerCase();
  const filtered = entries.filter(entry => [entry.console, entry.title, ...entry.keywords, ...entry.body, entry.note ?? ""].join(" ").toLocaleLowerCase().includes(normalized));
  const grouped = new Map<string, GuideEntry[]>();
  for (const entry of filtered) grouped.set(entry.console, [...(grouped.get(entry.console) ?? []), entry]);
  const results = [...grouped.entries()].map(([group, items]) => {
    const id = group.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const topics = items.map(entry => {
      const topicId = `player-guide-topic-${id}-${entry.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      return { entry, topicId };
    });
    return `
      <section class="player-guide-group" aria-labelledby="player-guide-${escapeGuideHtml(id)}">
        <div class="player-guide-group-heading"><span aria-hidden="true">✳</span><h3 id="player-guide-${escapeGuideHtml(id)}">${escapeGuideHtml(group)}</h3><span class="player-guide-group-count">${items.length} ${items.length === 1 ? "topic" : "topics"}</span></div>
        <nav class="player-guide-index" aria-label="${escapeGuideHtml(group)} topics">
          ${topics.map(({ entry, topicId }, index) => `<a class="player-guide-index-link" href="#${escapeGuideHtml(topicId)}"><span>${String(index + 1).padStart(2, "0")}</span>${escapeGuideHtml(entry.title)}<span aria-hidden="true">↘</span></a>`).join("")}
        </nav>
        <div class="player-guide-entry-list">
        ${topics.map(({ entry, topicId }, index) => `
          <details class="player-guide-entry" id="${escapeGuideHtml(topicId)}">
            <summary class="player-guide-entry-heading"><span class="player-guide-entry-number">${String(index + 1).padStart(2, "0")}</span><div><h4>${escapeGuideHtml(entry.title)}</h4>${entry.status ? `<span class="player-guide-status">${escapeGuideHtml(entry.status)}</span>` : ""}</div><span class="player-guide-entry-chevron" aria-hidden="true">＋</span></summary>
            <div class="player-guide-entry-body">${entry.body.map(paragraph => `<p>${escapeGuideHtml(paragraph)}</p>`).join("")}</div>
            ${entry.note ? `<aside class="player-guide-note"><span>FIELD NOTE</span><p>${escapeGuideHtml(entry.note)}</p></aside>` : ""}
          </details>`).join("")}
        </div>
      </section>`;
  }).join("");
  return `
      <section class="player-guide-group" aria-labelledby="player-guide-${escapeGuideHtml(id)}">
        <div class="player-guide-group-heading"><span aria-hidden="true">✳</span><h3 id="player-guide-${escapeGuideHtml(id)}">${escapeGuideHtml(group)}</h3><span class="player-guide-group-count">${items.length} ${items.length === 1 ? "topic" : "topics"}</span></div>
        <div class="player-guide-entry-list">
        ${items.map((entry, index) => `
          <article class="player-guide-entry">
            <div class="player-guide-entry-heading"><span class="player-guide-entry-number">${String(index + 1).padStart(2, "0")}</span><div><h4>${escapeGuideHtml(entry.title)}</h4>${entry.status ? `<span class="player-guide-status">${escapeGuideHtml(entry.status)}</span>` : ""}</div></div>
            <div class="player-guide-entry-body">${entry.body.map(paragraph => `<p>${escapeGuideHtml(paragraph)}</p>`).join("")}</div>
            ${entry.note ? `<aside class="player-guide-note"><span>FIELD NOTE</span><p>${escapeGuideHtml(entry.note)}</p></aside>` : ""}
          </article>`).join("")}
        </div>
      </section>`;
  }).join("");
  return `
    <section class="workspace-content panel player-guide" aria-labelledby="player-guide-title">
      <div class="player-guide-masthead"><div class="content-kicker">INVENTORY / FIELD MANUAL <span>·</span> PLAYER EDITION</div><span class="player-guide-edition">LIVING DOCUMENT</span></div>
      <h2 id="player-guide-title">The Urban Alchemy Handbook.</h2>
      <p class="workspace-lead">A practical guide to finding your way, joining in, and making things happen with other players.</p>
      <div class="player-guide-intro-strip"><span aria-hidden="true">⌘</span><p><strong>New here?</strong> Start with the Lobby, explore a Quest, or find a Guild. Return to this guide whenever you need a hand.</p></div>
      <label class="player-guide-search-label" for="player-guide-search">FIND AN ANSWER</label>
      <input id="player-guide-search" class="player-guide-search" type="search" placeholder="Search “party”, “XP”, “guild invite”…" value="${escapeGuideHtml(query)}" autocomplete="off" aria-controls="player-guide-results">
      <div class="player-guide-result-count" aria-live="polite">${filtered.length} ${filtered.length === 1 ? "topic" : "topics"}${normalized ? " match your search" : " in this handbook"}</div>
      <div id="player-guide-results">${results || '<div class="player-guide-empty"><strong>No matching topics.</strong><p>Try a shorter search, another keyword, or a console name.</p></div>'}</div>
      <p class="player-guide-update-note"><span aria-hidden="true">✳</span> This is a living field manual. Features still being built are marked as evolving; details may change as the world grows.</p>
    </section>`;
}
