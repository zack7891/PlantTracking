import * as Plants from "./plants.ts";
import type { Field, NewPlanting, Planting, Total } from "./plants.ts";

const KEY = "planttracking.v1";

/** Finds an element and checks it is the kind we expect, so a typo fails at once. */
function find<T extends HTMLElement>(id: string, kind: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof kind)) throw new Error(`#${id} is missing from the page`);
  return element;
}

const form = find("form", HTMLFormElement);
const fields: Record<Field, HTMLInputElement> = {
  plantType: find("plantType", HTMLInputElement),
  date: find("date", HTMLInputElement),
  acres: find("acres", HTMLInputElement),
};
const FIELDS: readonly Field[] = ["plantType", "date", "acres"];
const cancel = find("cancel", HTMLButtonElement);
const year = find("year", HTMLSelectElement);
const file = find("file", HTMLInputElement);
const toast = find("toast", HTMLDivElement);
const undoButton = find("undo", HTMLButtonElement);

// Made-up example plantings
const SAMPLE: readonly NewPlanting[] = [
  { plantType: "Potatoes", date: "2026-02-10", acres: 18 },
  { plantType: "Sweet corn", date: "2026-03-05", acres: 42.5 },
  { plantType: "Tomatoes", date: "2026-03-18", acres: 12 },
  { plantType: "Peanuts", date: "2026-04-22", acres: 60 },
  { plantType: "Cotton", date: "2026-05-06", acres: 85 },
  { plantType: "Sweet corn", date: "2026-08-14", acres: 20 },
  { plantType: "Strawberries", date: "2026-10-08", acres: 9.5 },
];

let plantings = load();
let editing: string | null = null;

/* ---------- saving ---------- */

/** Saved data could be from anywhere, so each record is checked again on the way in. */
function load(): Planting[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.flatMap((item: unknown): Planting[] => {
      if (typeof item !== "object" || item === null) return [];
      const { plantType, date, acres } = item as Record<string, unknown>;
      const result = Plants.check({ plantType: String(plantType), date: String(date), acres: String(acres) });
      return result.ok ? [withId(result.value)] : [];
    });
  } catch {
    return [];
  }
}

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(plantings));
  } catch {
    find("storage", HTMLParagraphElement).textContent =
      "This browser is not letting PlantTracking save. Export your records before you close this page.";
  }
}

function withId(planting: NewPlanting): Planting {
  return { ...planting, id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) };
}

/* ---------- drawing ---------- */

function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = "", cls = ""): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = cls;
  return element;
}

const number = (value: number): string => value.toLocaleString("en-US", { maximumFractionDigits: 4 });
const acresText = (value: number): string => `${number(value)} ${value === 1 ? "acre" : "acres"}`;
const dateText = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });

function drawBars(id: string, totals: readonly Total[], direction: "width" | "height"): void {
  const most = Math.max(...totals.map((t) => t.acres), 0);
  find(id, HTMLUListElement).replaceChildren(...totals.map((total) => {
    const item = make("li");
    const track = make("span", "", "track"), bar = make("i");
    bar.style[direction] = most ? `${(100 * total.acres) / most}%` : "0";
    track.append(bar);
    item.append(make("span", total.label, "name"), track, make("span", total.acres ? number(total.acres) : "", "value"));
    return item;
  }));
}

function draw(): void {
  const years = Plants.yearsIn(plantings);
  const chosen = years.includes(year.value) ? year.value : "";
  year.replaceChildren(new Option("All years", ""), ...years.map((y) => new Option(y, y)));
  year.value = chosen;
  find("filter", HTMLDivElement).hidden = years.length < 2;

  const shown = Plants.newestFirst(chosen ? plantings.filter((p) => p.date.startsWith(chosen)) : plantings);
  const crops = Plants.byCrop(shown), empty = plantings.length === 0;
  find("empty", HTMLDivElement).hidden = !empty;
  find("filled", HTMLDivElement).hidden = empty;
  find("stat-acres", HTMLElement).textContent = number(Plants.totalAcres(shown));
  find("stat-crops", HTMLElement).textContent = String(crops.length);
  find("stat-count", HTMLElement).textContent = String(shown.length);
  drawBars("crops", crops, "width");
  drawBars("months", Plants.byMonth(shown), "height");
  find("known", HTMLDataListElement).replaceChildren(...Plants.byCrop(plantings).map((crop) => new Option(crop.label)));

  find("list", HTMLUListElement).replaceChildren(...shown.map((planting) => {
    const item = make("li"), text = make("div"), actions = make("div", "", "acts");
    text.append(make("h3", planting.plantType), make("p", `${acresText(planting.acres)} · ${dateText(planting.date)}`));
    const edit = make("button", "Edit"), remove = make("button", "Delete");
    edit.type = remove.type = "button";
    edit.setAttribute("aria-label", `Edit: ${planting.plantType}, ${dateText(planting.date)}`);
    remove.setAttribute("aria-label", `Delete: ${planting.plantType}, ${dateText(planting.date)}`);
    edit.addEventListener("click", () => startEdit(planting));
    remove.addEventListener("click", () => {
      if (editing === planting.id) resetForm();
      change(plantings.filter((p) => p.id !== planting.id), `Deleted ${planting.plantType}.`, true);
    });
    actions.append(edit, remove);
    item.append(text, actions);
    return item;
  }));
  for (const id of ["export", "clear"]) find(id, HTMLButtonElement).disabled = empty;
}

