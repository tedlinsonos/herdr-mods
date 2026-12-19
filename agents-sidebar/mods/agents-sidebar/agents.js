import { div, image, svg } from "gpui-kit";
import { h_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, machines, hc, run, setAgentOrder, window, layoutOptions, exec, shared } from "herdr";
import { SNOOZE, groupedBySpace, isSnoozed } from "./snooze.js";
import { shorten } from "./shorten.js";
import { SPACE_GIT } from "./spaces.js";

const rank = { blocked: 4, done: 3, working: 2, idle: 1 };
const urgency = status => rank[status] ?? 0;
const sections = { blocked: "Needs you", done: "Done", working: "Working", idle: "Idle", snoozed: "Snoozed" };

// Keep the same title rules as the shipped Agents list.
const clean = s => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

function labelsFor(list) {
  const leads = new Map();
  for (const pane of panes()) {
    if (!pane.terminal) continue;
    const lead = leads.get(pane.tab);
    if (!lead || (!lead.program?.agent && (pane.program?.agent || (!lead.focused && pane.focused)))) leads.set(pane.tab, pane);
  }
  const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
  const counts = new Map();
  for (const a of list) counts.set(a.tab, (counts.get(a.tab) ?? 0) + 1);
  const labels = new Map();
  const seen = new Map();
  for (const a of list) {
    const tab = tabs.get(a.tab);
    const many = counts.get(a.tab) > 1;
    const lead = many ? a : leads.get(a.tab);
    const program = lead?.program?.name;
    const live = clean(lead?.title);
    const path = /^[~/]|^[A-Za-z]:\\/.test((lead?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
    const telling = live && live !== (lead?.terminal ?? lead?.address) && live !== program && !path && !live.includes("@") && live.toLowerCase() !== lead?.program?.key;
    const label = tab ? ((tab.name === program || !tab.named || many) && telling ? live : tab.name) : a.title || a.program?.name || "";
    const detail = /^\d+$/.test(label) ? null : label;
    const key = JSON.stringify([a.space_name, detail]);
    seen.set(key, (seen.get(key) ?? 0) + 1);
    labels.set(a.address, { label, detail, key });
  }
  for (const entry of labels.values()) {
    if (entry.detail === null && seen.get(entry.key) > 1) entry.detail = entry.label;
  }
  return labels;
}

// A worktree space's own part: its name after the repo's ("pdsw-s2.gunit-x" -> "gunit-x"), else its branch.
function worktreePart(name, g) {
  const rest = name.startsWith(g.repo) ? name.slice(g.repo.length).replace(/^[-_. /]+/, "") : name;
  return rest && rest !== g.repo ? rest : g.branch;
}
const norm = s => (s ?? "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// What leads a row, and the space tag after it: the repo's short name, plus a branch icon and the
// worktree part for a linked worktree. The worktree part is left out where the lead already says it.
function spaceTag(a, detail, short) {
  const g = short.git[a.space];
  const repo = short.repos.get(g?.repo ?? a.space_name) ?? "";
  if (!g?.linked) return { lead: detail ?? a.space_name, repo: detail ? repo : "", tree: null };
  const part = worktreePart(a.space_name, g);
  const lead = detail ?? part;
  return { lead, repo, tree: norm(lead).includes(norm(part)) ? "" : short.trees.get(g.repo)?.get(part) || part };
}

// The machine's icon and short name; null when there is only one machine.
function machineTag(t, a, short, host) {
  const name = short.machines.get(host) ?? "";
  return name ? h_flex().flex_none().gap(2).items_center().text_size(10.5).text_color(t.dim)
    .child(svg(`mods/workspace-chrome/${a.address.includes("/") ? "server" : "monitor"}.svg`).size(10).flex_none())
    .child(name) : null;
}

function age(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

function appIcon(program, size, t) {
  if (!program?.icon) return null;
  return program.tint
    ? svg(program.icon).size(size).flex_none().text_color(t.foreground)
    : image(program.icon).size(size).flex_none();
}

function mark(t, status, compact = false) {
  if (status === "blocked") return h_flex().h(18).px(compact ? 4 : 6).flex_none().items_center().justify_center().rounded(5)
    .bg(t.blocked + "26").text_color(t.blocked).text_size(10.5).font_semibold().child(compact ? "!" : "Needs you");
  const slot = h_flex().w(14).flex_none().items_center().justify_center();
  if (status === "working") return slot.child(svg("mods/workspace-chrome/spinner.svg").size(12).text_color(t.working).spin(900));
  const dot = div().size(7).rounded_full();
  if (status === "idle") return slot.child(dot.border(1.5).border_color(t.idle ?? t.dim));
  return status === "done" ? slot.child(dot.bg(t.done)) : slot;
}

// Agent address -> helpers folded (true) or shown (false), as the person last chose. Read fresh
// each time: several copies of this mod share the store, and none may write over another's click.
function helperChoices() {
  try {
    const value = JSON.parse(localStorage.getItem("helpers.folded") ?? "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
const saveHelperChoices = choices => localStorage.setItem("helpers.folded", JSON.stringify(choices));

export class AgentList {
  constructor(cx, persist) {
    this.persist = persist;
    // Local agents have no machine/ prefix; label them with this host so same-named spaces stay apart.
    this.host = "local";
    exec("hostname", []).then(r => { if (r.code === 0 && r.stdout.trim()) { this.host = r.stdout.trim(); cx.notify(); } }).catch(() => {});
    this.idleOpen = localStorage.getItem("idle.open") === "true";
    this.snoozedOpen = localStorage.getItem("snoozed.open") === "true";
    this.snoozeOverride = new Map();
    this.clearing = new Set();
    this.folded = new Set();
    this.pendingPins = new Map();
    this.writingPins = new Set();
    this.restoringPins = new Set();
    try { this.changed = JSON.parse(localStorage.getItem("agents.changed") ?? "{}"); }
    catch { this.changed = {}; }
    if (!this.changed || typeof this.changed !== "object" || Array.isArray(this.changed)) this.changed = {};

    if (persist) cx.timer.every(30000, cx => { if (window()?.visible && agents().length) cx.notify(); });
  }

  restorePins(all) {
    const stored = localStorage.getItem("agents.pendingPins");
    if (!stored) return;
    let pins;
    try { pins = JSON.parse(stored); } catch { return; }
    if (!Array.isArray(pins) || !pins.length) return;

    const live = new Map(all.filter(terminal => terminal.state === "live").map(terminal => [terminal.address, terminal]));
    // The core's label is the confirmation, even if the write was sent earlier.
    const pending = pins.filter(address => {
      if (typeof address !== "string" || !address) return false;
      const terminal = live.get(address);
      if (!terminal || terminal.labels?.["herdr.pinned"]) {
        this.restoringPins.delete(address);
        return !terminal;
      }
      if (!this.restoringPins.has(address)) {
        this.restoringPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length !== pins.length) localStorage.setItem("agents.pendingPins", JSON.stringify(pending));
  }

  togglePin(agent, cx) {
    const request = this.pendingPins.get(agent.address);
    this.writePin(agent.address, !(request?.visible ? request.pinned : agent.pinned), cx);
  }

  writePin(address, pinned, cx) {
    const request = { pinned, accepted: false, visible: true };
    this.pendingPins.set(address, request);
    this.hovered = null;
    cx.notify();
    // The feedback can expire while an older request still holds up this one.
    cx.timer.after(4000, cx => {
      if (this.pendingPins.get(address) !== request) return;
      request.visible = false;
      if (request.accepted) this.pendingPins.delete(address);
      cx.notify();
    });

    // Use the same core label as terminal.pin, with a result we can check.
    // Serialize clicks on one row so a slow pin cannot overwrite a newer unpin.
    if (this.writingPins.has(address)) return;
    this.writingPins.add(address);
    cx.spawn(async cx => {
      try {
        for (let next = this.pendingPins.get(address); next; next = this.pendingPins.get(address)) {
          let accepted = false;
          try {
            const result = await hc(["label", address, `herdr.pinned=${next.pinned ? "1" : ""}`]);
            accepted = result.code === 0;
          } catch {}
          if (this.pendingPins.get(address) !== next) continue;
          if (accepted && next.visible) next.accepted = true;
          else this.pendingPins.delete(address);
          cx.notify();
          break;
        }
      } finally {
        this.writingPins.delete(address);
      }
    });
  }

  writeSnooze(address, value, cx) {
    this.snoozeOverride.set(address, value);
    this.hovered = null;
    cx.notify();
    cx.timer.after(4000, cx => { if (this.snoozeOverride.get(address) === value) { this.snoozeOverride.delete(address); cx.notify(); } });
    hc(["label", address, `${SNOOZE}=${value}`]).catch(() => {});
  }

  // The core keeps a label until it is cleared, so clear a stale one once.
  clearStaleSnooze(address) {
    if (!this.persist || this.clearing.has(address)) return;
    this.clearing.add(address);
    hc(["label", address, `${SNOOZE}=`]).catch(() => {}).finally(() => this.clearing.delete(address));
  }

  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const status = a.status === "done" ? "idle" : a.status;
      const previous = this.changed[a.address];
      if ((previous?.s ?? previous?.status) === status) continue;
      this.changed[a.address] = { s: status, at: now };
      dirty = true;
    }
    if (!dirty) return;
    const addresses = new Set(list.map(a => a.address));
    for (const [address, entry] of Object.entries(this.changed)) {
      if (!addresses.has(address) && now - entry.at > 30 * 86400000) {
        delete this.changed[address];
      }
    }
    // A fold outlives its agent only as long as the agent's age record does.
    if (this.persist) {
      const choices = helperChoices();
      const stale = Object.keys(choices).filter(a => !addresses.has(a) && !(a in this.changed));
      if (stale.length) { for (const a of stale) delete choices[a]; saveHelperChoices(choices); }
    }
    if (this.persist) localStorage.setItem("agents.changed", JSON.stringify(this.changed));
  }

  row(t, a, { label, detail }, members, now, byPriority, folded, forced, snooze, short) {
    const toggle = (_e, cx) => {
      cx.stop_propagation();
      saveHelperChoices({ ...helperChoices(), [a.address]: !folded });
      cx.notify();
    };
    const duration = age(now - this.changed[a.address].at);
    const machine = a.address.includes("/") ? a.address.split("/")[0] : this.host;
    const pic = appIcon(a.program, 15, t);
    const full = byPriority || a.pinned;
    const tag = full ? spaceTag(a, detail, short) : null;
    const title = full ? tag.lead || label : detail ?? (/^\d+$/.test(label) ? a.program?.name || label : label);
    const host = full ? machineTag(t, a, short, machine) : null;
    const helperStatus = members.reduce((top, kid) => urgency(kid.status) > urgency(top) ? kid.status : top, null);
    return h_flex().id(`agent-${a.address}`).h(30).px(8).gap(7).rounded(7).flex_none().items_center()
      .when(a.focused, el => el.bg(t.selected))
      .hover(s => s.bg(t.hover)).cursor_pointer()
      .tooltip([a.space_name, detail, machine].filter(Boolean).join(" · "))
      .on_hover((over, cx) => {
        if (over) this.hovered = a.address;
        else if (this.hovered === a.address) this.hovered = null;
        cx.notify();
      })
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .when(Boolean(pic), el => el.child(div().id(`agent-icon-${a.address}`).flex_none().child(pic)
        .when(members.length > 0 && !forced, icon => icon.on_click(toggle))))
      .child(h_flex().flex_1().min_w(0).items_center().gap(6)
        .child(div().flex_1().min_w(0).truncate().text_color(a.status === "idle" && !a.focused ? t.muted : t.foreground).child(title))
        .when(Boolean(tag && (tag.repo || tag.tree !== null)), el => el.child(h_flex().flex_none().max_w(110).min_w(0).items_center().gap(1)
          .text_size(11).text_color(t.dim)
          .when(Boolean(tag.repo), el => el.child(div().flex_none().child(tag.repo)))
          .when(tag.tree !== null, el => el.child(svg("mods/workspace-chrome/branch.svg").size(11).flex_none())
            .when(Boolean(tag.tree), el => el.child(div().min_w(0).truncate().child(tag.tree)))))))
      // In grouped mode the space header names the machine; pinned rows sit under "Pinned", so they keep it.
      .when(Boolean(host), el => el.child(host))
      .when(members.length > 0, el => el.child(h_flex().id(`helper-fold-${a.address}`).gap(2).flex_none().items_center()
        .text_size(11.5).text_color(folded ? t[helperStatus] ?? t.dim : t.dim)
        .when(!forced, btn => btn.h(18).px(3).rounded(4).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(toggle).tooltip(folded ? "Show helpers" : "Hide helpers"))
        .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11))
        .when(folded, btn => btn.child(String(members.length)))))
      .when(this.hovered === a.address && Boolean(snooze), el => el.child(
        div().id(`snooze-${a.address}`).p(2).rounded(4).flex_none().text_color(t.dim).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground))
          .tooltip(snooze?.on ? "Unsnooze" : "Snooze until it changes")
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.writeSnooze(a.address, snooze.on ? "" : String(a.since ?? ""), cx);
          })
          .child(svg(`mods/workspace-chrome/${snooze?.on ? "x" : "clock"}.svg`).size(13))))
      .when(this.hovered === a.address, el => el.child(
        div().id(`pin-${a.address}`).p(2).rounded(4).flex_none().text_color(t.dim).cursor_pointer()
          .hover(s => s.bg(t.hover).text_color(t.foreground))
          .tooltip(a.pinned ? "Unpin" : "Pin to the top")
          .on_click((_e, cx) => {
            cx.stop_propagation();
            this.togglePin(a, cx);
          })
          .child(svg(`mods/workspace-chrome/${a.pinned ? "pin-off" : "pin"}.svg`).size(13))))
      .when(this.hovered !== a.address, el => el.child(div().flex_none().text_size(11.5).text_color(t.dim).child(duration)))
      .child(mark(t, a.status, byPriority && !a.pinned));
  }

  // A grouped header's space: the repo's short name, a branch icon and the whole worktree part.
  spaceHeading(t, a, short) {
    const g = short.git[a.space];
    if (!g?.linked) return div().font_medium().min_w(0).truncate().child(a.space_name);
    const repo = short.repos.get(g.repo) ?? "";
    return h_flex().min_w(0).gap(1).items_center().font_medium()
      .when(Boolean(repo), el => el.child(div().flex_none().child(repo)))
      .child(svg("mods/workspace-chrome/branch.svg").size(11).flex_none())
      .child(div().min_w(0).truncate().child(worktreePart(a.space_name, g)));
  }

  subRow(t, parent, { terminal: k, status, lines }, shown, listed, byPriority) {
    const pic = appIcon(k.program, 14, t);
    return h_flex().id(`helper-${parent}-${k.address}`).h(26).pl(28).pr(8).rounded(7).flex_none().items_center()
      .when(k.address === shown, el => el.bg(t.selected)).hover(s => s.bg(t.hover)).cursor_pointer()
      .on_click(() => run(listed.has(k.address) ? "pane.focus" : "terminal.peek", { terminal: k.address }))
      .children(lines.map(line => div().self_start().mt(-4).w(9).h(17).mr(4).flex_none()
        .when(Boolean(line), el => el.border_l(1.5).border_color(t.input))
        .when(line === "└" || line === "├", el => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), el => el.child(div().mr(8).child(pic)))
      .child(div().flex_1().min_w(0).truncate().text_color(k.address === shown ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .child(mark(t, status, byPriority));
  }

  rows(t, rail) {
    const all = terminals();
    if (this.persist) this.restorePins(all);
    const list = agents().map(agent => {
      const request = this.pendingPins.get(agent.address);
      if (!request?.visible) return agent;
      if (request.accepted && agent.pinned === request.pinned) {
        this.pendingPins.delete(agent.address);
        return agent;
      }
      return { ...agent, pinned: request.pinned };
    });
    const listed = new Map(list.map(a => [a.address, a.status]));
    const families = new Map();
    for (const k of all) {
      if (!k.parent || k.state !== "live") continue;
      if (!families.has(k.parent)) families.set(k.parent, []);
      families.get(k.parent).push(k);
    }
    const tree = (parent, lead = []) => {
      const members = families.get(parent) ?? [];
      return members.flatMap((k, i) => {
        const last = i === members.length - 1;
        const status = listed.get(k.address) ?? (k.status === "error" ? "blocked" : k.status === "done" ? "idle" : k.status);
        return [{ terminal: k, status, lines: [...lead, last ? "└" : "├"] }, ...tree(k.address, [...lead, last ? "" : "│"])];
      });
    };
    const helpers = new Map(list.map(a => [a.address, tree(a.address)]));
    const nested = new Set([...helpers.values()].flatMap(ks => ks.map(k => k.terminal.address)));
    const status = a => [a.status, ...helpers.get(a.address).map(k => k.status === "done" ? "idle" : k.status)]
      .reduce((top, next) => urgency(next) > urgency(top) ? next : top, null);
    const now = Date.now();
    this.track(list, now);
    const top = list.filter(a => rail || a.pinned || !nested.has(a.address)).map(a => ({ agent: a, state: status(a) }));
    const byPriority = !groupedBySpace();
    if (byPriority) top.sort((a, b) => urgency(b.state) - urgency(a.state)
      || this.changed[b.agent.address].at - this.changed[a.agent.address].at
      || b.agent.seq - a.agent.seq);
    const labelOf = new Map(all.map(k => [k.address, k.labels?.[SNOOZE] ?? ""]));
    for (const item of top) {
      const a = item.agent;
      const stored = labelOf.get(a.address) ?? "";
      const value = this.snoozeOverride.has(a.address) ? this.snoozeOverride.get(a.address) : stored;
      if (this.snoozeOverride.get(a.address) === stored) this.snoozeOverride.delete(a.address);
      const idle = a.status === "idle";
      // Grouped mode ignores snoozes; a busy helper keeps its agent out of "Snoozed".
      item.snoozed = byPriority && item.state === "idle" && isSnoozed(a, value, this.snoozeOverride.has(a.address));
      if (stored !== "" && !this.snoozeOverride.has(a.address) && stored !== String(a.since ?? "")) this.clearStaleSnooze(a.address);
      // An agent with no `since` (older remote cores) has nothing to compare, so it offers no snooze.
      item.snooze = byPriority && !a.pinned && idle && item.state === "idle" && a.since != null ? { on: item.snoozed } : null;
    }
    const pinned = top.filter(item => item.agent.pinned);
    const rest = top.filter(item => !item.agent.pinned && !item.snoozed);
    const snoozed = top.filter(item => item.snoozed);

    const ordered = [...pinned, ...rest, ...snoozed];
    setAgentOrder(ordered.map(({ agent }) => agent.address));
    // A fixed cell centered in the rail: the rail is wider where window buttons sit above it.
    if (rail) return ordered.map(({ agent: a }, i) => h_flex().flex_none().justify_center().child(h_flex().id(`agent-${a.address}`).w(36).h(26).px(1).gap(3)
      .rounded(6).flex_none().items_center().when(a.focused, el => el.bg(t.selected)).hover(s => s.bg(t.hover))
      .tooltip(`${a.space_name} · ${a.tab_name}`).on_click(() => run("pane.focus", { pane: a.pane }))
      .child(h_flex().flex_1().min_w(0).justify_end().child(appIcon(a.program, 15, t) ?? div().text_color(a.focused ? t.foreground : t.muted).child(String(i + 1))))
      .child(mark(t, a.status, true))));

    const titles = labelsFor(ordered.map(({ agent }) => agent));
    const git = shared(SPACE_GIT) ?? {};
    // A worktree part is compared with the other worktrees of its repo.
    const parts = new Map();
    for (const s of spaces()) {
      const g = git[s.id];
      if (!g?.linked) continue;
      if (!parts.has(g.repo)) parts.set(g.repo, new Set());
      parts.get(g.repo).add(worktreePart(s.name, g));
    }
    // Short tags compare every repo and every known machine, not only the rows shown, so a tag
    // does not change when an agent comes or goes. A set of one gives "" (no tag).
    const short = {
      git,
      repos: shorten([...new Set(spaces().map(s => git[s.id]?.repo ?? s.name))]),
      trees: new Map([...parts].map(([repo, names]) => [repo, shorten([...names])])),
      machines: shorten([...new Set([this.host, ...machines().filter(m => !m.temporary).map(m => m.name ?? this.host)])], 4),
    };
    const shown = focused()?.agent;
    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", members: pinned }] : [];
    for (const item of [...rest, ...snoozed]) {
      const { agent, state } = item;
      const section = item.snoozed ? "snoozed" : state ?? "idle";
      const id = byPriority ? `status-${section}` : `space-${agent.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(item);
      else groups.push({ id, label: byPriority ? sections[section] : agent.space_name, space: byPriority ? null : agent, members: [item], state: byPriority ? section : null });
    }
    return groups.flatMap(({ id, label, space, members, state }) => {
      const idle = state === "idle" || state === "snoozed";
      const open = state === "snoozed" ? this.snoozedOpen : idle ? this.idleOpen : !this.folded.has(id);
      const top = members.reduce((top, { agent }) => urgency(agent.status) > urgency(top) ? agent.status : top, null);
      const header = h_flex().id(`agent-section-${id}`).mt(4).h(26).px(8).gap(7).flex_none().items_center().text_size(11.5)
        .text_color(idle ? t.muted : t[state] ?? t.dim)
        .child(space ? this.spaceHeading(t, space, short) : div().font_medium().truncate().child(label))
        .when(byPriority || !open, el => el.child(div().text_color(t.dim).child(String(members.length))))
        .rounded(7).hover(s => s.bg(t.hover)).cursor_pointer()
        .on_click((_e, cx) => {
          if (state === "snoozed") {
            this.snoozedOpen = !open;
            if (this.persist) localStorage.setItem("snoozed.open", String(this.snoozedOpen));
          } else if (idle) {
            this.idleOpen = !open;
            if (this.persist) localStorage.setItem("idle.open", String(this.idleOpen));
          } else if (open) this.folded.add(id);
          else this.folded.delete(id);
          cx.notify();
        })
        .child(div().flex_1())
        // The machine sits apart from the space name, so a long name cannot push it out.
        .when(Boolean(space), el => el.child(machineTag(t, space, short, space?.address.includes("/") ? space.address.split("/")[0] : this.host)))
        .when(!open && !byPriority && top && top !== "idle", el => el.child(mark(t, top, true)))
        .when(!open || idle, el => el.child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(13).text_color(t.dim)));
      const choices = helperChoices();
      return [header, ...(open ? members.flatMap(({ agent: a, snooze }) => {
        const kids = helpers.get(a.address);
        const forced = kids.some(k => k.status === "blocked");
        // Until the person chooses, the layout's option decides; a helper that needs you always shows.
        const folded = (choices[a.address] ?? layoutOptions().helpers === "folded") && !forced;
        return [this.row(t, a, titles.get(a.address), kids, now, byPriority, folded, forced, snooze, short),
          ...(folded ? [] : kids.map(k => this.subRow(t, a.address, k, shown, listed, byPriority)))];
      }) : [])];
    });
  }
}
