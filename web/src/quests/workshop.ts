type ActionType =
  | "action.visit" | "action.observe" | "action.photograph" | "action.record"
  | "action.create" | "action.write" | "action.research" | "action.help"
  | "action.attend" | "action.teach" | "action.collect" | "action.build";

type VerificationType =
  | "verify.attestation" | "verify.photo" | "verify.text"
  | "verify.peer" | "verify.creator" | "verify.location";

type ObjectiveDraft = {
  id: string;
  title: string;
  description: string;
  target: string;
  action: ActionType;
  verification: VerificationType;
  required: boolean;
};

type QuestDraft = {
  title: string;
  description: string;
  objectives: ObjectiveDraft[];
  completion: "all" | "any";
  reward: number;
  visibility: "public" | "unlisted";
  advanced: boolean;
  definitionOpen: boolean;
  preview: boolean;
  message: string;
};

const actionOptions: Array<[ActionType, string]> = [
  ["action.observe", "Observe something"],
  ["action.visit", "Visit a place"],
  ["action.photograph", "Take a photograph"],
  ["action.record", "Make an audio or video recording"],
  ["action.create", "Create something"],
  ["action.write", "Write something"],
  ["action.research", "Research a subject"],
  ["action.help", "Help someone"],
  ["action.attend", "Attend an event"],
  ["action.teach", "Teach or share a skill"],
  ["action.collect", "Collect something"],
  ["action.build", "Build or repair something"]
];

const verificationOptions: Array<[VerificationType, string]> = [
  ["verify.attestation", "Participant attestation"],
  ["verify.photo", "Photo evidence"],
  ["verify.text", "Written response"],
  ["verify.peer", "Peer confirmation"],
  ["verify.creator", "Creator review"],
  ["verify.location", "Location check"]
];

let objectiveSequence = 1;
const newObjective = (): ObjectiveDraft => ({
  id: `objective-${objectiveSequence++}`,
  title: "",
  description: "",
  target: "",
  action: "action.observe",
  verification: "verify.attestation",
  required: true
});

const draft: QuestDraft = {
  title: "",
  description: "",
  objectives: [newObjective()],
  completion: "all",
  reward: 10,
  visibility: "public",
  advanced: false,
  definitionOpen: false,
  preview: false,
  message: ""
};

function escape(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char] ?? char));
}

function definition() {
  return {
    schema_version: 1,
    title: draft.title,
    description: draft.description,
    objectives: draft.objectives.map((item, index) => ({
      id: item.id,
      order: index + 1,
      title: item.title,
      description: item.description,
      target: { description: item.target },
      required: item.required,
      action: { type: item.action },
      verification: { type: item.verification }
    })),
    completion: { rule: draft.completion },
    reward: { type: "scaf", amount: draft.reward },
    visibility: draft.visibility
  };
}

function syncFromForm(): void {
  const form = document.querySelector<HTMLFormElement>("#quest-builder-form");
  if (!form) return;
  const field = (name: string) => form.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${name}"]`);
  draft.title = field("title")?.value ?? draft.title;
  draft.description = field("description")?.value ?? draft.description;
  draft.completion = (field("completion")?.value as QuestDraft["completion"]) ?? draft.completion;
  draft.reward = Math.max(0, Number(field("reward")?.value ?? draft.reward) || 0);
  draft.visibility = (field("visibility")?.value as QuestDraft["visibility"]) ?? draft.visibility;
  const cards = [...form.querySelectorAll<HTMLElement>("[data-objective-card]")];
  draft.objectives = cards.map(card => {
    const read = (name: string) => card.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`[name="${name}"]`);
    return {
      id: card.dataset.objectiveCard || newObjective().id,
      title: read("objective-title")?.value ?? "",
      description: read("objective-description")?.value ?? "",
      target: read("objective-target")?.value ?? "",
      action: (read("action")?.value as ActionType) ?? "action.observe",
      verification: (read("verification")?.value as VerificationType) ?? "verify.attestation",
      required: card.querySelector<HTMLInputElement>('[name="required"]')?.checked ?? true
    };
  });
}