/* ---------- changes and undo ---------- */

let timer: number | undefined;
let undo: (() => void) | null = null;

function say(text: string, back: (() => void) | null = null): void {
  clearTimeout(timer);
  undo = back;
  find("toast-text", HTMLSpanElement).textContent = text;
  undoButton.hidden = !back;
  toast.hidden = false;
  timer = window.setTimeout(() => { toast.hidden = true; }, back ? 8000 : 3500);
}

function change(next: Planting[], message: string, canUndo = false): void {
  const before = plantings;
  plantings = next;
  save();
  draw();
  say(message, canUndo ? () => { plantings = before; save(); draw(); } : null);
}

undoButton.addEventListener("click", () => { undo?.(); toast.hidden = true; });

/* ---------- form ---------- */

function showErrors(errors: Plants.Errors): void {
  for (const field of FIELDS) {
    const message = find(`${field}-error`, HTMLParagraphElement), text = errors[field];
    message.textContent = text ?? "";
    message.hidden = !text;
    fields[field].setAttribute("aria-invalid", String(Boolean(text)));
  }
  const first = FIELDS.find((field) => errors[field]);
  if (first) fields[first].focus();
}

function resetForm(): void {
  editing = null;
  form.reset();
  const now = new Date();
  fields.date.value = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
  find("form-title", HTMLHeadingElement).textContent = "Add a planting";
  find("save", HTMLButtonElement).textContent = "Save planting";
  cancel.hidden = true;
  showErrors({});
}

function startEdit(planting: Planting): void {
  editing = planting.id;
  fields.plantType.value = planting.plantType;
  fields.date.value = planting.date;
  fields.acres.value = String(planting.acres);
  find("form-title", HTMLHeadingElement).textContent = "Edit planting";
  find("save", HTMLButtonElement).textContent = "Save changes";
  cancel.hidden = false;
  showErrors({});
  form.scrollIntoView({ block: "center" });
  fields.plantType.focus({ preventScroll: true });
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const result = Plants.check({ plantType: fields.plantType.value, date: fields.date.value, acres: fields.acres.value });
  if (!result.ok) return showErrors(result.errors);
  const id = editing;
  const exists = plantings.some((p) => p.id === id);
  if (!result.value.date.startsWith(year.value)) year.value = ""; // do not hide what was just saved
  resetForm();
  if (exists) change(plantings.map((p) => (p.id === id ? { ...p, ...result.value } : p)), "Changes saved.");
  else change([...plantings, withId(result.value)], `Added ${result.value.plantType}.`);
});
cancel.addEventListener("click", resetForm);
year.addEventListener("change", draw);

/* ---------- files ---------- */

find("sample", HTMLButtonElement).addEventListener("click", () => { resetForm(); change(SAMPLE.map(withId), "Sample plantings loaded.", true); });
find("clear", HTMLButtonElement).addEventListener("click", () => { resetForm(); change([], "All plantings deleted.", true); });

find("export", HTMLButtonElement).addEventListener("click", () => {
  const link = make("a");
  link.href = URL.createObjectURL(new Blob([Plants.toCsv(plantings)], { type: "text/csv" }));
  link.download = "plants.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

find("import", HTMLButtonElement).addEventListener("click", () => file.click());
file.addEventListener("change", async () => {
  const chosen = file.files?.[0];
  if (!chosen) return;
  try {
    const { plantings: rows, badRows } = Plants.fromCsv(await chosen.text());
    const fresh = Plants.notYetSaved(rows, plantings), notes = [`Added ${fresh.length}.`];
    if (rows.length > fresh.length) notes.push(`${rows.length - fresh.length} already saved.`);
    if (badRows.length) notes.push(`Skipped row${badRows.length > 1 ? "s" : ""} ${badRows.slice(0, 5).join(", ")}${badRows.length > 5 ? " and more" : ""}: check the values.`);
    change([...plantings, ...fresh.map(withId)], notes.join(" "), fresh.length > 0);
  } catch (error) {
    say(error instanceof Error ? error.message : "That file could not be read.");
  }
  file.value = "";
});

resetForm();
draw();
