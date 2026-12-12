type ActionType =
  | "action.visit" | "action.observe" | "action.photograph" | "action.record"
  | "action.create" | "action.write" | "action.research" | "action.help"
  | "action.attend" | "action.teach" | "action.collect" | "action.build";

type VerificationType =
  | "verify.attestation" | "verify.photo" | "verify.text"
  | "verify.peer" | "verify.creator" | "verify.location";

type ParameterKind = "objective" | "completion" | "reward" | "visibility" | "location" | "schedule";

type ObjectiveParameter = {
  id: string;
  kind: "objective";
  action: ActionType;
  target: string;
  verification: VerificationType;
  required: "required" | "optional";
};

type ChoiceParameter = {
  id: string;
  kind: Exclude<ParameterKind, "objective">;
  value: string;
};

type ParameterDraft = ObjectiveParameter | ChoiceParameter;

type QuestDraft = {
  title: string;
  description: string;
  parameters: ParameterDraft[];
  advanced: boolean;
  definitionOpen: boolean;
  addMenuOpen: boolean;
  preview: boolean;
  message: string;
};

type Option = { value: string; label: string };

const actionOptions: Option[] = [
  { value: "action.observe", label: "Observe something" },
  { value: "action.visit", label: "Visit a place" },
  { value: "action.photograph", label: "Take a photograph" },
  { value: "action.record", label: "Make an audio or video recording" },
  { value: "action.create", label: "Create something" },
  { value: "action.write", label: "Write something" },
  { value: "action.research", label: "Research a subject" },
  { value: "action.help", label: "Help someone" },
  { value: "action.attend", label: "Attend an event" },
  { value: "action.teach", label: "Teach or share a skill" },
  { value: "action.collect", label: "Collect something" },
  { value: "action.build", label: "Build or repair something" }
];

const targetOptions: Option[] = [
  { value: "A place", label: "A place" },
  { value: "A person", label: "A person" },
  { value: "An object", label: "An object" },
  { value: "An event", label: "An event" },
  { value: "A community group", label: "A community group" },
  { value: "A local business", label: "A local business" },
  { value: "A public service", label: "A public service" },
  { value: "Public infrastructure", label: "Public infrastructure" },
  { value: "A creative work", label: "A creative work" },
  { value: "A natural feature", label: "A natural feature" },
  { value: "A skill or body of knowledge", label: "A skill or body of knowledge" }
];

const verificationOptions: Option[] = [
  { value: "verify.attestation", label: "Participant attestation" },
  { value: "verify.photo", label: "Photo evidence" },
  { value: "verify.text", label: "Written response" },
  { value: "verify.peer", label: "Peer confirmation" },
  { value: "verify.creator", label: "Creator review" },
  { value: "verify.location", label: "Location check" }
];

const optionSets: Record<string, Option[]> = {
  action: actionOptions,
  target: targetOptions,
  verification: verificationOptions,
  required: [
    { value: "required", label: "Required" },
    { value: "optional", label: "Optional" }
  ],
  completion: [
    { value: "all", label: "Complete all required objectives" },
    { value: "any", label: "Complete any one required objective" }
  ],
  reward: [
    { value: "none", label: "No reward" },
    { value: "participant-10", label: "Participant reward · 10 SCAF" },
    { value: "balanced", label: "Balanced · 10 SCAF participant + 5 SCAF creator royalty" },
    { value: "participant-20", label: "Participant reward · 20 SCAF" }
  ],
  visibility: [
    { value: "public", label: "Public" },
    { value: "unlisted", label: "Unlisted" }
  ],
  location: [
    { value: "none", label: "No location requirement" },
    { value: "participant-choice", label: "Participant chooses a location" },
    { value: "community-place", label: "A designated community place" }
  ],
  schedule: [
    { value: "open", label: "No time limit" },
    { value: "single-event", label: "One-time event" },
    { value: "recurring", label: "Recurring activity" }
  ]
};

