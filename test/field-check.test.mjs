import test from "node:test";
import assert from "node:assert/strict";
import { checkOwner, checkDone, checkItem, usable } from "../dist/src/field-check.js";

// Placeholder and keyboard-mash text must never count as a checklist detail.
const JUNK = ["asdf", "jjjj", "123", "!!!", "hello", "test", "ok", "yes", "no", "idk", "whatever", "nothing", "abc", "xyz", "a", "lorem ipsum", "bla bla", "test test", "hello world", "kjhkjh", "sdfsdf sdfsdf"];

test("checklist details reject placeholder and mashed text", () => {
  for (const t of JUNK) {
    assert.ok(checkOwner(t), "owner accepted " + JSON.stringify(t));
    assert.ok(checkDone(t), "done-check accepted " + JSON.stringify(t));
    assert.ok(checkItem(t), "item accepted " + JSON.stringify(t));
    assert.equal(usable(checkOwner, t), "");
    assert.equal(usable(checkDone, t), "");
  }
});

test("checklist details accept real names, roles and checks", () => {
  for (const t of ["Aditya", "Sam (developer)", "The client", "Priya", "Raj", "QA", "Dev team", "João", "客户"]) assert.equal(checkOwner(t), "", t);
  for (const t of ["A test enquiry reaches the inbox", "Client approves the homepage", "Form sends email", "Page is live", "Priya signs off", "客户确认"]) assert.equal(checkDone(t), "", t);
  for (const t of ["Home page", "Contact form", "Logo", "FAQ", "SEO"]) assert.equal(checkItem(t), "", t);
  assert.equal(usable(checkOwner, "  Aditya "), "Aditya");
  assert.equal(usable(checkDone, ""), "");
  // Empty optional details are not an error, just not filled in.
  assert.equal(checkOwner(""), "");
  assert.equal(checkDone("   "), "");
});
