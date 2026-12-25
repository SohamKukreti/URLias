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

Load the extension in Chrome (or Edge, Brave):

1. Open `chrome://extensions/`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the `URLias` folder.
4. After you change a file, click the reload icon on the URLias card.

Try it: type `go` then a space in the address bar, then an alias.

> The `main` branch is for Chromium browsers. Firefox lives on the `firefox` branch for now.

### Where things are

| File | What it does |
|---|---|
| `manifest.json` | Extension settings, permissions, omnibox keyword `go` |
| `scripts/background.js` | Service worker: omnibox suggestions and navigation |
| `scripts/utility.js` | Shared logic: storage cache, alias handling, URL building |
| `scripts/storage.js` | Serialized storage helpers for popup, options, and background |
| `scripts/editor.js` | Shared row rendering, edit queue, and storage watcher |
| `scripts/collectionEditor.js` | The "new collection" form (popup and options page) |
| `scripts/builtIns.js` | Built-in site search templates and default aliases |
| `scripts/popup.js`, `views/popup.html` | The toolbar popup |
| `scripts/options.js`, `views/options.html` | The full options page |
| `assets/` | CSS and icon |

### How to debug

- **Popup:** right-click the popup, then **Inspect**.
- **Options page:** open it, then press F12.
- **Service worker:** on `chrome://extensions/`, click **service worker** on the URLias card.

## Tests

To run the URL tests, use Node.js 24 and npm from the repository root.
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
