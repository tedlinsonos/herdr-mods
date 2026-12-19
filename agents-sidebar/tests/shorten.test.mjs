// Answer key for the tag rule of the Agents list. Run: node --test 'agents-sidebar/tests/*.test.mjs'
import { test } from "node:test";
import assert from "node:assert/strict";
import { shorten } from "../mods/agents-sidebar/shorten.js";

const check = (names, expected, max) =>
  assert.deepEqual(Object.fromEntries(shorten(names, max)), Object.fromEntries(names.map((n, i) => [n, expected[i]])));

// A part that all names share is dropped; the longest unique part is kept.
test("machines with a shared prefix part", () => {
  check(["user-laptop", "user-p358", "user-p620"], ["laptop", "p358", "p620"]);
});

// With no separators, a shared character prefix is cut.
test("machines with no separators", () => {
  check(["userlaptop", "userp358"], ["laptop", "p358"]);
});

// A shared domain is dropped; a one-digit piece stays with its word.
test("fully qualified names", () => {
  check(["dev1.corp.example.com", "dev2.corp.example.com", "build.corp.example.com"], ["dev1", "dev2", "build"]);
});

// A hex serial gives its shortest unique suffix of 3 or more characters.
test("hex serials keep their end", () => {
  check(["dev-0123456789AB", "dev-01234567F001"], ["…9AB", "…001"]);
});

// When 3 characters of the end are not unique, the suffix grows.
test("serial suffix grows until unique", () => {
  check(["ci-0123456789AB", "ci-0123456779AB"], ["…89AB", "…79AB"]);
});

// A MAC address is one code, without its colons.
test("MAC addresses are one code", () => {
  check(["lab-01:23:45:67:89:AB", "lab-01:23:45:67:F0:01"], ["…9AB", "…001"]);
});

// A set of one name has nothing to tell apart, so it gives no tag.
test("a set of one gives an empty tag", () => {
  check(["user-laptop"], [""]);
});

// Repos: longest unique part up to 8 letters, else first unique part, else a 3+ letter prefix.
const repos = ["pdsw-s2", "pdsw-tools-trafjam", "pdsw-package-player-dev-utils", "premerge-automation-virtual-testbeds",
  "qmk_userspace", "dotfiles", "herdr-mods", "magicmirror-nt", "Work"];
test("repos of today", () => {
  check(repos, ["s2", "trafjam", "package", "premerge", "qmk", "dotfiles", "herdr", "mag", "Work"]);
});

// A new repo that shares "tools" and the "p" start does not change trafjam.
test("a new pdf-tools repo", () => {
  check([...repos, "pdf-tools"], ["s2", "trafjam", "package", "premerge", "qmk", "dotfiles", "herdr", "mag", "Work", "pdf"]);
});

// A name with no unique part keeps its last part.
test("a name made only of shared parts", () => {
  check(["pdsw-s2", "pdsw-s2-old"], ["s2", "old"]);
});

// A case change splits a word; the longest part wins and keeps its case.
test("camelCase names", () => {
  check(["MagicMirror", "dotfiles"], ["Mirror", "dotfiles"]);
});

// A shared prefix is not cut when a name would keep fewer than 3 characters.
test("short remainders block the prefix cut", () => {
  check(["alpha", "alpine"], ["alpha", "alpine"]);
});

// With a limit of 4 (machine tags), a longer word is cut to its unique start.
test("a limit of 4 cuts long words", () => {
  check(["user-laptop", "user-p358", "user-p620"], ["lap", "p358", "p620"], 4);
});

// Worktree parts of one repo: long names are cut, short ones stay whole.
test("worktree parts of one repo", () => {
  check(["experiments", "scratch", "greenfield", "gunit-temp-isolation", "gunit-prod-tmp-paths"],
    ["exp", "scratch", "gre", "temp", "paths"]);
});
