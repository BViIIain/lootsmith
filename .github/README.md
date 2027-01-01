# Lootsmith source code

Lootsmith is a free companion app for Path of Exile 2: a loot filter maker, an in-game price check and gear check, live market prices, guides and a crafting simulator.

**Just want to use it?** [Download the Windows app](https://github.com/BViIIain/lootsmith-releases/releases/latest) or open the browser version at [lootsmith.app](https://lootsmith.app/app/).

## Run it from the source
You need Windows and [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

- `npm test` runs the checks.
- `npm run dist` builds the installer into `dist/`.

A copy run this way doesn't update itself. Close the installed Lootsmith first: both use the same port.

## What's where
| File | What it does |
|---|---|
| `app.js` | The desktop app: windows, hotkeys, copying the item under the mouse, updates |
| `server.js` | A small server on your own PC (127.0.0.1 only): saves the filter, reads the game's log |
| `index.html`, `help.js` | The main window |
| `overlay.html`, `card.html`, `afk.html`, `tips.js`, `pc-ui.js` | The in-game windows |
| `core.js` | Builds the loot filter |
| `pricecheck.js` | Reads copied items and searches the trade site |
| `exchange.js`, `update-prices.js` | Market prices and item lists |
| `mygear.js`, `craft.js`, `journal.js` | My gear, the crafting simulator, the character page |
| `boss-data.js` | The Bosses guide: where each boss is and what it drops |
| `map-data.js` | The Map content guide: how to play each kind of map content and what it gives |
| `test.js` | The checks |
| `web/`, `tools/build-web.js` | The website and the browser version |

## What it reads, sends and presses
- **Reads:** the game's log file (`Client.txt`), the date on some game files (to notice a game update), and the clipboard once each time you press a Lootsmith key. To know when its keys should work, it checks the title of the window in front. To find the game, it looks at Windows' list of installed programs, Steam's list of library folders and the names of folders where the game may be.
- **Hears:** your key presses and mouse, to notice your Lootsmith keys and to close its pop-ups. They're never saved or sent.
- **Writes:** your filter and its sounds, in the folder the game provides for filters. Settings, saved gear and prices go in Lootsmith's own folder. Each Lootsmith key press empties the clipboard, then the game puts the item on it. On a supported build website, the price check key only reads an item you copied there yourself, then takes it off the clipboard.
- **Presses:** the game's own copy keys, once each time you press a Lootsmith key, after letting go of the keys you were holding. Nothing else.
- **Sends:** searches to the official trade site, and requests for public prices, item data and updates. No Lootsmith account, no tracking.
- **Trade site:** price checks use the same search as the trade website. Grinding Gear Games doesn't document it for apps. Lootsmith keeps to its rate limits.
- **Trade site login:** optional, off unless you choose it, and not an official login for apps. You sign in on the real website in a separate window, so Lootsmith never sees your password. The login is saved encrypted on your PC and only goes to pathofexile.com. Log out deletes it. The code is in [login.js](../login.js).
- **Installer:** it isn't digitally signed yet, so Windows may warn you when you run it. See the [code signing policy](https://lootsmith.app/policy.html#signing) and [privacy policy](https://lootsmith.app/policy.html#privacy).

## Bugs and ideas
Please [open an issue here](https://github.com/BViIIain/lootsmith-releases/issues/new/choose).

## Licence
The code is under the [GNU General Public License, version 3](../LICENSE). You can use, change and share it. If you share a changed version, share its source under the same licence, and please give it another name and logo.

Game names, item data, item art and pictures of the game belong to Grinding Gear Games and aren't covered by that licence. Other people's work that Lootsmith uses is listed in [THIRD-PARTY-NOTICES.txt](../THIRD-PARTY-NOTICES.txt). The price check was inspired by Exiled Exchange 2.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
