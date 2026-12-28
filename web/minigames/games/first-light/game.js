window.UA_MINIGAME.register({
  mount(root, api) {
    const pattern = ["✦", "◈", "○", "△"];
    let position = 0;

    const heading = document.createElement("h2");
    heading.textContent = "First Light";
    const instruction = document.createElement("p");
    instruction.textContent = "Repeat the pattern in the same order.";
    const patternLine = document.createElement("p");
    patternLine.setAttribute("aria-label", "Pattern");
    patternLine.textContent = pattern.join("  ");
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    status.textContent = "Ready when you are.";
    const input = document.createElement("input");
    input.setAttribute("aria-label", "Enter the next symbol");
    input.maxLength = 1;
    input.autocomplete = "off";
    const submit = document.createElement("button");
    submit.type = "button";
    submit.textContent = "Check symbol";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.textContent = "Reset";

    submit.addEventListener("click", () => {
      if (input.value.trim() !== pattern[position]) {
        status.textContent = "Not quite. Reset and try again.";
        return;
      }
      position += 1;
      input.value = "";
      if (position === pattern.length) {
        status.textContent = "Pattern complete. Nice work!";
        api.emit("game_completed", { game: "first-light" });
      } else {
        status.textContent = "Correct. Keep going.";
      }
    });

    reset.addEventListener("click", () => {
      position = 0;
      input.value = "";
      status.textContent = "Pattern reset. Ready when you are.";
      api.emit("game_started", { game: "first-light" });
    });

    root.append(heading, instruction, patternLine, input, submit, reset, status);
    api.emit("game_started", { game: "first-light" });
  }
});