const parameterCatalog: Array<{ kind: ParameterKind; label: string; description: string; group: string }> = [
  { kind: "objective", label: "Participant objective", description: "Add an activity for participants to complete.", group: "Participation" },
  { kind: "completion", label: "Completion rule", description: "Choose how objectives combine.", group: "Quest behavior" },
  { kind: "reward", label: "Reward", description: "Set the SCAF completion reward.", group: "Community economy" },
  { kind: "location", label: "Location", description: "Set the location requirement.", group: "Quest behavior" },
  { kind: "schedule", label: "Availability", description: "Choose when this quest can be completed.", group: "Quest behavior" },
  { kind: "visibility", label: "Visibility", description: "Choose who can discover the quest.", group: "Publishing" }
];

let parameterSequence = 1;
const singletonKinds: ParameterKind[] = ["completion", "reward", "visibility", "location", "schedule"];

function newParameter(kind: ParameterKind): ParameterDraft {
  const id = "parameter-" + parameterSequence++;
  if (kind === "objective") {
    return {
      id,
      kind,
      action: "action.observe",
      target: "A place",
      verification: "verify.attestation",
      required: "required"
    };
  }
  const defaults: Record<Exclude<ParameterKind, "objective">, string> = {
    completion: "all",
    reward: "balanced",
    visibility: "public",
    location: "none",
    schedule: "open"
  };
  return { id, kind, value: defaults[kind] };
}

const draft: QuestDraft = {
  title: "",
  description: "",
  parameters: [],
  advanced: false,
  definitionOpen: false,
  addMenuOpen: false,
  preview: false,
  message: ""
};

function escape(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char] ?? char));
}

function labelFor(options: Option[], value: string): string {
  return options.find(option => option.value === value)?.label ?? value;
}

function parameterValue(kind: Exclude<ParameterKind, "objective">, fallback: string): string {
  const item = draft.parameters.find(parameter => parameter.kind === kind) as ChoiceParameter | undefined;
  return item?.value ?? fallback;
}

function definition() {
  const objectives = draft.parameters
    .filter((parameter): parameter is ObjectiveParameter => parameter.kind === "objective")
    .map((item, index) => ({
      id: item.id,
      order: index + 1,
      title: labelFor(actionOptions, item.action),
      description: labelFor(targetOptions, item.target),
      target: { description: item.target },
      required: item.required === "required",
      action: { type: item.action },
      verification: { type: item.verification }
    }));

  return {
    schema_version: 2,
    title: draft.title,
    description: draft.description,
    objectives,
    completion: { rule: parameterValue("completion", "all") },
    reward: (() => {
      const model = parameterValue("reward", "balanced");
      if (model === "balanced") return { type: "scaf", model, amount: 10, creator_royalty: 5 };
      if (model === "participant-20") return { type: "scaf", model, amount: 20, creator_royalty: 0 };
      if (model === "participant-10") return { type: "scaf", model, amount: 10, creator_royalty: 0 };
      return { type: "scaf", model: "none", amount: 0, creator_royalty: 0 };
    })(),
    visibility: parameterValue("visibility", "public"),
    location: parameterValue("location", "none"),
    schedule: parameterValue("schedule", "open")
  };
}

function syncFromForm(): void {
  const form = document.querySelector<HTMLFormElement>("#quest-builder-form");
  if (!form) return;
  const title = form.querySelector<HTMLInputElement>('[name="title"]');
  const description = form.querySelector<HTMLTextAreaElement>('[name="description"]');
  if (title) draft.title = title.value;
  if (description) draft.description = description.value;

  let invalidOption = false;
  const cards = [...form.querySelectorAll<HTMLElement>("[data-parameter-card]")];
  draft.parameters = cards.map(card => {
    const id = card.dataset.parameterCard || "parameter-" + parameterSequence++;
    const kind = card.dataset.parameterKind as ParameterKind;
    const read = (field: string) => card.querySelector<HTMLInputElement>('[data-param-field="' + field + '"]')?.value ?? "";
    const valid = (field: string, value: string, fallback: string) => {
      const options = optionSets[field] ?? [];
      if (options.some(option => option.value === value)) return value;
      if (value) invalidOption = true;
      return fallback;
    };

    if (kind === "objective") {
      const previous = draft.parameters.find(item => item.id === id) as ObjectiveParameter | undefined;
      return {
        id,
        kind,
        action: valid("action", read("action"), previous?.action ?? "action.observe") as ActionType,
        target: valid("target", read("target"), previous?.target ?? "A place"),
        verification: valid("verification", read("verification"), previous?.verification ?? "verify.attestation") as VerificationType,
        required: valid("required", read("required"), previous?.required ?? "required") as "required" | "optional"
      };
    }

    const previous = draft.parameters.find(item => item.id === id) as ChoiceParameter | undefined;
    return {
      id,
      kind: kind as Exclude<ParameterKind, "objective">,
      value: valid(kind, read("value"), previous?.value ?? (newParameter(kind) as ChoiceParameter).value)
    };
  });

  if (invalidOption) draft.message = "Choose a value from the available options. Parameters are selected, not free-typed.";
  else if (draft.message.startsWith("Choose a value")) draft.message = "";
}

