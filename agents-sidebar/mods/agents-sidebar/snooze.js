// The snooze rule, for the Agents list and for the marks on spaces and tabs.
// agents-sidebar and agents-tabs each keep an identical copy of this file.
import { shared } from "herdr";

// A snooze holds the agent's `since` when it was snoozed. Looking at an agent leaves `since` alone; any
// state change (a prompt you send, or the agent on its own) moves it, so the label no longer matches.
export const SNOOZE = "herdr.snoozed";
export const groupedBySpace = () => shared("agents.sort") === "grouped";

// `label`: the agent's SNOOZE value. `fresh`: a click the core has not echoed yet, so it need not match `since`.
export function isSnoozed(a, label, fresh = false) {
  return !a.pinned && a.status === "idle" && label !== "" && (fresh || label === String(a.since));
}

const busy = status => status === "working" || status === "blocked" || status === "error";

// The tab and space ids where every agent is snoozed (at least one agent). Grouped view ignores
// snoozes, so it marks nothing. Helpers nest under their agent as in AgentList.rows(): a busy
// helper keeps its agent out of "Snoozed", and an unpinned helper does not count by itself.
export function snoozedPlaces(list, all) {
  const tabs = new Set(), spaces = new Set();
  if (groupedBySpace()) return { tabs, spaces };
  const label = new Map(all.map(k => [k.address, k.labels?.[SNOOZE] ?? ""]));
  const kids = new Map();
  for (const k of all) if (k.parent && k.state === "live") kids.set(k.parent, [...(kids.get(k.parent) ?? []), k]);
  const below = address => (kids.get(address) ?? []).flatMap(k => [k, ...below(k.address)]);
  const helpers = new Map(list.map(a => [a.address, below(a.address)]));
  const nested = new Set([...helpers.values()].flat().map(k => k.address));
  const tab = new Map(), space = new Map(); // id -> every agent seen so far is snoozed
  for (const a of list) {
    if (nested.has(a.address) && !a.pinned) continue;
    const on = !helpers.get(a.address).some(k => busy(k.status)) && isSnoozed(a, label.get(a.address) ?? "");
    tab.set(a.tab, (tab.get(a.tab) ?? true) && on);
    space.set(a.space, (space.get(a.space) ?? true) && on);
  }
  for (const [id, on] of tab) if (on) tabs.add(id);
  for (const [id, on] of space) if (on) spaces.add(id);
  return { tabs, spaces };
}
