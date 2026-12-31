/* ---------- rows for the alias and collection lists ---------- */

// Copies the row from the page's <template> and fills in the user's text.
// `type` is "alias" or "collection". textContent never runs text as HTML, so
// a name like "<img src=x>" shows as it was typed.
export function createRow(type, name, value) {
  const template = document.getElementById(`${type}-template`);
  const row = template.content.firstElementChild.cloneNode(true);

  // The buttons and editable fields use this to know which entry they belong to
  row.querySelectorAll(`[data-${type}]`).forEach((element) => {
    element.setAttribute(`data-${type}`, name);
  });
  row.querySelector(`.${type}-name`).textContent = name;
  row.querySelector(type === "alias" ? ".alias-url" : ".collection-aliases").textContent = value;
  return row;
}