function renderCombo(id: string, field: string, label: string, value: string, options: Option[]): string {
  const listId = "options-" + id + "-" + field;
  const optionMarkup = options.map(option =>
    '<option value="' + escape(option.value) + '" label="' + escape(option.label) + '"></option>'
  ).join("");
  return '<label class="quest-field-label">' + escape(label) +
    '<input type="search" list="' + escape(listId) + '" autocomplete="off" spellcheck="false" ' +
    'data-param-field="' + escape(field) + '" value="' + escape(value) + '" placeholder="Search available options…">' +
    '<datalist id="' + escape(listId) + '">' + optionMarkup + '</datalist></label>';
}

function renderObjective(item: ObjectiveParameter, index: number): string {
  return '<article class="quest-parameter-card quest-objective-parameter" data-parameter-card="' + escape(item.id) + '" data-parameter-kind="objective">' +
    '<div class="quest-parameter-heading"><div><span class="quest-parameter-index">OBJECTIVE ' + String(index + 1).padStart(2, "0") + '</span>' +
    '<strong>' + escape(labelFor(actionOptions, item.action)) + '</strong></div>' +
    '<button type="button" class="quest-icon-action" data-quest-action="remove-parameter" data-parameter-id="' + escape(item.id) + '" aria-label="Remove objective" title="Remove objective">×</button></div>' +
    '<div class="quest-parameter-fields">' +
    renderCombo(item.id, "action", "ACTIVITY", item.action, actionOptions) +
    renderCombo(item.id, "target", "SUBJECT / TARGET", item.target, targetOptions) +
    renderCombo(item.id, "verification", "VERIFICATION", item.verification, verificationOptions) +
    renderCombo(item.id, "required", "PARTICIPATION", item.required, optionSets.required) +
    '</div></article>';
}

function renderChoiceParameter(item: ChoiceParameter): string {
  const config: Record<Exclude<ParameterKind, "objective">, { title: string; fieldLabel: string; field: string; options: Option[] }> = {
    completion: { title: "Completion rule", fieldLabel: "HOW OBJECTIVES COMBINE", field: "value", options: optionSets.completion },
    reward: { title: "Reward", fieldLabel: "REWARD MODEL", field: "value", options: optionSets.reward },
    visibility: { title: "Visibility", fieldLabel: "WHO CAN DISCOVER THIS QUEST", field: "value", options: optionSets.visibility },
    location: { title: "Location", fieldLabel: "LOCATION REQUIREMENT", field: "value", options: optionSets.location },
    schedule: { title: "Availability", fieldLabel: "WHEN CAN IT BE COMPLETED", field: "value", options: optionSets.schedule }
  };
  const itemConfig = config[item.kind];
  return '<article class="quest-parameter-card" data-parameter-card="' + escape(item.id) + '" data-parameter-kind="' + escape(item.kind) + '">' +
    '<div class="quest-parameter-heading"><div><span class="quest-parameter-index">PARAMETER</span><strong>' + escape(itemConfig.title) + '</strong></div>' +
    '<button type="button" class="quest-icon-action" data-quest-action="remove-parameter" data-parameter-id="' + escape(item.id) + '" aria-label="Remove ' + escape(itemConfig.title) + '" title="Remove parameter">×</button></div>' +
    '<div class="quest-parameter-fields quest-single-field">' +
    renderCombo(item.id, itemConfig.field, itemConfig.fieldLabel, item.value, itemConfig.options) +
    '</div></article>';
}

