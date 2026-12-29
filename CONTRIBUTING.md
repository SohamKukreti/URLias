# Contributing to URLias

Thank you for helping! You do not need open-source experience. This guide takes you from zero to a merged pull request.

## 1. Pick an issue

- Look at the [open issues](https://github.com/SohamKukreti/URLias/issues).
- Each issue has a difficulty label:

  | Label | Who it is for |
  |---|---|
  | `easy` / `good first issue` | First-timers. Small, clear changes. |
  | `medium` | You know some JavaScript and the DOM. |
  | `hard` | Bigger changes across several files. |

- Found a bug or have an idea that has no issue yet? [Open an issue](https://github.com/SohamKukreti/URLias/issues/new/choose) first, so we can agree on it before you write code.

## 2. Ask for the issue

- Comment on the issue: "I would like to work on this."
- **Wait until the issue is assigned to you** before you start. This stops two people from doing the same work.
- Work on one or two issues at a time. Finish them before you ask for more.
- If you cannot finish, say so on the issue so someone else can take it. If an assigned issue has no activity for a long time, it can be given to someone else.

> **Taking part in an event such as OSDC Winter of Code?** Follow the event's own rules for claiming issues and scoring. For OSDC Winter of Code, claim issues on [woc.osdc.dev](https://woc.osdc.dev).

## 3. Set up the project

There is no build step. URLias is plain JavaScript, HTML and CSS.

```bash
# 1. Fork the repo on GitHub (the "Fork" button), then:
git clone https://github.com/<your-username>/URLias.git
cd URLias
git remote add upstream https://github.com/SohamKukreti/URLias.git

# 2. Make a branch for your issue
git checkout -b fix/42-short-name
```

Load the extension in Chrome (or Edge, Brave), version 121 or newer:

1. Open `chrome://extensions/`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `URLias` folder.
4. After you change a file, click the reload icon on the URLias card.

Load it in Firefox 121 or newer:

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and pick `manifest.json` in the `URLias` folder.
3. After you change a file, click **Reload** on the URLias card.
4. Firefox removes temporary add-ons when it closes. Load it again after a restart.

Try it: type `go` then a space in the address bar, then an alias.

### One codebase for both browsers

The same files run in Chrome and Firefox, so try your change in both.

- `manifest.json` names the background script twice. Chrome runs `service_worker` and ignores `scripts`. Firefox does the opposite. Chrome shows a warning about `background.scripts` for this. It is harmless.
- Write `chrome.*`, not `browser.*`. Firefox knows both names, but Chrome only knows `browser` since version 148.
- Keep the Firefox add-on id in `manifest.json`. Firefox stores the aliases under that id.

### Where things are

| File | What it does |
|---|---|
| `manifest.json` | Extension settings, permissions, omnibox keyword `go` |
| `scripts/background.js` | Background script: omnibox suggestions, navigation and shortcuts |
| `scripts/utility.js` | Shared logic: storage cache, alias handling, URL building |
| `scripts/storage.js` | Saves, renames and deletes aliases and collections (popup and options page) |
| `scripts/usageHistory.js` | Saves which aliases and collections were used on each day, for the statistics |
| `scripts/collectionEditor.js` | The "new collection" form (popup and options page) |
| `scripts/builtIns.js` | Built-in site search templates and default aliases |
| `scripts/popup.js`, `views/popup.html` | The toolbar popup |
| `scripts/options.js`, `views/options.html` | The full options page |
| `assets/` | CSS and icon |

### How to debug

- **Popup:** right-click the popup, then **Inspect**.
- **Options page:** open it, then press F12.
- **Background script:** in Chrome, click **service worker** on the URLias card at `chrome://extensions/`. In Firefox, click **Inspect** on the URLias card at `about:debugging#/runtime/this-firefox`.

## Tests

To run the tests, use Node.js 24 and npm from the repository root.
No browser or extension setup is needed.

```bash
npm ci
npm test
```

Run `npm test -- --reporter=verbose` to see each case. When changing URL
behavior, add an example with its expected URL in `tests/url.test.js`.
GitHub Actions runs the suite on every pull request.

## 4. Open a pull request

```bash
git add <files>
git commit -m "Fix: short description of the change"
git push origin fix/42-short-name
```

Then open a pull request on GitHub against `main`.

- Write `Fixes #<issue number>` in the description. This links the issue and closes it when the PR is merged. (`Closes #12` and `Resolves #12` also work.)
- Fill in the PR template: what changed and how you tested it. Add a screenshot for UI changes.
- Keep it small: one issue, one PR. Change only what the issue asks for.

Before you push, update your branch if `main` has moved:

```bash
git fetch upstream
git rebase upstream/main
```

## 5. Review

A maintainer reviews every PR. You will probably get change requests. That is normal and part of learning. Push new commits to the same branch; the PR updates by itself.

## Code style

- Use the style of the code around you: 2-space indent, double quotes, semicolons.
- Use `textContent`, not `innerHTML`, for text that comes from the user.
- Do not leave `console.log` lines behind.
- Commit messages start with `Fix:`, `Feature:`, `Docs:` or `Refactor:`.
- Submit your own work, and make sure you understand every line you send.

## Questions

Ask on the issue you are working on. Comments on issues and pull requests are the best place for questions.

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md).
