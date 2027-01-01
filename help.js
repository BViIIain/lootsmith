// "How to use Lootsmith": a short illustrated guide, opened from Settings. Pictures are screenshots of the app
// (help/*.jpg, retaken with tools/help-shots.js) with numbered markers, and a numbered list of notes beside or below.
(() => {
  // [x, y] of the spot in the picture (CSS pixels of the screenshot), the side the label sits on, the label
  const FIGS = {
    filter: { w: 1400, h: 640, notes: [
      [144, 76, 'Style your loot: colours, sounds, beams and icons for each tier.'],
      [909, 91, 'Keep filter updated: saves by itself after every change and price update.'],
      [1079, 74, 'More: download the filter, share it with a code, back up or restore your settings.'],
      [1166, 72, 'Save to Path of Exile 2. Reload the filter in game after each save.'],
      [56, 130, 'Your filters. Pick one to open it, or make a new one, for example one per character.'],
      [274, 130, 'Strictness: how much gets hidden. Auto gets stricter from the campaign into maps; point at it to see how strict it gets where.'],
      [791, 128, 'How quickly Auto gets strict: Relaxed, Balanced or Tough.'],
      [396, 200, 'Your character, read from the game. Auto follows your zone; point at the name to see which zone that is.'],
      [1222, 130, 'The game mode and Your gear. Click to open them.'],
      [523, 201, 'The zone the preview is for.'],
      [12, 222, 'Lists of items. Pick one to see its items below the preview.'],
      [280, 262, 'How drops will look in game. Crossed out means hidden at this strictness.'],
      [1133, 536, 'Put this list’s items back in their recommended tiers.'],
      [288, 582, 'Find any item in the game, even one that isn’t in a list.'],
    ] },
    looks: { w: 666, h: 403, notes: [
      [160, 50, 'How a drop of this tier looks in game, with a unique of the same tier below it.'],
      [106, 172, 'Text, background and border colours.'],
      [106, 208, 'Colours for this tier’s uniques only.'],
      [106, 244, 'Text size.'],
      [106, 282, 'Alert sound: one of the game’s, one of Lootsmith’s, your own, or none.'],
      [539, 268, 'Play the sound at that volume. The game’s own sounds only play in game.'],
      [106, 327, 'A beam of light above the drop.'],
      [106, 372, 'Its icon on the minimap.'],
    ] },
    market: { w: 1400, h: 560, notes: [
      [108, 12, 'Show prices in exalted, divine, chaos or annulment orbs. Auto picks what reads best.'],
      [1223, 12, window.LOOTSMITH_WEB ? 'When these prices were last updated. The website updates them several times a day.' : 'Get the newest prices now. They also refresh every 15 minutes.'],
      [12, 74, 'Find any item.'],
      [12, 137, 'Lists of items, then uniques. “All uniques” checks live listings.'],
      [796, 160, 'Price alert: click the bell to get a Windows notification when the price goes above or below your mark.'],
      [924, 160, 'The price over the last week, and how much was traded in the last 24 hours.'],
      [798, 529, 'A gold bell means an alert is set. Click it to change or remove the alert.'],
    ] },
    guides: { w: 1400, h: 800, notes: [
      [14, 12, 'Pick a guide: Orb of Chance, Anoints, Socket finder, Budget uniques, Map content, Temple planner, Bosses, Crafting or Crafting simulator.'],
      [101, 82, 'The last step and some tips. Scroll up in the app for where to anoint.'],
      [101, 320, 'Every emotion and its price now. Click one to show only the recipes that use it.'],
      [101, 462, 'Find a notable by its name or by what it does, like “cast speed”.'],
      [533, 462, 'Sort by what the three emotions cost together, or A to Z.'],
      [737, 462, 'Anoint only: passives that aren’t on the passive tree.'],
      [210, 571, 'The notable. Click it to open its page on poe2db.'],
      [405, 772, 'What its three emotions cost together right now.'],
      [170, 684, 'Its three emotions, in the order you put them in.'],
    ] },
    guideme: { w: 1400, h: 640, notes: [
      [1034, 12, 'Switch between Guide me, Craft it yourself and What are my chances?'],
      [154, 79, 'What you’re after: a cheap upgrade, the best you can afford, or an item you already have.'],
      [176, 154, 'The omens that are switched on.'],
      [168, 288, 'Your item’s modifiers. ✓ means most builds want it, ✗ means it depends on your build. Click the mark to change it.'],
      [1039, 104, 'The next step: what to use, and what it does.'],
      [1036, 248, 'Use it for me does the step. Or drag the glowing currency onto the item yourself.'],
      [1210, 248, 'Why this one? What it does, what it doesn’t, and when to use it.'],
      [1030, 292, 'The whole path. A tick marks each step that’s done.'],
      [330, 476, 'The currency for this step glows. Everything else is here too, sorted by what it does.'],
    ] },
    sim: { w: 1400, h: 720, notes: [
      [14, 76, 'Every kind of crafting currency, one tab each.'],
      [236, 304, 'Drag a currency onto the item to use it. Faded ones can’t be used on this item; point at one to see why.'],
      [414, 98, 'Omens go in these boxes. They change what the next orb does, then they’re used up.'],
      [408, 248, 'The item. P is a prefix, S a suffix, and the number is its tier (1 is best). On the right is the range it can roll.'],
      [408, 330, 'Free slots: how many modifiers it can still get.'],
      [534, 454, 'Undo the last step, start again, pick another item, or save the craft to open again later.'],
      [1049, 57, 'The currency you’re pointing at, and its price today.'],
      [1042, 204, 'What it could add, with the chance of each. Click Highest first to turn the list around.'],
      [1042, 481, 'So far: every step you took, and what it all costs at today’s prices.'],
    ] },
    chances: { w: 1400, h: 720, notes: [
      [22, 90, 'The item you want to make. Change picks another one.'],
      [22, 182, 'The lowest tier you’d be happy with, for each modifier.'],
      [22, 292, 'Add up to six modifiers. The × next to one takes it out.'],
      [139, 340, 'What a white one costs you, if you buy them.'],
      [392, 90, 'Tries each way thousands of times.'],
      [393, 143, 'The cheapest way comes first: how often it works, and what one that works costs on average.'],
      [651, 387, 'Change the steps: other currencies, an omen, or when to start again.'],
      [392, 430, 'The other ways. Click one to see its steps.'],
      [1028, 74, 'The result of the way you picked.'],
      [1039, 234, 'What goes wrong when it doesn’t work, most common first.'],
      [1039, 420, 'Check what one like it sells for, so you know whether to craft or buy.'],
    ] },
    pricecheck: { w: 434, h: 923, notes: [
      [320, 12, 'Your saved items. ☆ Save, beside Search, adds this one.'],
      [355, 12, 'Pin: keeps this panel open while you play.'],
      [24, 140, 'What it’s worth: the typical price of items like it.'],
      [148, 142, 'How sure that price is: how many listings, and how much they agree.'],
      [248, 142, 'Show prices in exalted, divine or chaos orbs.'],
      [24, 172, 'Listings from cheapest to dearest. The diamond marks the typical price.'],
      [184, 188, 'To sell fast: a price just under the cheapest listings.'],
      [140, 224, 'Which rarity to compare with. It starts on your item’s own.'],
      [200, 224, 'Compare with every body armour, or only this base.'],
      [17, 256, 'Click a line to switch it on or off. White is off; a glowing ember line is on.'],
      [178, 246, 'The lowest (and highest) value to search for. Click to type, or scroll.'],
      [218, 281, 'Sockets: off at first. Switch it on to find items with at least as many sockets, or scroll its box to ask for more (1 → 2).'],
      [264, 317, 'Swap: switch it on, then click a modifier to search for a different one instead.'],
      [320, 317, 'Close: rolls about as good as yours. Broad: rolls a little lower, and one line may be missing.'],
      [24, 350, 'R: a rune in a socket. Σ: a total of several lines. P or S with a number: a prefix or suffix and its tier (1 is best). Hover a tag to see it in words.'],
      [180, 367, 'This divider keeps rune lines apart from the item’s own modifiers.'],
      [17, 498, 'A switched-on modifier: yellow text for a prefix, green for a suffix, blue for a rune.'],
      [186, 342, 'In total: this line is already counted in a number you search by, so it starts off. Click it to ask for it as well.'],
      [17, 584, 'Empty slots: find items with as many free prefix or suffix slots as yours. P/S counts both kinds together.'],
      [106, 636, 'Fractured: only on items with a locked modifier. On at first, so the item is compared with other fractured items.'],
      [182, 670, 'Gear check: how good the item is for you, and what it can still roll. See the next chapter.'],
      [17, 682, 'Search again with your changes. Trade site opens the same search on the official site.'],
      [17, 716, 'Instant: buy straight away. Online: in-person sellers who are online now. Listed: how recently.'],
      [44, 747, 'Click Price, the number beside it, Match or Listed to sort: cheapest, highest, most like yours or newest first.'],
      [17, 774, 'The cheapest listings. Point at one to see the item, or click it to compare it with yours. Whisper copies the trade message for in-person sellers. Travel opens just that item on the trade site, where you can travel to an instant seller’s hideout.'],
    ] },
    gearcheck: { w: 434, h: 1406, notes: [
      [310, 66, 'Back to the price of the same item.'],
      [310, 90, 'Opens a copy of the item in the crafting simulator, so you can try a craft first.'],
      [17, 138, 'The verdict: how many of the modifiers you want are on it.'],
      [316, 179, 'Which of your saved items to compare with.'],
      [17, 232, 'What changes if you wear this one instead of yours: green is a gain, red is a loss.'],
      [17, 418, 'Green with a tick: it has this one, at the tier you asked for or better.'],
      [17, 448, 'Too low: it has this one, but at a lower tier than you accept.'],
      [17, 513, 'Missing: you want it, but it isn’t on the item. If it can still roll, you see the chance of getting the tier you accept or better.'],
      [281, 418, 'The lowest tier you accept. + asks for a better one, − for a lower one.'],
      [17, 574, 'The item’s other modifiers. Click ☆ to add one to your list, ★ to take it off.'],
      [17, 614, 'Add a modifier: click and type to find any modifier this kind of item can have.'],
      [17, 676, 'Craft guide: the best next step for this item. Click any step to see every way to use it and everything it can add; the ones you want come first.'],
      [360, 676, 'The chance that this step adds at least one modifier you want.'],
      [17, 907, 'What else you could do. The best step isn’t always the one with the highest chance: it also counts what you can still do afterwards.'],
      [338, 970, 'How many prefix and suffix slots are free.'],
      [19, 1081, 'What the item can still get, with the best tier its item level allows. Hover a line for every tier.'],
      [322, 1077, 'The chance that the next random modifier is this one.'],
    ] },
    mygear: { w: 434, h: 631, notes: [
      [17, 77, 'The item you just pressed the key on. With nothing under the mouse, this only shows what you’ve saved.'],
      [10, 128, 'The character it’s saved for. If you have more than one, a Change character button sits beside it.'],
      [68, 160, 'Your weapon sets. A Master at Arms also gets set III.'],
      [118, 390, 'Lit boxes are where this item can go. One click saves it, replacing what was there.'],
      [169, 205, 'Hover a saved item to see all of it, as it was when you saved it.'],
    ] },
    waystone: { w: 434, h: 574, notes: [
      [24, 140, 'Waystones are priced by tier.'],
      [24, 229, 'Red: how many modifiers you avoid are on it. Green: how many you want.'],
      [24, 254, 'Grey ⚠: click to be warned about this modifier on every waystone.'],
      [24, 281, 'Red ⚠: a modifier you avoid. Click to stop the warning.'],
      [24, 358, 'Green ✓: a modifier you want. Click ✓ on any modifier to mark it. Bonus modifiers have no ⚠: they only make the map more rewarding.'],
      [18, 461, 'The tier to search. Raise the first number to look for that tier or better.'],
    ] },
  };
  const ALT = { filter: 'The Loot filter page', looks: 'A tier card on the Style your loot page', market: 'The Market page', guides: 'The Anoints guide on the Guides page', guideme: 'Guide me in the crafting simulator, with a Magic Sapphire Ring and the next step on the right', sim: 'Craft it yourself in the crafting simulator, with a Rare Sapphire Ring and the chances of an Exalted Orb', chances: 'What are my chances? in the crafting simulator, with the ways to craft a Sapphire Ring with Life and Fire Resistance', pricecheck: 'The price check panel, checking a fractured rare body armour with a rune in one of its two sockets', gearcheck: 'The gear check panel for a rare Ruby Ring, with two of the four modifiers the player wants, compared with the ring they wear', mygear: 'The My gear window: the saved items in boxes laid out like the inventory, with both ring boxes lit', waystone: 'The price check panel, checking a Tier 15 waystone with two modifiers the player avoids' };
  // a different colour for each number, so neighbouring markers are easy to tell apart
  const INKS = ['#e25d5d', '#e0a13f', '#4db6a8', '#9d80e6', '#5aa2e6', '#d4699d', '#8fbf5a'];
  // the picture with numbered markers on it (placed in % so they stay put at any size), and the notes in the same order
  const fig = n => {
    const d = FIGS[n], notes = d.notes.map(([x, y, t]) => ({ x, y, t })); // listed in reading order
    const ink = i => `--ink:${INKS[i % INKS.length]}`;
    return `<figure class="hfig${d.w > 900 ? ' wide' : ''}"><div class="himg"><img src="help/${n}.jpg" width="${d.w}" height="${d.h}" alt="${ALT[n]}">`
      + notes.map((p, i) => `<b class="hpin" aria-hidden="true" style="left:${(p.x / d.w * 100).toFixed(2)}%;top:${(p.y / d.h * 100).toFixed(2)}%;${ink(i)}">${i + 1}</b>`).join('')
      + `</div><ol class="hlist">${notes.map((p, i) => `<li><b class="hnum" style="${ink(i)}">${i + 1}</b><span>${p.t}</span></li>`).join('')}</ol></figure>`;
  };
  // the browser version has no first setup and can't save into the game
  const WEB = window.LOOTSMITH_WEB && !document.querySelector('meta[name="lootsmith-token"]');
  // One chapter at a time: [id, name, its first lines, the rest, the heading it opens in the menu]
  const tip = ([t, x]) => `<li><b>${t}</b><span>${x}</span></li>`;
  const tips = l => `<ul class="htips">${l.map(tip).join('')}</ul>`;
  const steps = l => `<ol class="hsteps">${l.map(x => `<li><span>${x}</span></li>`).join('')}</ol>`;
  const more = (t, l) => `<details class="hmore"><summary>${t}</summary>${tips(l)}</details>`; // finer points, folded away
  const go = (id, t) => `<a href="#" data-sec="${id}">${t}</a>`;
  const SECTIONS = [
    ['start', 'Getting started', WEB ? 'Lootsmith makes your loot filter and shows what things are worth. This is the browser version: you put the filter in the game yourself.' : 'Lootsmith makes your loot filter, prices your items and keeps track of your play. Three steps and you’re set.', WEB
      ? steps(['On <b>Loot filter</b>, pick a strictness. <b>Auto</b> suits most players: it gets stricter as you go from the campaign into maps.', 'On a PC, press <b>Download filter</b> and move the file to <b>Documents › My Games › Path of Exile 2</b>.', 'On PlayStation or Xbox, press <b>Use on console</b> instead. It takes you through saving the filter to your Path of Exile account.', 'In game, open <b>Options › Game › Item Filter</b> and pick <b>Lootsmith</b>.'])
        + tips([['Keep it fresh', 'Prices change, so download or copy your filter again now and then. The Windows app does that by itself.'], ['Only in the Windows app', 'Price check, gear check, My gear, waystone warnings and the Character page.']])
      : steps(['On <b>Loot filter</b>, pick a strictness. <b>Auto</b> suits most players: it gets stricter as you go from the campaign into maps.', 'Press <b>Save to Path of Exile 2</b>.', 'In game, open <b>Options › Game › Item Filter</b> and pick <b>Lootsmith</b>.'])
        + tips([['Reload after every save', 'The game keeps the old filter until you press reload next to it in <b>Options › Game › Item Filter</b>. A gold bar reminds you.'],
          ['Leave Lootsmith running', 'Closing the window keeps it running. Click its icon beside the Windows clock to open it again, or right-click it and choose <b>Quit</b>.'],
          ['Use Windowed Fullscreen', 'Set it in the game under <b>Options › Graphics</b>, or pick Windowed. The panels can’t show over exclusive fullscreen.'],
          ['Prices and new items', 'Lootsmith keeps up by itself. With <b>Keep filter updated</b> on, it also saves the filter again for you.']])],
    ['filter', 'Loot filter', 'Every item sits in a tier, from Personal and Chase down to Low. The tier decides how a drop looks, and the strictness decides which tiers are hidden.', `${fig('filter')}
      ${tips([['Move an item', 'Drag it into another tier, or click it and pick one.'],
        ['Personal', 'Your own tier. Anything you put there always shows, at every strictness.'],
        ['Hidden', 'Never shows. Hold <b>Alt</b> in game to see hidden drops anyway.'],
        ['Find any item', 'Type in the search box above the tiers, then drag the item into a tier. It finds items that aren’t in a list too.']])}
      ${more('More than one filter', [['Make one', 'Open the <b>Filter</b> list above the tiers and pick <b>＋ New filter…</b>. It starts as a copy of the one you have open.'],
        ['Switch', 'Pick a filter in the list. Its strictness, tier moves, added items, game mode and gear come back. Colours and sounds are the same for all.'],
        ['In game', 'Each filter has its own file. After switching, pick it under Options › Game › Item Filter.'],
        ['Kept up to date', 'Lootsmith only updates the filter you have open, so open one again before you use it.']])}
      ${more('Game mode and Your gear', [['Where they are', 'Behind the button at the right that shows what’s set, like “Softcore, your gear on”.'],
        ['Softcore and Hardcore', 'Each uses its own league’s prices.'],
        ['Solo Self-Found', 'Never hides crafting currency below Very Strict, and hides rare gear your build can’t use in maps.'],
        ['Your gear', 'Lootsmith reads your class from the game log and picks your weapon and armour types. In the campaign they show bigger, and other weapon types hide from Semi-Strict up.'],
        ['Change your gear', 'Press <b>Change…</b> to pick your own types, or switch it off. Tick <b>Maps: hide rare gear my build can’t use</b> to hide it in maps too.']])}`],
    ['looks', 'Style your loot', 'Set how each tier looks and sounds. Start from a theme (Classic, Vivid or Subtle), then change anything you like. Your changes are saved as you go.', `${fig('looks')}
      ${tips([['Sounds', WEB ? 'Pick one of the game’s 16 alert sounds, which you’ll hear in game. Lootsmith’s own sounds and your own recordings need the Windows app.' : 'Pick one of Lootsmith’s 24 sounds and hear it here, or one of the game’s 16, which only play in game.'],
        ['Uniques', 'Great, Good and Decent uniques are orange-brown with a star on the minimap. Change them on the <b>Uniques</b> line of a tier’s card; <b>↺</b> puts the colours back.'],
        ['Plain gear', 'White, blue and yellow gear keeps the game’s colours unless you change them further down.'],
        ['Gear to salvage', 'At the bottom, switch on <b>Socketed gear</b> or <b>Quality gear</b> to always show it. A low minimum quality shows a lot of gear in maps.']])}
      ${more('Use your own sound', [['Where to start', 'Pick <b>＋ Record or upload your own sound…</b> at the bottom of a sound list.'],
        ['Record it', 'Press <b>Record</b>, make your sound, then <b>Stop</b>. It stops by itself after 5 seconds. Listen, name it and press <b>Use this sound</b>.'],
        ['Or choose a file', 'It must be an <b>MP3 or WAV</b> file. Short sounds (1 to 3 seconds) work best.'],
        ['Hear it in game', 'Save your filter, then reload it in game.'],
        ['Keep or delete', 'The same window lists your sounds, with <b>▶</b> to play one and <b>Delete</b> to remove it. They stay on your PC.']])}`],
    ['share', 'Sharing your filter', 'Send your whole filter to a friend as one line of text: your strictness, tier moves, added items and looks.', `
      ${steps(['Open <b>More…</b> (next to Save) and click <b>Copy a share code</b>. The code starts with <b>LS1:</b> and is usually short enough for a Discord message.', 'Your friend opens <b>More… › Load a share code…</b>, pastes it and clicks <b>Use this filter</b>.', `They press <b>${WEB ? 'Download filter' : 'Save to Path of Exile 2'}</b> and reload the filter in game.`])}
      ${tips([['What it replaces', 'Their strictness, tiers, added items and looks. Lootsmith asks first.'],
        ['What stays theirs', 'Their filter name, game mode, gear and other filters. To keep the old setup, they can click <b>Back up my settings</b> first.']])}`],
    ['market', 'Market', WEB ? 'Live prices for the current league, updated several times a day.' : 'Live prices for the current league, refreshed every 15 minutes.', `${fig('market')}
      ${tips([['See who’s selling', 'Click a row in <b>All uniques</b> to see its cheapest listings right now.'],
        ['A ~ before a price', 'Few people traded that item in the last 24 hours, so it’s a rough guide.'],
        ['Price alerts', 'For the Windows app, while Lootsmith is open. An alert fires once when the price passes your mark, and again only after it has crossed back.']])}`],
    ['guides', 'Guides', 'Help with making money, crafting and building your character, with live prices.', `
      ${tips([['Orb of Chance', 'Every white base that can turn into a unique, and what those uniques sell for. Click a base to show it in your loot filter.'],
        ['Anoints', 'Every notable you can put on an amulet, with its three liquid emotions in order and what they cost.'],
        ['Socket finder', 'Every rune, soul core and idol, with what it does in each kind of gear. Search for an effect, like “fire resistance”.'],
        ['Budget uniques', 'Every priced unique by what it does. Set the most you want to pay and your level, then press <b>Cheapest listings</b>.'],
        ['White bases', 'Which white items are worth picking up to craft on, from which item level and why. Check what one sells for, or put it in your loot filter and choose how many sockets and which item level it needs to show.'],
        ['Map content', 'Breaches, Expeditions, Vaal Beacons and the rest: how to play each one and what you get.'],
        ['Temple planner', WEB ? 'Plan Atziri’s Temple room by room: which tiles light up, which rooms raise each other and what the whole temple gives.' : 'Plan Atziri’s Temple room by room: which tiles light up, which rooms raise each other and what the whole temple gives. The same plan opens over the game.'],
        ['Bosses', 'Where each boss is, what it drops, how rare each drop is and what it sells for.'],
        ['Crafting', 'What every crafting currency does and costs, in four groups. The search looks through all of them.'],
        ['Crafting simulator', `Try a craft before you pay for it. It has ${go('sim', 'its own chapter')}.`]])}
      <h3>Example: the Anoints guide</h3>
      ${fig('guides')}
      ${tips([['Where to anoint', 'Go to the <b>Withered Willow</b> on the Atlas and use the <b>Decanter of Madness</b>. Put in your amulet and the three emotions in the order shown: another order gives a different notable.'],
        ['Item cards', 'Hover a picture on any page to open its card. Press <b>Shift</b> to keep it open, then hover the base or another unique named on it to see that card too. <b>Esc</b> closes it.'],
        ['Keywords', 'Underlined words, like <i>Ignite</i>, are explained when you hover them.']])}`],
    ['sim', 'Crafting simulator', 'Try a craft before you pay for it. Nothing real is spent. Open it from the Guides page, then pick a kind of item, a base and an item level. There are three ways to use it.', `
      <h3>Guide me</h3>
      <p>New to crafting? It shows one step at a time and tells you why. There are no prices here.</p>
      ${fig('guideme')}
      ${steps(['Pick what you’re after at the top: <b>A better item, cheaply</b>, <b>The best I can afford</b> or <b>Fix an item I have</b> (Windows app).', 'Read the step on the right. Press <b>Use it for me</b>, or drag the glowing currency onto the item.', 'Do the next step it shows. It looks at what you got each time, so the advice fits your item. It also tells you when to stop.'])}
      <h3>Craft it yourself</h3>
      <p>Use any currency in any order, and see the chances and the cost.</p>
      ${fig('sim')}
      ${tips([['Omens', 'Put one in a box, then use the orb it belongs to. Point at an omen to read what it does.'],
        ['Desecration', 'A bone adds a hidden modifier. Click <b>Reveal it at the Well of Souls</b> and choose one of three.'],
        ['Your own item', 'In the Windows app, click <b>Try crafting this</b> in the gear check. Or hover it in game, press <b>Ctrl + Alt + C</b>, then click <b>Change item</b> and paste it.'],
        ['Save a craft', 'Press <b>Save</b> under the item. Click <b>Change item</b> to open, rename or delete your saved crafts.'],
        ['How sure the chances are', 'Where the real ones aren’t known, it says they’re rough or a guess.']])}
      <h3>What are my chances?</h3>
      <p>Should you craft it, or just buy it? Say which modifiers you want, and Lootsmith tries common ways to craft them thousands of times.</p>
      ${fig('chances')}
      ${steps(['Pick your item and add up to six modifiers. In the Windows app, the ones you starred in the gear check are already there.', 'For each one, choose the lowest tier you’d be happy with.', 'Press <b>Try each one 10,000 times</b>. The cheapest way comes first.', 'Click a way to see its steps, or <b>Change the steps</b> to make it your own.', '<b>Check the price</b> shows what one like it sells for (Windows app).'])}
      ${tips([['Average cost', 'What you’d pay per item that works, with all the failed ones in it. With bad luck it can be a lot more.'],
        ['A white one costs you', 'Fill this in if you buy your white items. It counts for every try.'],
        ['Not included', 'Corrupting, fracturing and Forgemarks.']])}`],
    ['character', 'Character', 'Lootsmith reads the game’s own log on your PC to show how each character is doing. Nothing is sent anywhere.', `
      ${tips([['Your time', 'Play time, sessions, where your time went and how long you were AFK.'],
        ['Campaign and endgame', 'Open the box, then click an act or <b>Endgame</b> to see every area in it: its level, your time there, levels gained and deaths. Click a column title to sort by it.'],
        ['Where you died', 'Click the red number to see when. The game’s log has no XP in it, only level-ups, so XP for one map can’t be shown.'],
        ['See the area', 'Hover an underlined name for a picture. Most campaign areas have one, few maps do.'],
        ['Your gear', `What you’ve saved in ${go('mygear', 'My gear')}, added up for each weapon set, and which piece to upgrade first.`],
        ['Campaign rewards', 'Hover a reward to see its act and area. The game only logs skill points and Spirit, so only those tick themselves, and only in English. A ? means Lootsmith can’t tell: click it if you have it.'],
        ['AFK screen', 'When the game puts you AFK, your session so far shows over the game. Move the mouse or press any key and it goes. Switch it off in Settings.'],
        ['Level not right?', 'Lootsmith sees your level when the game’s log on this PC says you levelled up. Levels from another PC, a console or a streaming service show after your next level-up here. The game has to be in English, Russian or Spanish.'],
        ['Steam or standalone?', 'Lootsmith reads the game you played last. To always read the same one, pick it under <b>Game log</b> at the top of the page, or choose the folder the game is in.'],
        ['Nothing here yet?', 'Play for a moment with Lootsmith open, then pick a character at the top of the page.']])}`],
    ['settings', 'Settings & updates', 'Click <b>⚙ Settings</b> at the top right, then pick a page on the left: <b>Keys</b>, <b>On and off</b>, <b>General</b> or <b>About Lootsmith</b>.', `
      ${tips([['Your keys', 'Price check, Gear check, My gear and Stash search. The last three follow your price check key until you pick your own.'],
        ['Symbol in the game', 'Click the Lootsmith symbol over the game for the gear check, My gear, Stash search and the guides. Drag it where you like, and right-click it to pin or hide it. Settings brings it back.'],
        ['Display size', 'Make everything bigger or smaller.'],
        ['Pop-up place', 'Drag the pop-up by its title and it opens there from then on. Reset puts it back on the side away from your mouse.'],
        ['League', 'Which league’s prices to use. Left on the current league, it moves to each new league by itself.'],
        ['Updates', 'An update found when Lootsmith starts installs by itself. One found later asks before restarting. The light beside Settings turns red when there’s a new version: click <b>Update now</b>.'],
        ['Update when you want', 'Turn off <b>Install updates by itself</b> and nothing downloads until you press <b>Update now</b>.']])}
      <h3>More settings</h3>
      ${more('A filter for each character', [['What it does', 'Each character uses its own filter, with its own strictness, tier moves, added items, game mode and Your gear. The looks stay the same for all.'],
        ['Switching', 'The game doesn’t tell Lootsmith when you change character. It switches when the new one levels up or dies. To switch right away, pick its filter in the <b>Filter</b> list. A new character’s filter starts as a copy of the one you have open.'],
        ['In game', 'Each filter is its own file, so pick the new one under Options › Game › Item Filter.']])}
      ${more('Names, help and starting over', [['Personal tier name', 'Rename the P tier, e.g. “Build items”.'],
        ['Ember animation', 'The embers drifting up behind every page. Switch them off here.'],
        ['Report a problem', 'Click <b>Feedback</b>, beside Settings. <b>Recent price checks</b> shows each step of the last few, which helps us find it.'],
        ['Start over', '<b>More… › Reset everything to defaults</b> clears your tiers, looks, gear and other filters.'],
        ['The filter file', '<b>Show the filter text</b>, in the same window, shows exactly what goes in it.']])}`],
    ['pricecheck', 'Price check', 'In game, hover over any item and press <b>Ctrl + D</b>, or the key you picked in Settings. This panel opens over the game with the item’s price.', `${fig('pricecheck')}
      ${tips([['Change the search', 'Click a line to switch it on or off, or change its number. Then press <b>Search</b>.'],
        ['Few sellers?', 'Click <b>Find similar items</b> to search once for items that may miss one line. Their price shows under the main one, and <b>Show</b> lists those sellers.'],
        ['“Not searched yet”', 'The trade site only allows a few searches a minute. An orange banner counts down, then Lootsmith searches by itself.'],
        ['Closed it by accident?', 'Press your price check key with nothing under the mouse, then click <b>Show my last check</b>.'],
        ['Hover for help', 'Point at any tag or button, like P3, S4, Close or Broad, for a short explanation.'],
        ['Close it', 'Press <b>Esc</b>, the ✕ or anywhere in the game.']])}
      <h3>More about price check</h3>
      ${more('The lines and numbers', [['Item lines', 'Item level, sockets, DPS, defences, quality and gem level sit above the modifiers. Scroll over a number to change it, or click it to type one.'],
        ['The real numbers', 'Armour, evasion, energy shield and DPS are the item’s own, as it is now. Point at a number to see it with 20% quality.'],
        ['Already counted', 'A modifier marked <b>in DPS</b>, <b>in Armour</b> or <b>in total</b> is part of that number, so it starts off. Click it to ask for it as well.'],
        ['Quality', 'Starts on for gems, flasks and charms. On weapons and armour it starts off, because their DPS and defences already include it.'],
        ['Two lines, one modifier', 'Some modifiers give two things, like Physical Damage and Accuracy. A bracket joins them, and you can switch each on or off.'],
        ['The same modifier twice', 'The trade site adds them together, so with both on you search for their sum.'],
        ['The order', 'Runes first, then the item’s built-in lines, then its other modifiers. Built-in lines start off.']])}
      ${more('Finding better matches', [['Swap', 'Switch it on, then click a modifier to search for a different one that can roll there. Pick <b>Back to this item’s own line</b> to undo. It switches off for every new item.'],
        ['Rarity', 'Your item is compared with its own rarity. Choose another from the menu next to Item.'],
        ['Fractured', 'If a modifier is locked, this starts on, so you’re compared with other fractured items.'],
        ['Empty slots', 'At the end of the list. Finds items with as many empty prefix or suffix slots as yours.'],
        ['Gems', 'Compared with gems of the same level first. Change the minimum or maximum to see other levels.'],
        ['Tablets and trial keys', 'A tablet shows <b>Uses left</b>, and a trial key its <b>Area level</b>. Switch them on like any other line.'],
        ['Currency and runes', 'They show their market price straight away, with the last week.'],
        ['One search at a time', 'Pressing the key is one search. Change as much as you like: Lootsmith only searches again when you press <b>Search</b>.'],
        ['Paused by the trade site', 'It can refuse all searches from your connection for a while, often 10 minutes. Searches in your browser and other apps count too. Lootsmith sends nothing until the time is up.'],
        ['Logging in (optional)', 'In Settings, under General. It allows bigger searches and should mean fewer pauses. Read the short note there first: it’s not an official login for apps.']])}
      ${more('The list of sellers', [['Hover a seller', 'See their whole item, with its empty slots. A tag marks a modifier that is <b>Fractured</b>, <b>Desecrated</b> or <b>Crafted</b>.'],
        ['Match', 'How close their item is to yours, by the lines you search with. A much better item scores lower, just like a much worse one.'],
        ['Sort', 'Click <b>Price</b>, the number beside it, <b>Match</b> or <b>Listed</b>. Click again to turn the order round.'],
        ['More sellers', '<b>Next</b> shows ten more, up to 50. It doesn’t use up another search.'],
        ['Lit lines on a card', 'Hover a seller to see their item. A faded light marks the modifiers yours has too, with your number under <b>Yours</b>: green when yours is better, red when it is worse.'],
        ['White items', '<b>Good for crafting</b> opens the base in the White bases guide. <b>Good for chancing</b> means a unique worth a divine or more has this base, and shows which ones. Hover a name to see its card.'],
        ['Compare', 'Click up to three sellers, then <b>Compare with yours</b>. The highest number in each row is green.'],
        ['Travel', 'Opens the trade site on just that item, where you press its own travel button. Each press uses one search. <b>Gone</b> means it’s no longer for sale at that price. <b>Full list</b> means the site was busy, so the whole search opened.'],
        ['Keep cards open', 'Press <b>Shift</b> while an item’s card is showing, then drag it anywhere. Open as many as you like. <b>Close all</b> closes them together.']])}
      ${more('Saving, sound and other programs', [['Saved items', 'Press <b>☆ Save</b> to keep an item with the lines you chose. The star at the top opens your list. It holds 50.'],
        ['Pin it', 'Keeps the panel open while you play. Only its ✕ closes it then.'],
        ['Key sound', 'A soft knock tells you Lootsmith heard your key. Settings can turn it off.'],
        ['Items on a build website', 'Press an item’s <b>Copy</b> button there, then your price check key. Press Copy again for the next item.'],
        ['Discord saves a clip?', 'Lootsmith copies an item with the game’s own keys, <b>Ctrl + Alt + C</b>, and Discord’s clip key is <b>Alt + C</b>. Pick another one in Discord’s settings, under <b>Clips</b>.']])}`],
    ['gearcheck', 'Gear check', 'Is this item good for you? Hover it in game and press <b>Ctrl + G</b>, or <b>Alt + 2</b> if you price check with Alt + 1. You can change the key in Settings.', `${fig('gearcheck')}
      ${steps(['Check any ring, body armour or other piece of gear.', 'Mark the modifiers you want: click ☆ next to one, or click <b>Add a modifier you want</b> and type to find any other.', 'Use − and + to set the lowest tier you accept.'])}
      ${tips([['From then on', 'Every item of that kind gets a verdict: Perfect, Great, Good, Weak or Not for you.'],
        ['Compared with yours', `Save what you wear in ${go('mygear', 'My gear')}, and every new item is compared with it.`],
        ['Side by side', 'Press <b>My gear</b> at the top of the gear check to keep what you wear open beside it. It stays on for the next items until you close it. In My gear, <b>Gear check</b> does the same the other way round.'],
        ['Check what you wear', 'Right-click a piece in My gear to open it in the gear check, with its craft guide.'],
        ['As often as you like', 'It never searches the trade site, so it opens straight away.'],
        ['Unidentified items', 'Identify them first. Their modifiers aren’t known yet.']])}
      <h3>More about gear check</h3>
      ${more('Your lists and the comparison', [['One list per kind', 'Rings, boots and every other kind have their own list. It doesn’t change your loot filter or the price check.'],
        ['Open and close', 'Click a section’s bar to fold it. Lootsmith remembers which ones you folded, for every item.'],
        ['The verdict is fair', 'It compares with the most an item can hold, so marking ten modifiers doesn’t make a six-modifier item look bad.'],
        ['Two rings or weapon sets', 'Click the one to compare with.'],
        ['Quality and runes', 'Yours count, so a new item without them can look worse than it would be when finished. Lootsmith tells you when that’s the case.']])}
      ${more('What the item can still get', [['Craft guide', 'What you can do next, best step first, with the chance that it adds a modifier you want. Click a step for every version, every omen and every pair of omens that works together, and what each can take off. Hover the name of a currency to see its card.'], ['Finishing touches', 'Everything else that can improve it: Forgemarks, quality, anoints, sockets, the Vaal Orb and more, in the right order, and what can go wrong.'], ['Pictures, prices and Copy', 'Open a step to see what each currency costs. Copy puts its name on your clipboard, ready to paste into the Currency Exchange.'],
        ['Can still roll', 'The free slots, and every modifier the item can still get. Hover one for all its tiers and their chances.'],
        ['When a side is full', 'The list shows what could take a modifier’s place.'],
        ['A ≈ before a chance', 'A few chances aren’t known yet, so it’s roughly right.'],
        ['Not in the list', 'Special modifiers from essences or desecration. It shows what ordinary crafting orbs can add.'],
        ['Try crafting this', `Opens a copy of the item in the ${go('sim', 'crafting simulator')}.`]])}`],
    ['mygear', 'My gear', 'Tell Lootsmith what you’re wearing, and the gear check compares every new item with it. You save each piece once.', `${fig('mygear')}
      ${steps(['Open your inventory in game, hover something you’re wearing and press <b>Ctrl + M</b>, or <b>Alt + 3</b> if you price check with Alt + 1. You can change the key in Settings.', 'It goes into its own box by itself. Leave the window open, hover the next piece and press the key again.', 'If a box lights up, click where you wear the item. That happens with weapons that fit in either hand, and when both rings or all your charms are saved already.', 'When you change an item, do the same again: the new one replaces the old one. Wrong box? Press <b>Undo</b>.'])}
      ${tips([['Weapons', 'They’re saved in the set you’re looking at, so pick I, II or III first. A two-handed weapon fills both boxes.'],
        ['After crafting', 'Save the item again. Lootsmith keeps it as it was on the day you saved it.'],
        ['Each character', 'Has its own gear. Check the name before you save on another character: the game only tells Lootsmith who you’re playing when you level up or die.'],
        ['See it all', `The ${go('character', 'Character')} page shows your gear added up, and lets you remove an item.`],
        ['Sockets', 'The game only copies what the runes add up to, so Lootsmith works out which ones they are. If more than one mix fits, it shows the most likely and says so.'],
        ['Private', 'Your gear stays on this PC.']])}`],
    ['stash', 'Stash search', 'Find the good items in a full stash tab or a shop. You mark what you want, and Lootsmith makes the search for the game’s own search box.', `
      ${steps(['Open <b>Stash search</b> at the top and pick a kind of item.', 'Click ✓ on what you want and ⚠ on what to avoid.', 'Press <b>Copy the search</b>, click the search box in the game and press <b>Ctrl + V</b>. Items that fit light up.'])}
      ${tips([['At least', 'Type the lowest number you accept, such as item level 82 or 80 life. An empty box is ignored.'],
        ['In the game', 'Press <b>Ctrl + B</b>, or <b>Alt + 4</b> if you price check with Alt + 1, or click the Lootsmith symbol. A small Stash search opens over the game.'],
        ['On one item', 'Hover an item in the game and press the same key. The modifiers you want are green and the ones to avoid are red.'],
        ['Any or all', 'With more than one ✓ you choose whether an item needs any of them or all of them.'],
        ['Your stars', 'Under Gear, one click marks what you starred in the gear check.'],
        ['Saved searches', 'Give a search a name to keep it. Under <b>Your own text</b> you can also keep one a friend sent you.'],
        ['Waystones', 'They share their marks with the price check, so a change in one shows in the other.'],
        ['English only', 'The search finds English words, so the game has to be in English.']])}`],
    ['waystone', 'Waystones', 'Some waystone modifiers make a map far harder for your build. Price check a waystone before you run it, and Lootsmith warns you about the ones you avoid.', `${fig('waystone')}
      ${tips([['Your own list', 'Click ⚠ on a modifier you avoid and it turns red, or ✓ on one you want and it turns green. Click again to undo it.'],
        ['Already on the list', 'Five that hurt almost every build: less maximum resistances, less life and energy shield recovery, extra projectiles, Temporal Chains and elemental penetration.'],
        ['Stash search', 'Press <b>Copy</b> under the waystone, then paste it into the search box of your stash. Waystones that fit your list light up.'],
        ['See your whole list', `Press <b>Change</b> to open ${go('stash', 'Stash search')}, where every modifier is listed.`],
        ['Any roll counts', 'Avoiding “Monsters fire 2 additional Projectiles” also warns about 3.'],
        ['Another tier', 'Raise the first number, say from 10 to 11, and press <b>Search</b> to find tier 11 or better. The second number sets a highest tier.'],
        ['Bonuses', 'Pack size, item rarity and waystone drop chance start off, because waystones mostly sell by tier. Switch one on to find at least your bonus.']])}`],
  ];
  const GROUPS = { filter: 'In Lootsmith', pricecheck: 'While you play' }; // the chapter each group of the menu begins with

  function open(id) {
    let dlg = document.getElementById('dlgHelp');
    if (!dlg) {
      const at = i => SECTIONS[i] && `<button data-sec="${SECTIONS[i][0]}">`, name = i => `<b>${SECTIONS[i][1]}</b></button>`;
      dlg = document.createElement('dialog'); dlg.id = 'dlgHelp'; dlg.setAttribute('aria-labelledby', 'helpTitle');
      dlg.innerHTML = `<div class="dhead"><h3 id="helpTitle">How to use Lootsmith</h3><button class="dx" data-close aria-label="Close">✕</button></div>
        <div class="hbody"><nav class="snav" aria-label="How to use Lootsmith">${SECTIONS.map(([id, t]) => `${GROUPS[id] ? `<span>${GROUPS[id]}</span>` : ''}<button data-sec="${id}">${t}</button>`).join('')}</nav>
        <div class="hmain" tabindex="-1">${SECTIONS.map(([id, t, lead, html], i) => `<section id="help-${id}" hidden><header><h2>${t}</h2><p>${lead}</p></header>${html}
          <footer>${i ? `${at(i - 1)}<span>Previous chapter</span>${name(i - 1)}` : '<i></i>'}${at(i + 1) ? `${at(i + 1)}<span>Next chapter</span>${name(i + 1)}` : ''}</footer></section>`).join('')}</div></div>`;
      document.body.append(dlg);
      const main = dlg.querySelector('.hmain');
      const show = id => { for (const s of main.children) s.hidden = s.id !== 'help-' + id; for (const b of dlg.querySelectorAll('.snav button')) { b.toggleAttribute('aria-current', b.dataset.sec === id); if (b.dataset.sec === id) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } main.scrollTop = 0; };
      dlg.querySelector('[data-close]').onclick = () => dlg.close();
      dlg.addEventListener('click', e => { const b = e.target.closest('[data-sec]'); if (!b) return; e.preventDefault(); show(b.dataset.sec); main.focus(); });
      dlg.goTo = show; show('start');
    }
    if (id) dlg.goTo(id);
    dlg.showModal();
  }
  window.LootsmithHelp = { open, FIGS };
})();