function renderAddMenu(): string {
  const available = parameterCatalog.filter(item =>
    item.kind === "objective" || !draft.parameters.some(parameter => parameter.kind === item.kind)
  );
  const groups = ["Participation", "Quest behavior", "Community economy", "Publishing"];
  return '<div class="quest-add-menu" role="region" aria-label="Add a quest parameter">' +
    '<label class="quest-add-search-label"><span>SEARCH PARAMETERS</span><input id="quest-parameter-search" type="search" autocomplete="off" placeholder="Try “reward”, “location”, or “objective”" autofocus></label>' +
    groups.map(group => {
      const items = available.filter(item => item.group === group);
      if (!items.length) return "";
      return '<div class="quest-add-group" data-add-group="' + escape(group) + '"><span>' + escape(group) + '</span><div>' +
        items.map(item => '<button type="button" class="quest-add-option" data-quest-action="add-parameter" data-parameter-kind="' + item.kind + '" data-search-text="' + escape((item.label + " " + item.description).toLowerCase()) + '">' +
          '<strong>' + escape(item.label) + '</strong><small>' + escape(item.description) + '</small><span aria-hidden="true">＋</span></button>'
        ).join("") + '</div></div>';
    }).join("") + '</div>';
}

function renderEditor(): string {
  const parameterMarkup = draft.parameters.map(item =>
    item.kind === "objective"
      ? renderObjective(item, draft.parameters.filter((entry, index) => entry.kind === "objective" && draft.parameters.indexOf(entry) <= draft.parameters.indexOf(item)).length - 1)
      : renderChoiceParameter(item as ChoiceParameter)
  ).join("");

  return '<form id="quest-builder-form" class="quest-builder-form" autocomplete="off">' +
    '<header class="quest-builder-intro"><div><span class="quest-kicker">CREATOR WORKSHOP</span><h2>New quest</h2></div><span class="quest-draft-stamp">LOCAL DRAFT</span></header>' +
    '<section class="quest-identity-fields">' +
    '<label class="quest-field-label">TITLE<input name="title" maxlength="100" value="' + escape(draft.title) + '" placeholder="Give your quest a name"></label>' +
    '<label class="quest-field-label">DESCRIPTION<textarea name="description" rows="2" maxlength="1200" placeholder="A little context for the people who find it…">' + escape(draft.description) + '</textarea></label>' +
    '</section>' +
    '<section class="quest-construction" aria-label="Quest parameters">' +
    (draft.parameters.length
      ? '<div class="quest-parameter-list">' + parameterMarkup + '</div>'
      : '<div class="quest-construction-empty"><span class="quest-empty-mark" aria-hidden="true">✳</span><strong>Nothing here yet.</strong><p>Add only the pieces your idea needs.</p></div>') +
    (draft.addMenuOpen ? renderAddMenu() : "") +
    '<div class="quest-add-row"><button type="button" class="quest-add-button" data-quest-action="toggle-add-menu" aria-expanded="' + draft.addMenuOpen + '"><span aria-hidden="true">' + (draft.addMenuOpen ? "×" : "+") + '</span>' + (draft.addMenuOpen ? "CLOSE" : "ADD PARAMETER") + '</button></div>' +
    '</section>' +
    (draft.advanced ? '<section class="quest-advanced-content"><div class="quest-definition-tools"><div><strong>Quest definition</strong><small>Structured representation of the components above.</small></div><button type="button" data-quest-action="toggle-definition">' + (draft.definitionOpen ? "CLOSE" : "OPEN") + ' DEFINITION ↗</button></div>' +
      (draft.definitionOpen ? '<label class="quest-field-label quest-definition-label">EDITABLE DEFINITION<textarea id="quest-definition-editor" rows="16" spellcheck="false">' + escape(JSON.stringify(definition(), null, 2)) + '</textarea></label><div class="quest-definition-actions"><button type="button" class="quest-secondary-button" data-quest-action="apply-definition">APPLY DEFINITION</button><span>Advanced edits are checked before they replace the builder draft.</span></div>' : "") +
      '</section>' : "") +
    (draft.message ? '<p class="quest-builder-message" role="status">' + escape(draft.message) + '</p>' : "") +
    '<footer class="quest-builder-footer"><span>ASSEMBLE WHAT YOU NEED. LEAVE THE REST OUT.</span><div><button type="button" class="quest-advanced-link" data-quest-action="toggle-advanced">' + (draft.advanced ? "CLOSE ADVANCED" : "ADVANCED") + '</button><button type="button" class="quest-primary-button" data-quest-action="preview">PREVIEW QUEST <span>↗</span></button></div></footer>' +
    '<p class="quest-prototype-note">Your draft stays in this page session. Publishing and permanent draft storage are not connected yet.</p>' +
    '</form>';
}

