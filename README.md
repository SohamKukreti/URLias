# URLias

<img src="assets/icon128.png" width="100" align="center" alt="URLias Icon">

URLias is a browser extension that lets you quickly navigate to your favorite websites using simple aliases. By typing a predefined alias (like `gh`) in your browser's address bar, you can instantly jump to the corresponding URL (e.g., `https://github.com`). It even supports wildcard matching, so if you type an alias followed by extra text (for example, `gh user`), URLias will automatically append the extra text as a new path segment (resulting in `https://github.com/user`).

URLias works in Firefox and in Chromium based browsers such as Chrome, Edge and Brave. It needs version 121 or newer of Firefox or Chromium.

## Screenshots

Type `go`, a space, then an alias in the address bar. Here `gh` opens GitHub:

![Typing "go gh" in the Chrome address bar shows the URLias suggestions, and pressing Enter opens github.com](assets/screenshots/demo.gif)

<table>
  <tr>
    <td align="center" valign="top">
      <img src="assets/screenshots/popup.png" width="300" alt="The URLias toolbar popup with the Set Alias form, the saved aliases list, the search trigger word and collections"><br>
      <sub>Toolbar popup</sub>
    </td>
    <td align="center" valign="top">
      <img src="assets/screenshots/options.png" width="460" alt="The URLias options page with alias management, collections, extension settings and usage statistics"><br>
      <sub>Options page</sub>
    </td>
  </tr>
</table>

## Features

- **Quick Navigation:** Jump directly to a website using a simple alias.
- **Wildcard Matching:** Automatically append additional path segments to the base URL.
- **Omnibox Integration:** Use your browser's address bar for easy access.
- **Custom Search Trigger:** Set a custom keyword (e.g., 'search', 'find') to trigger site-specific or global search from the omnibox.
- **Collections:** Group multiple aliases together and open all sites in a collection with a single command.
- **Persistent Storage:** Aliases and collections are stored using the browser's sync storage, making them available across devices.
- **Simple UI:** Add, edit, and delete aliases and collections via a user-friendly popup interface.


## Installation

1. **Clone or Download the Repository:**

   ```bash
   git clone https://github.com/SohamKukreti/URLias.git
   ```

2. **Load the Extension in Your Browser:**

   - **Chrome, Edge or Brave:**
     - Navigate to `chrome://extensions/`.
     - Enable "Developer mode".
     - Click "Load unpacked" and select the directory where you cloned/downloaded URLias.

   - **Firefox:**
     - Navigate to `about:debugging#/runtime/this-firefox`.
     - Click "Load Temporary Add-on" and select the `manifest.json` file from the URLias directory.
     - Firefox removes temporary add-ons when it closes, so load URLias again after a restart. Your aliases are kept.

3. **Set Up Your Aliases and Collections:**

   - Click on the URLias icon to open the popup.
   - Enter an alias and its corresponding URL (e.g., `gh` and `https://github.com`).
   - Save your alias. You can now use the alias directly in your browser's address bar.
   - To create a collection, enter a collection name, add aliases using the tag input, and save. Collections let you open multiple sites at once.
   - You can also set a custom search trigger word in the popup (e.g., 'search', 'find', 'lookup').


## Usage

### Navigating Using Aliases

- In your browser’s address bar, type your alias (e.g., `gh`).
- If you add extra text (e.g., `gh user`), the extension appends the extra text to the saved URL (resulting in `https://github.com/user`).

### Using the Search Trigger

- You can set a custom search trigger word (e.g., `search`, `find`, `lookup`) in the popup.
- To search a site, type: `go <alias> <search trigger> <your query>` (e.g., `go gh search openai`).
- If the alias supports site search, it will use the site’s search; otherwise, it will default to Google search.

### Using Collections

- Create a collection in the popup by entering a collection name and adding aliases.
- To open all sites in a collection, type the collection name in the omnibox (e.g., `go work`). Each site in the collection will open in a new tab.

### Managing Aliases and Collections

- **Adding:** Use the popup form to create a new alias or collection.
- **Editing:** Directly edit the URL in the list. Changes are saved automatically.
- **Deleting:** Click the delete button next to an alias or collection to remove it.

### Using Shortcuts

- Use `Ctrl+Shift+1/2/3` on Windows and Linux or `Control+Shift+1/2/3` (not Cmd) on Mac to quickly access your top 3 aliases.
- To change the shortcuts, open `chrome://extensions/shortcuts` in Chrome. In Firefox, open `about:addons`, click the gear icon and choose "Manage Extension Shortcuts".
- In case the shortcuts overlap with any of the pre-installed extension shortcuts/browser shortcuts, it is recommended to change them as described earlier.
- **Note:** The suggested keybinds are applied only to fresh installs. Users who already have URLias may have to use the extension settings of their browser to manually set them.

## Contributing

URLias is part of **OSDC Winter of Code 2026**. First-timers are welcome.

1. Read [CONTRIBUTING.md](CONTRIBUTING.md).
2. Pick an issue labelled [`woc`](https://github.com/SohamKukreti/URLias/issues?q=is%3Aissue+is%3Aopen+label%3Awoc) (start with [`good first issue`](https://github.com/SohamKukreti/URLias/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22)).
3. Get it assigned, then open a pull request.

## TODO

1. **Support for Streaming Services:**  
   Enable aliases that take users directly to their favorite movies or TV shows on platforms like Netflix, Hulu, Amazon Prime, etc. For example, allow commands like `netflix movie_name`