function renderObjective(item: ObjectiveDraft, index: number): string {
  const actions = actionOptions.map(([value, label]) =>
    `<option value="${value}" ${item.action === value ? "selected" : ""}>${label}</option>`).join("");
  const verifications = verificationOptions.map(([value, label]) =>
    `<option value="${value}" ${item.verification === value ? "selected" : ""}>${label}</option>`).join("");
  return `<article class="quest-objective-card" data-objective-card="${escape(item.id)}">
    <div class="quest-objective-topline">
      <span class="quest-objective-number">OBJECTIVE ${String(index + 1).padStart(2, "0")}</span>
      <div class="quest-objective-tools">
        <label class="quest-required-toggle"><input type="checkbox" name="required" ${item.required ? "checked" : ""}><span>Required</span></label>
        ${draft.objectives.length > 1 ? `<button type="button" class="quest-icon-action" data-quest-action="remove-objective" data-objective-id="${escape(item.id)}" aria-label="Remove objective" title="Remove objective">×</button>` : ""}
      </div>
    </div>
    <label class="quest-field-label">WHAT SHOULD PARTICIPANTS DO?
      <input name="objective-title" maxlength="120" value="${escape(item.title)}" placeholder="e.g. Find a place worth sharing" required>
    </label>
    <label class="quest-field-label">WHAT / WHO / WHERE IS THIS ABOUT? <span class="quest-optional">OPTIONAL</span>
      <input name="objective-target" maxlength="240" value="${escape(item.target)}" placeholder="A mural, a neighborhood park, a community group…">
    </label>
    <label class="quest-field-label">A LITTLE MORE GUIDANCE <span class="quest-optional">OPTIONAL</span>
      <textarea name="objective-description" rows="2" maxlength="500" placeholder="Give participants enough context to get started…">${escape(item.description)}</textarea>
    </label>
    <div class="quest-objective-config">
      <label class="quest-field-label">ACTIVITY
        <select name="action">${actions}</select>
      </label>
      <label class="quest-field-label">HOW IS IT CONFIRMED?
        <select name="verification">${verifications}</select>
      </label>
    </div>
    ${draft.advanced ? `<div class="quest-primitive-meta"><span>PRIMITIVE</span><code>${escape(item.action)}</code><span>VERIFIER</span><code>${escape(item.verification)}</code></div>` : ""}
  </article>`;
}