function renderPreview(): string {
  const objectives = draft.parameters.filter((item): item is ObjectiveParameter => item.kind === "objective");
  const completion = parameterValue("completion", "all");
  const reward = labelFor(optionSets.reward, parameterValue("reward", "balanced"));
  const title = draft.title.trim() || "Untitled quest";
  return '<section class="quest-preview">' +
    '<div class="quest-preview-top"><span class="quest-kicker">PARTICIPANT VIEW / PREVIEW</span><span class="quest-preview-state">NOT PUBLISHED</span></div>' +
    '<h2>' + escape(title) + '</h2><p class="quest-preview-description">' + escape(draft.description || "The creator has not added an introduction.") + '</p>' +
    '<div class="quest-preview-meta"><span>' + objectives.length + ' OBJECTIVE' + (objectives.length === 1 ? "" : "S") + '</span><span>' + (completion === "any" ? "ANY ONE OBJECTIVE" : "ALL REQUIRED OBJECTIVES") + '</span></div>' +
    '<div class="quest-preview-objectives">' + objectives.map((item, index) =>
      '<article><span class="quest-preview-index">' + String(index + 1).padStart(2, "0") + '</span><div><strong>' + escape(labelFor(actionOptions, item.action)) + '</strong><p>' + escape(labelFor(targetOptions, item.target)) + '</p><small>' + (item.required === "required" ? "REQUIRED" : "OPTIONAL") + ' · ' + escape(labelFor(verificationOptions, item.verification)) + '</small></div></article>'
    ).join("") + '</div>' +
    '<div class="quest-preview-reward"><span>REWARD MODEL</span><strong>' + escape(reward) + '</strong></div>' +
    '<div class="quest-preview-actions"><button type="button" class="quest-secondary-button" data-quest-action="edit">← BACK TO BUILDER</button><button type="button" class="quest-publish-disabled" disabled title="Publishing is not connected yet">PUBLISH · COMING LATER</button></div>' +
    '<p class="quest-prototype-note">Preview only. This quest has not been published or made available to participants.</p></section>';
}

function renderEmptyTab(tab: string): string {
  const content: Record<string, { title: string; body: string; action: string }> = {
    "Discover": { title: "Find something worth doing.", body: "Published community experiences will appear here. For now, the workshop is ready for its first creators.", action: "CREATE A QUEST" },
    "My quests": { title: "Your next experience starts here.", body: "Quests you join will have a home here, with their objectives and progress.", action: "EXPLORE THE WORKSHOP" },
    "Hosted": { title: "Bring something into the world.", body: "Experiences you create and publish will be collected here.", action: "CREATE A QUEST" }
  };
  const item = content[tab] ?? content.Discover;
  return '<section class="quest-empty-state"><span class="quest-kicker">QUESTS / ' + escape(tab.toUpperCase()) + '</span><h2>' + item.title + '</h2><p>' + item.body + '</p><button type="button" class="quest-primary-button" data-quest-action="open-builder">' + item.action + ' <span>↗</span></button></section>';
}

export function renderQuestWorkspace(tab: string): string {
  if (tab === "Create") return draft.preview ? renderPreview() : renderEditor();
  return renderEmptyTab(tab);
}

export function syncQuestDraftFromForm(): void {
  syncFromForm();
}

export function filterQuestAddOptions(input: HTMLInputElement): void {
  if (input.id !== "quest-parameter-search") return;
  const query = input.value.trim().toLowerCase();
  const menu = input.closest(".quest-add-menu");
  if (!menu) return;
  menu.querySelectorAll<HTMLElement>("[data-add-group]").forEach(group => {
    const buttons = [...group.querySelectorAll<HTMLElement>("[data-search-text]")];
    let visible = 0;
    buttons.forEach(button => {
      const matches = !query || (button.dataset.searchText ?? "").includes(query);
      button.hidden = !matches;
      if (matches) visible++;
    });
    group.hidden = visible === 0;
  });
}

