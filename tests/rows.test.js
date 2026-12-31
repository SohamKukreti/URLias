import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRow } from "../scripts/rows.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

// The few parts of a cloned row that createRow uses. Setting innerHTML fails.
function stubTemplate(type, fields) {
  const elements = Object.fromEntries(fields.map((name) => [name, {
    setAttribute(key, value) { this[key] = value; },
    set innerHTML(_html) { throw new Error("user text must not be set as HTML"); },
  }]));
  const row = {
    elements,
    querySelector: (selector) => elements[selector.slice(1)],
    querySelectorAll: (selector) => selector === `[data-${type}]` ? Object.values(elements) : [],
  };
  vi.stubGlobal("document", {
    getElementById: (id) => id === `${type}-template`
      ? { content: { firstElementChild: { cloneNode: () => row } } }
      : null,
  });
}

describe("list rows", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["alias", "alias-name", "alias-url"],
    ["collection", "collection-name", "collection-aliases"],
  ])("puts %s text in as plain text", (type, nameField, valueField) => {
    stubTemplate(type, [nameField, valueField, "delete-btn"]);
    const name = '<img src=x onerror="alert(1)">';
    const { elements } = createRow(type, name, "<b>value</b>");

    expect(elements[nameField].textContent).toBe(name);
    expect(elements[valueField].textContent).toBe("<b>value</b>");
    for (const element of Object.values(elements)) {
      expect(element[`data-${type}`]).toBe(name);
    }
  });

  it.each([
    ["popup", ["alias"]],
    ["options", ["alias", "collection"]],
  ])("the %s page has the templates it needs", (page, types) => {
    for (const type of types) {
      expect(read(`../views/${page}.html`)).toContain(`<template id="${type}-template">`);
    }
  });

  it("no script puts variables into innerHTML", () => {
    for (const file of readdirSync(new URL("../scripts/", import.meta.url))) {
      expect(read(`../scripts/${file}`), file).not.toMatch(/innerHTML\s*\+?=\s*(?:`[^`]*\$\{|[^"'`\s])/);
    }
  });
});