function renderEditor(): string {
  return `<form id="quest-builder-form" class="quest-builder-form" autocomplete="off">
    <div class="quest-builder-intro">
      <div><span class="quest-kicker">A NEW EXPERIENCE / CREATOR WORKSHOP</span><h2>Start with an idea.</h2><p>Give people something interesting to do. You can keep it simple or open the deeper mechanics whenever you need them.</p></div>
      <span class="quest-draft-stamp">UNPUBLISHED<br>LOCAL DRAFT</span>
    </div>
    <section class="quest-builder-section">
      <div class="quest-section-heading"><span class="quest-step-index">01</span><div><h3>The invitation</h3><p>What are you inviting people into?</p></div></div>
      <div class="quest-identity-fields">
        <label class="quest-field-label">QUEST TITLE
          <input name="title" maxlength="100" value="${escape(draft.title)}" placeholder="Give this experience a name" required>
        </label>
        <label class="quest-field-label">DESCRIPTION
          <textarea name="description" rows="3" maxlength="1200" placeholder="What is this about? Why might someone want to take part?">${escape(draft.description)}</textarea>
        </label>
      </div>
    </section>
    <section class="quest-builder-section">
      <div class="quest-section-heading"><span class="quest-step-index">02</span><div><h3>What participants can do</h3><p>Each objective is something a participant can accomplish. Add as many as your idea needs.</p></div></div>
      <div class="quest-objective-list">${draft.objectives.map(renderObjective).join("")}</div>
      <button type="button" class="quest-add-objective" data-quest-action="add-objective"><span>＋</span> ADD ANOTHER OBJECTIVE</button>
    </section>
    <section class="quest-builder-section quest-advanced-section">
      <button type="button" class="quest-advanced-toggle" data-quest-action="toggle-advanced" aria-expanded="${draft.advanced}">
        <span><strong>Advanced construction</strong><small>Completion logic, rewards, visibility, and the underlying quest definition.</small></span>
        <span class="quest-advanced-indicator">${draft.advanced ? "−" : "+"}</span>
      </button>
      ${draft.advanced ? `<div class="quest-advanced-content">
        <div class="quest-advanced-grid">
          <label class="quest-field-label">COMPLETION RULE
            <select name="completion"><option value="all" ${draft.completion === "all" ? "selected" : ""}>Complete all required objectives</option><option value="any" ${draft.completion === "any" ? "selected" : ""}>Complete any one required objective</option></select>
          </label>
          <label class="quest-field-label">COMPLETION REWARD · SCAF
            <input type="number" name="reward" min="0" max="100000" step="1" value="${draft.reward}">
          </label>
          <label class="quest-field-label">VISIBILITY
            <select name="visibility"><option value="public" ${draft.visibility === "public" ? "selected" : ""}>Public</option><option value="unlisted" ${draft.visibility === "unlisted" ? "selected" : ""}>Unlisted</option></select>
          </label>
        </div>
        <div class="quest-definition-tools"><div><strong>Quest definition</strong><small>Structured representation of the components above.</small></div><button type="button" data-quest-action="toggle-definition">${draft.definitionOpen ? "CLOSE DEFINITION" : "OPEN DEFINITION"} ↗</button></div>
        ${draft.definitionOpen ? `<label class="quest-field-label quest-definition-label">EDITABLE DEFINITION
          <textarea id="quest-definition-editor" rows="16" spellcheck="false">${escape(JSON.stringify(definition(), null, 2))}</textarea>
        </label><div class="quest-definition-actions"><button type="button" class="quest-secondary-button" data-quest-action="apply-definition">APPLY DEFINITION</button><span>Advanced edits are checked before they replace the builder draft.</span></div>` : ""}
      </div>` : ""}
    </section>
    ${draft.message ? `<p class="quest-builder-message" role="status">${escape(draft.message)}</p>` : ""}
    <div class="quest-builder-footer">
      <span>CREATIVE FREEDOM BY DEFAULT · COMMUNITY ACCOUNTABILITY BY DESIGN</span>
      <button type="button" class="quest-primary-button" data-quest-action="preview">PREVIEW EXPERIENCE <span>↗</span></button>
    </div>
    <p class="quest-prototype-note">This is an interface draft. Your work is held in this page's current session; publishing and permanent draft storage are not connected yet.</p>
  </form>`;
}

function renderPreview(): string {
  const title = draft.title.trim() || "Untitled experience";
  return `<section class="quest-preview">
    <div class="quest-preview-top"><span class="quest-kicker">PARTICIPANT VIEW / PREVIEW</span><span class="quest-preview-state">NOT PUBLISHED</span></div>
    <h2>${escape(title)}</h2>
    <p class="quest-preview-description">${escape(draft.description || "The creator hasn't added an introduction yet.")}</p>
    <div class="quest-preview-meta"><span>${draft.objectives.length} OBJECTIVE${draft.objectives.length === 1 ? "" : "S"}</span><span>${draft.completion === "any" ? "ONE REQUIRED OBJECTIVE" : "ALL REQUIRED OBJECTIVES"}</span></div>
    <div class="quest-preview-objectives">${draft.objectives.map((item, index) => `<article><span class="quest-preview-index">${String(index + 1).padStart(2, "0")}</span><div><strong>${escape(item.title || "Untitled objective")}</strong><p>${escape(item.description || actionOptions.find(([key]) => key === item.action)?.[1] || "Complete this objective.")}</p>${item.target ? `<p class="quest-preview-target">ABOUT · ${escape(item.target)}</p>` : ""}<small>${item.required ? "REQUIRED" : "OPTIONAL"} · ${escape(verificationOptions.find(([key]) => key === item.verification)?.[1] || item.verification)}</small></div></article>`).join("")}</div>
    <div class="quest-preview-reward"><span>COMPLETION REWARD</span><strong>${draft.reward} <small>SCAF</small></strong></div>
    <div class="quest-preview-actions"><button type="button" class="quest-secondary-button" data-quest-action="edit">← BACK TO BUILDER</button><button type="button" class="quest-publish-disabled" disabled title="Publishing is not connected yet">PUBLISH · COMING LATER</button></div>
    <p class="quest-prototype-note">Preview only. This experience has not been published, scheduled, or made available to participants.</p>
  </section>`;
}

