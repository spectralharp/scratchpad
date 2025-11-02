import "./reset.css";
import "./style.css";

import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";
import { acceptCompletion } from "@codemirror/autocomplete";
import { basicSetup } from "codemirror";
import { catppuccinMacchiato } from "./catppuccin.js";
import { languages } from "@codemirror/language-data";
import { markdown } from "@codemirror/lang-markdown";

const appState = {
  _updated: false,
  get updated() { return this._updated; },
  set updated(value) {
    this._updated = value;
    const curr = appState.open ?? "";
    document.title = "scratchpad " + curr + (value ? " •" : "");
  },
  open : undefined,
  get storage() { return JSON.parse(localStorage.getItem("scratchpad-storage") ?? "{}"); },
  set storage(value) { localStorage.setItem("scratchpad-storage", JSON.stringify(value)); }
};

appState.updated = false;

const modal = (title, list) => new Promise((resolve, reject) => {
  document.getElementById("modalTitle").innerText = title;
  document.getElementById("modal").style.display = "flex";
  const input = document.getElementById("modalInput");

  if (list) {
    const datalist = document.getElementById("modalDatalist");
    datalist.innerHTML = "";
    for (const item of list) {
      const option = document.createElement("option");
      option.value = item;
      datalist.appendChild(option);
    }
  }

  input.focus();

  const onKeyDown = (e) => {
    if (e.key === "Escape" || e.key === "Enter") {
      document.getElementById("modal").style.display = "none";
      resolve(e.key === "Escape" ? "" : input.value);
      input.value = "";
      input.removeEventListener("keydown", onKeyDown);
      input.blur();
    }
  }

  input.addEventListener("keydown", onKeyDown);
});

const acceptComp = {
  key: "Tab",
  run: acceptCompletion,
}

const open = {
  key: "Mod-o",
  preventDefault: true,
  async run(view) {
    const name = await modal("open", Object.keys(appState.storage));
    const content = appState.storage[name] ?? "";
    if (!content) return;

    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content } });
    appState.open = name;
    appState.updated = false;

    view.focus();
  },
};

const save = {
  key: "Mod-s",
  preventDefault: true,
  async run(view) {
    const name = await modal("save as");
    if (!name) return;

    appState.storage = { ...appState.storage, [name]: view.state.doc.toString() };
    appState.open = name;
    appState.updated = false;

    view.focus();
  },
};

const onUpdate = EditorView.updateListener.of(update => {
  if (update.docChanged) {
    appState.updated = true;
  }
});

const view = new EditorView({
  doc: "",
  language: "markdown",
  extensions: [
    basicSetup,
    keymap.of([acceptComp, indentWithTab, open, save]),
    onUpdate,
    catppuccinMacchiato,
    markdown({
      codeLanguages: languages,
    }),
  ],
  parent: document.querySelector(".root"),
});

document.getElementById("open-btn").onclick = () => open.run(view);
document.getElementById("save-btn").onclick = () => save.run(view);
document.getElementById("clear-btn").onclick = () => {
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: "" } });
};

document.getElementById("eval-btn").onclick = () => {
  const from = view.state.selection.main.from;
  const to = view.state.selection.main.to;
  const selection = view.state.sliceDoc(from, to);
  const result = new Function('return ' + selection)(); // this is totally safe nothing can go wrong.  
  if (typeof result.then === "function") {
    Promise.resolve(result).then(res => {
      view.dispatch({ changes: { from, to, insert: "" + res } });
    });
    return;
  }
  view.dispatch({ changes: { from, to, insert: "" + result } });
};