export function handleQuestWorkshopAction(action: string, target: HTMLElement, rerender: () => void): boolean {
  if (!action) return false;

  if (action === "toggle-add-menu") {
    syncFromForm();
    draft.addMenuOpen = !draft.addMenuOpen;
  } else if (action === "add-parameter") {
    syncFromForm();
    const kind = target.dataset.parameterKind as ParameterKind;
    if (!parameterCatalog.some(item => item.kind === kind)) return false;
    if (singletonKinds.includes(kind) && draft.parameters.some(item => item.kind === kind)) {
      draft.message = "That parameter is already in this quest.";
      draft.addMenuOpen = false;
    } else {
      draft.parameters.push(newParameter(kind));
      draft.addMenuOpen = false;
      draft.message = "";
    }
  } else if (action === "remove-parameter") {
    syncFromForm();
    draft.parameters = draft.parameters.filter(item => item.id !== target.dataset.parameterId);
    draft.message = "";
  } else if (action === "toggle-advanced") {
    syncFromForm();
    draft.advanced = !draft.advanced;
    if (!draft.advanced) draft.definitionOpen = false;
  } else if (action === "toggle-definition") {
    syncFromForm();
    draft.definitionOpen = !draft.definitionOpen;
  } else if (action === "preview") {
    syncFromForm();
    const objectives = draft.parameters.filter(item => item.kind === "objective");
    if (!draft.title.trim()) {
      draft.message = "Give your quest a title before previewing it.";
      rerender();
      return true;
    }
    if (!objectives.length) {
      draft.message = "Add at least one participant objective before previewing.";
      rerender();
      return true;
    }
    if (draft.message.startsWith("Choose a value")) {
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
      const nextParameters: ParameterDraft[] = parsed.objectives.map((item: Record<string, unknown>) => {
        const action = (item.action as { type?: string } | undefined)?.type;
        const verification = (item.verification as { type?: string } | undefined)?.type;
        if (!actionOptions.some(option => option.value === action)) throw new Error("An objective contains an unknown activity.");
        if (!verificationOptions.some(option => option.value === verification)) throw new Error("An objective contains an unknown verification method.");
        const target = String((item.target as { description?: string } | undefined)?.description ?? item.target ?? "A place");
        if (!targetOptions.some(option => option.value === target)) throw new Error("An objective contains an unknown target.");
        return {
          id: String(item.id || "parameter-" + parameterSequence++),
          kind: "objective",
          action: action as ActionType,
          target,
          verification: verification as VerificationType,
          required: item.required === false ? "optional" : "required"
        };
      });
      if (!nextParameters.length) throw new Error("Add at least one objective.");
      const completion = parsed.completion?.rule === "any" ? "any" : "all";
      const reward = String(parsed.reward?.model ?? (
        Number(parsed.reward?.creator_royalty ?? 0) === 5 && Number(parsed.reward?.amount ?? 0) === 10
          ? "balanced"
          : Number(parsed.reward?.amount ?? 0) === 20 ? "participant-20"
          : Number(parsed.reward?.amount ?? 0) === 10 ? "participant-10"
          : "none"
      ));
      const visibility = parsed.visibility === "unlisted" ? "unlisted" : "public";
      const location = String(parsed.location ?? "none");
      const schedule = String(parsed.schedule ?? "open");
      if (!optionSets.reward.some(option => option.value === reward)) throw new Error("Choose a reward model from the available reward options.");
      if (!optionSets.location.some(option => option.value === location)) throw new Error("The definition contains an unknown location setting.");
      if (!optionSets.schedule.some(option => option.value === schedule)) throw new Error("The definition contains an unknown availability setting.");
      nextParameters.push(
        { id: "parameter-" + parameterSequence++, kind: "completion", value: completion },
        { id: "parameter-" + parameterSequence++, kind: "reward", value: reward },
        { id: "parameter-" + parameterSequence++, kind: "visibility", value: visibility },
        { id: "parameter-" + parameterSequence++, kind: "location", value: location },
        { id: "parameter-" + parameterSequence++, kind: "schedule", value: schedule }
      );
      draft.parameters = nextParameters;
      draft.title = String(parsed.title ?? "");
      draft.description = String(parsed.description ?? "");
      draft.message = "Definition applied to the constructor.";
    } catch (error) {
      draft.message = error instanceof Error ? error.message : "The definition could not be read.";
    }
  } else {
    return false;
  }

  rerender();
  return true;
}