function renderEmptyTab(tab: string): string {
  const content: Record<string, { title: string; body: string; action: string }> = {
    "Discover": { title: "Find something worth doing.", body: "Published community experiences will appear here. For now, the workshop is ready for its first creators.", action: "CREATE A QUEST" },
    "My quests": { title: "Your next experience starts here.", body: "Quests you join will have a home here, with their objectives and progress.", action: "EXPLORE THE WORKSHOP" },
    "Hosted": { title: "Bring something into the world.", body: "Experiences you create and publish will be collected here.", action: "CREATE A QUEST" }
  };
  const item = content[tab] ?? content.Discover;
  return `<section class="quest-empty-state"><span class="quest-kicker">QUESTS / ${escape(tab.toUpperCase())}</span><h2>${item.title}</h2><p>${item.body}</p><button type="button" class="quest-primary-button" data-quest-action="open-builder">${item.action} <span>↗</span></button></section>`;
}

export function renderQuestWorkspace(tab: string): string {
  if (tab === "Create") return draft.preview ? renderPreview() : renderEditor();
  return renderEmptyTab(tab);
}

export function syncQuestDraftFromForm(): void {
  syncFromForm();
}

export function handleQuestWorkshopAction(action: string, target: HTMLElement, rerender: () => void): boolean {
  if (!action) return false;
  if (action === "add-objective") {
    syncFromForm();
    draft.objectives.push(newObjective());
  } else if (action === "remove-objective") {
    syncFromForm();
    if (draft.objectives.length > 1) draft.objectives = draft.objectives.filter(item => item.id !== target.dataset.objectiveId);
  } else if (action === "toggle-advanced") {
    syncFromForm();
    draft.advanced = !draft.advanced;
  } else if (action === "toggle-definition") {
    syncFromForm();
    draft.definitionOpen = !draft.definitionOpen;
  } else if (action === "preview") {
    syncFromForm();
    if (!draft.title.trim()) {
      draft.message = "Give your quest a title before previewing it.";
      rerender();
      return true;
    }
    if (!draft.objectives.length || draft.objectives.some(item => !item.title.trim())) {
      draft.message = "Give each objective a short, clear instruction before previewing.";
      rerender();
      return true;
    }
    draft.message = "";
    draft.preview = true;
  } else if (action === "edit") {
    draft.preview = false;
  } else if (action === "open-builder") {
    draft.preview = false;
    (window as Window & { uaQuestTab?: string }).uaQuestTab = "Create";
    document.dispatchEvent(new CustomEvent("ua:quest-open-builder"));
    return true;
  } else if (action === "apply-definition") {
    const editor = document.querySelector<HTMLTextAreaElement>("#quest-definition-editor");
    try {
      const parsed = JSON.parse(editor?.value ?? "");
      if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.objectives)) throw new Error("The definition needs an objectives array.");
      if (parsed.objectives.length < 1) throw new Error("Add at least one objective.");
      draft.title = String(parsed.title ?? "");
      draft.description = String(parsed.description ?? "");
      draft.objectives = parsed.objectives.map((item: Record<string, unknown>) => ({
        id: String(item.id || `objective-${objectiveSequence++}`),
        title: String(item.title ?? ""),
        description: String(item.description ?? ""),
        target: String((item.target as { description?: string })?.description ?? item.target ?? ""),
        action: (actionOptions.some(([key]) => key === (item.action as { type?: string })?.type) ? (item.action as { type: ActionType }).type : "action.observe"),
        verification: (verificationOptions.some(([key]) => key === (item.verification as { type?: string })?.type) ? (item.verification as { type: VerificationType }).type : "verify.attestation"),
        required: item.required !== false
      }));
      draft.completion = parsed.completion?.rule === "any" ? "any" : "all";
      draft.reward = Math.max(0, Number(parsed.reward?.amount ?? 0) || 0);
      draft.visibility = parsed.visibility === "unlisted" ? "unlisted" : "public";
      draft.message = "Definition applied to the builder.";
    } catch (error) {
      draft.message = error instanceof Error ? error.message : "The definition could not be read.";
    }
  } else {
    return false;
  }
  rerender();
  return true;
}
