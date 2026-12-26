// "How to use Lootsmith": a short illustrated guide, opened from Settings. Pictures are screenshots of the app
// (help/*.jpg, retaken with tools/help-shots.js) with numbered markers, and a numbered list of notes beside or below.
(() => {
  // [x, y] of the spot in the picture (CSS pixels of the screenshot), the side the label sits on, the label
  const FIGS = {
    filter: { w: 1400, h: 640, notes: [
      [144, 76, 'Style your loot: colours, sounds, beams and icons for each tier.'],
      [927, 91, 'Keep filter updated: saves by itself after every change and price update.'],
      [1097, 74, 'More: download the filter, share it with a code, back up or restore your settings.'],
      [1184, 72, 'Save to Path of Exile 2. Reload the filter in game after each save.'],
      [92, 130, 'Strictness: how much gets hidden. Auto gets stricter from the campaign into maps; point at it to see how strict it gets where.'],
      [609, 128, 'How quickly Auto gets strict: Relaxed, Balanced or Tough.'],
      [396, 200, 'Your character, read from the game. Auto follows your zone; point at the name to see which zone that is.'],
      [1222, 130, 'The filter’s name, the game mode and Your gear. Click to open them.'],
      [523, 201, 'The zone the preview is for.'],
      [12, 222, 'Lists of items. Pick one to see its items below the preview.'],
      [280, 262, 'How drops will look in game. Crossed out means hidden at this strictness.'],
      [1150, 522, 'Put this list’s items back in their recommended tiers.'],
      [274, 568, 'Find any item in the game, even one that isn’t in a list.'],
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
      [14, 12, 'Pick a guide: Orb of Chance, Anoints, Socket finder, Budget uniques, Bosses, Crafting or Crafting simulator.'],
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
      [182, 670, 'Gear check: how good the item is for you, and what it can still roll. See the next section.'],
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
      [17, 676, 'Craft guide: the best next step for this item. Click any step to see everything it can add; the ones you want come first.'],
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
  const START_WEB = `
      <p>Lootsmith makes your loot filter and shows what things are worth. This is the browser version: you put the filter in the game yourself.</p>
      <ol><li>On <b>Loot filter</b>, pick a strictness. <b>Auto</b> suits most players: it gets stricter as you go from the campaign into maps.</li>
        <li>On a PC, press <b>Download filter</b> and move the file to <b>Documents › My Games › Path of Exile 2</b>.</li>
        <li>On PlayStation or Xbox, press <b>Use on console</b> instead. It takes you through saving the filter to your Path of Exile account.</li>
        <li>In game, open <b>Options › Game › Item Filter</b> and pick <b>Lootsmith</b>.</li></ol>
      <ul><li>Prices change, so download or copy your filter again now and then. The Windows app does that by itself.</li>
        <li>Price check, gear check, My gear, waystone warnings and the Character page need the Windows app.</li></ul>`;
  const SECTIONS = [
    ['start', 'Getting started', WEB ? START_WEB : `
      <p>Lootsmith makes your loot filter, prices your items and keeps track of your play. The first time you open it, a short setup takes you through these three steps:</p>
      <ol><li>On <b>Loot filter</b>, pick a strictness. <b>Auto</b> suits most players: it gets stricter as you go from the campaign into maps.</li>
        <li>Press <b>Save to Path of Exile 2</b>.</li>
        <li>In game, open <b>Options › Game › Item Filter</b> and pick <b>Lootsmith</b>.</li></ol>
      <ul><li><b>Leave Lootsmith running while you play.</b> Closing its window keeps it running: click its icon beside the Windows clock to open it again, or right-click the icon and choose <b>Quit</b>.</li>
        <li><b>Set the game to Windowed Fullscreen or Windowed</b> (Options › Graphics). The panels can’t show over exclusive fullscreen.</li>
        <li><b>Keep filter updated</b> re-saves the filter by itself whenever you change something or new prices come in.</li>
        <li><b>Game updates</b>: Lootsmith notices new, renamed and removed items by itself, usually within 15 minutes, and tells you once what changed.</li>
        <li><b>Reload after every save.</b> The game keeps the old filter until you press reload next to it in <b>Options › Game › Item Filter</b>. A gold bar reminds you, because Lootsmith doesn’t press the reload button for you.</li></ul>`],
    ['filter', 'Loot filter', `
      <p>Every item sits in a <b>tier</b>, from Personal and Chase down to Low. The tier decides how the drop looks, and the strictness decides which tiers are hidden.</p>
      ${fig('filter')}
      <p><b>Rank your loot</b> (which drops show) and <b>Style your loot</b> (how they look and sound) are on the same line as Save. The filter’s name, the game mode and <b>Your gear</b> sit behind one button at the right that shows what’s set, like “Softcore, your gear on”. Click it to open or close them.</p>
      <ul><li><b>Move an item</b>: drag it into another tier, or click it and pick one.</li>
        <li><b>Personal</b> is your own tier: anything you put there always shows, at every strictness.</li>
        <li><b>Hidden</b> never shows. Hold <b>Alt</b> in game to see hidden drops anyway.</li>
        <li><b>Find any item</b> in the search box above the tiers, even ones not in a list, and drag it into a tier.</li>
        <li><b>Game mode</b>: <b>Softcore</b> and <b>Hardcore</b> use that league’s prices. <b>Solo Self-Found</b> never hides crafting currency below Very Strict, and hides rare gear your build can’t use in maps.</li>
        <li><b>Your gear</b> reads your class from the game log and picks your weapon and armour types. In the campaign they show bigger and other weapon types hide from Semi-Strict up. Press <b>Change…</b> to pick your own, or switch it off. Tick <b>Maps: hide rare gear my build can’t use</b> to hide it in maps too.</li></ul>`],
    ['looks', 'Style your loot', `
      <p><b>Style your loot</b>, on the same line as Save, sets how each tier looks and sounds. Start from a theme (Classic, Vivid or Subtle), then change anything you like. Your changes are saved as you go.</p>
      ${fig('looks')}
      <ul><li><b>Sounds</b>: ${WEB ? 'pick one of the game’s 16 alert sounds, which you’ll hear in game. Lootsmith’s own sounds and your own recordings need the Windows app to play in game.' : 'pick one of Lootsmith’s 24 sounds and hear it here, or one of the game’s 16 alert sounds, which only play in game. Saving the filter puts Lootsmith’s sounds where the game finds them.'}</li>
        <li><b>Your own sound</b>: pick <b>＋ Record or upload your own sound…</b> at the bottom of a sound list.
          <ul><li><b>Record with your microphone</b>: press <b>Record</b>, make your sound, then <b>Stop</b> (it stops by itself after 5 seconds). Silence at the start and end is trimmed. Press <b>Play it back</b> to hear it, <b>Record again</b> to have another go, then name it and press <b>Use this sound</b>.</li>
          <li><b>Choose a sound file</b>: it must be an <b>MP3 or WAV</b> file, the kinds Path of Exile 2 plays. Short sounds (1 to 3 seconds) work best.</li>
          <li>Lootsmith keeps your sounds, lists them under <b>Your sounds</b> for every tier, and puts them next to your filter when you save. Reload the filter in game to hear them.</li>
          <li>The same window lists your sounds with <b>▶</b> to play one and <b>Delete</b> to remove it.</li>
          <li>Your sounds and recordings stay on your PC. Nothing is uploaded or shared.</li></ul></li>
        <li><b>Uniques</b> in Great, Good and Decent wear the game’s orange-brown unique colour and a star on the minimap, so you can tell them from currency. Chase uniques look like every Chase drop. To change them, use the <b>Uniques</b> line on a tier’s card: it only changes that tier’s uniques, and <b>↺</b> puts their colours back. Size, sound, light beam and map icon size are shared with the tier.</li>
        <li><b>Plain white, blue and yellow gear</b>, further down, keeps the game’s colours unless you change them.</li>
        <li><b>Gear with sockets or quality</b>, at the bottom: for farming gear to salvage. Switch on <b>Socketed gear</b> (any weapon or armour with sockets) and <b>Quality gear</b> (weapons, armour, flasks and charms with at least the quality you choose). That gear then shows over everything except your own items and the bases in your top tiers (Personal, Chase and Great), in every zone and at every strictness, in a look you set on the card below. A low minimum quality shows a lot of gear in maps.</li></ul>`],
    ['market', 'Market', `
      <p>Live prices for the current league, ${WEB ? 'updated several times a day' : 'refreshed every 15 minutes'}.</p>
      ${fig('market')}
      <p>Click a row in <b>All uniques</b> to see its cheapest listings right now.</p>
      <p>A <b>~</b> before a price means few people traded that item in the last 24 hours, so it’s a rough guide.</p>
      <p><b>Price alerts</b> (Windows app) fire once when a market refresh finds the price past your mark, then again only after it has crossed back. They only work while Lootsmith is open.</p>`],
    ['guides', 'Guides', `
      <p>Guides for making money, crafting and building your character, priced with the market’s live prices.</p>
      <ul><li><b>Orb of Chance</b>: every white base an Orb of Chance can turn into a unique, and what those uniques sell for. Click a base to add it to your loot filter, so white copies of it show when they drop.</li>
        <li><b>Anoints</b>: every notable you can put on an amulet, with its three liquid emotions in order and what they cost.</li>
        <li><b>Socket finder</b>: every rune, soul core and idol, with what it does in each kind of gear, its limit if it has one, and its price. Search for an effect, like “fire resistance”, and pick Armour, Attack weapons or Caster weapons.</li>
        <li><b>Budget uniques</b>: every priced unique by what it does. Search for an effect, set the most you want to pay and the level you can use it at, then press <b>Cheapest listings</b> to see who sells it.</li>
        <li><b>Bosses</b>: where each boss is, what it drops, how rare each drop is and what it sells for. Search for a boss, a place or a drop.</li>
        <li><b>Crafting</b>: what every crafting currency does and costs. <b>Orbs &amp; omens</b> lists each orb with the omens that change it, <b>Essences &amp; alloys</b> what they add to each kind of gear, <b>Desecration</b> the bones and their omens, and <b>League &amp; more</b> the Forgemark materials, Bloodvials, fluxes, infusers, catalysts and liquid emotions. A search looks through all four.</li>
        <li><b>Crafting simulator</b>: try a craft before you pay for it. Nothing real is spent. See <b>Crafting simulator</b> below.</li></ul>
      <p><b>Keywords:</b> words the game explains, like <i>Ignite</i> or <i>Presence</i>, are underlined on item cards. Hover one on a guide card to read what it means, and press <b>Shift</b> to keep the explanation open.</p>
      <p><b>Item cards:</b> hover a picture on the Loot filter, Market or Guides page to open its card. Press <b>Shift</b> to keep the card open, so you can move the mouse over it and hover its keywords. Close it with the <b>×</b> in its corner, or <b>Esc</b>.</p>
      ${fig('guides')}
      <p>To anoint, go to the <b>Withered Willow</b> on the Atlas (the Delirium hub) and use the <b>Decanter of Madness</b>. Put in your amulet and the three emotions in the order shown: another order gives a different notable.</p>`],
    ['sim', 'Crafting simulator', `
      <p>Try a craft before you pay for it. It’s the last guide on the <b>Guides</b> page, and nothing real is spent. Pick a kind of item, a base and an item level to start.</p>
      <h3>Guide me</h3>
      <p>New to crafting? <b>Guide me</b> shows one step at a time and tells you why. There are no prices here, so you can learn what each currency does first.</p>
      ${fig('guideme')}
      <ol><li>Pick what you’re after at the top: <b>A better item, cheaply</b>, <b>The best I can afford</b> or <b>Fix an item I have</b> (Windows app).</li>
        <li>Read the step on the right. Press <b>Use it for me</b>, or drag the glowing currency onto the item.</li>
        <li>Do the next step it shows. It looks at what you got each time, so the advice fits your item. It also tells you when to stop.</li></ol>
      <h3>Craft it yourself</h3>
      <p>Use any currency in any order, and see the chances and the cost.</p>
      ${fig('sim')}
      <ul><li><b>Omens</b>: put one in a box, then use the orb it belongs to. Point at an omen to read what it does.</li>
        <li><b>Desecration</b>: a bone adds a hidden modifier. Click <b>Reveal it at the Well of Souls</b> and choose one of three.</li>
        <li><b>Your own item</b> (Windows app): in the gear check, click <b>Try crafting this</b>. Or hover it in game, press <b>Ctrl + Alt + C</b>, then click <b>Change item</b> and paste it.</li>
        <li><b>The chances</b> come from the same list as the gear check’s. Where the real ones aren’t known, it says they’re rough or a guess.</li>
        <li><b>Sound</b>: the button under the item switches the crafting sounds on or off.</li>
        <li>Your craft is still there when you come back.</li>
        <li><b>Save</b>, under the item, keeps a copy of the craft with all its steps. Click <b>Change item</b> to see your saved crafts: open one, click its name to rename it, or × to delete it. Opening one never changes the saved copy; press <b>Save</b> again to keep a new one.</li></ul>
      <h3>What are my chances?</h3>
      <p>Should you craft it, or just buy it? Say which modifiers you want, and Lootsmith tries common ways to craft them thousands of times.</p>
      ${fig('chances')}
      <ol><li>Pick your item. The modifiers you starred for it in the gear check are added by themselves (Windows app). Add others with <b>Add a modifier</b>, up to six.</li>
        <li>For each one, choose the lowest tier you’d be happy with.</li>
        <li>Press <b>Try each one 10,000 times</b>. The cheapest way comes first. Ways that rarely work are tried up to 50,000 times.</li>
        <li>Click a way to see its steps, or <b>Change the steps</b> to make it your own: other currencies, an omen, and when to start again.</li>
        <li><b>Check the price</b> shows what one like it sells for (Windows app).</li></ol>
      <ul><li><b>Average cost</b> is what you’d pay per item that works, with all the failed ones in it. With bad luck it can be a lot more.</li>
        <li><b>A white one costs you</b>: fill this in if you buy your white items. It counts for every try.</li>
        <li>Corrupting, fracturing and Forgemarks aren’t in it.</li></ul>`],
    ['pricecheck', 'Price check', `
      <p>In game, hover over any item and press your price check key (<b>Ctrl + D</b> unless you changed it in Settings). This panel opens over the game with the item’s price.</p>
      ${fig('pricecheck')}
      <ul><li>The first answer uses the lines that matter most. Switch lines on or off, change the numbers, then press <b>Search</b> again.</li>
        <li><b>Item lines</b> sit above the modifiers: item level, required level, sockets, DPS or defences, and now <b>Quality</b> and <b>Gem level</b>. Click a line to switch it on, scroll over a number to change it, or click it to type one. Quality starts on for gems, flasks and charms, where it changes the price most. On weapons and armour it starts off, because their DPS and defences already include it.</li>
        <li>A gem is first compared only with gems of the same level. Change the minimum or maximum to see gems a level or two either side.</li>
        <li><b>On or off at a glance</b>: a line you’re not searching by is plain white. A line you are searching by glows ember, and a modifier’s text turns yellow for a prefix, green for a suffix or blue for a rune.</li>
        <li><b>Every modifier on your item is in the list.</b> One marked <b>in DPS</b>, <b>in Armour</b> or <b>in total</b> is already counted in that number, so it starts off. Click it to ask for it as well.</li>
        <li><b>Two lines, one modifier</b>: some prefixes and suffixes give two things, like Physical Damage and Accuracy. A bracket joins them under one tag, as they share one slot. You can still switch each line on or off.</li>
        <li><b>Armour, evasion, energy shield and DPS are the real numbers</b>, as the item is now. The trade site itself counts every item as if it had 20% quality, so its own page can show ones that are lower. Point at a number in the list to see what it would be with 20% quality.</li>
        <li><b>The same modifier twice</b>, like 124% and 28% increased Physical Damage: the trade site adds them together, so with both on you search for their sum.</li>
        <li><b>Items on a build website</b>: on the site that shows other players’ characters, press an item’s <b>Copy</b> button, then your price check key. It opens the price check you know from the game. Press Copy again for the next item.</li>
        <li><b>Hover</b> any tag or button, like P3, S4, Close or Broad, for a short explanation.</li>
        <li><b>Modifier order</b>: runes come first, then the item’s built-in (implicit) lines, then its other modifiers, with a line between each group. Built-in lines always show, but start switched off.</li>
        <li><b>Swap</b>: switch it on, then click a modifier to search for a different one instead. The list only holds modifiers that can roll on this kind of item: a prefix shows its prefixes, a suffix its suffixes, and a built-in line the built-in lines of that item type (every ring’s, for a ring). Type to search the list. Picking one searches again straight away; set a minimum and press <b>Search</b> to narrow it. A modifier you swap in, or type a number for, is always on the items you’re shown, with <b>Broad</b> too. Pick <b>Back to this item’s own line</b> to undo. Swap switches off for every new item.</li>
        <li><b>Gear check</b>: opens the gear check of the same item: how good it is for you, and what it can still roll. See <b>Gear check</b> below.</li>
        <li><b>Fractured items</b>: if a modifier is locked (by a Fracturing Orb or the reforging bench), a <b>Fractured</b> switch appears next to Not corrupted. It starts on, so you’re compared with other fractured items. A locked modifier with two lines, like Physical Damage and Accuracy, is searched as two lines, because that’s how the trade site lists them; both carry the same tag.</li>
        <li>Currency, runes, essences and the like show their market price straight away, with their price over the last week.</li>
        <li><b>Special lines</b>: a tablet shows <b>Uses left</b>, a trial key its <b>Area level</b>, and a skill gem its sockets. Switch them on like any other line.</li>
        <li>Waystones get their own warnings: see <b>Waystones</b> below.</li>
        <li><b>Hover a seller</b> to see their whole item: prefixes first, then suffixes. Empty prefix and suffix slots show too, unless nothing can be added, as on a corrupted item. A tag marks a modifier that is <b>Fractured</b> (locked, crafting can’t change it), <b>Desecrated</b> (added with a bone) or <b>Crafted</b> (from an essence, for example). One that isn’t revealed yet says so.</li>
        <li><b>Keep cards open</b>: press <b>Shift</b> while an item’s card is showing. It becomes a small window of its own that you can drag anywhere on the screen. Open as many as you like. The price check stays open by itself until you close the last one. A card’s × closes it, and <b>Close all</b> at the bottom closes them together. Closing the price check closes its cards too.</li>
        <li><b>Similar items</b>: when only a few sellers match, their price is a rough guess, because one seller can ask anything. Lootsmith then looks once more for items that may miss one line, and shows that price under the main one. If the cheap ones all lack the same line, it tells you: that line is what makes yours valuable. <b>Show</b> lists those sellers. After changing something yourself, press <b>Find similar items</b> for it. It uses one or two more searches, and a few more for armour and weapons. To save searches, switch off <b>Look for similar items</b> in Settings: the button is still there when you want it.</li>
        <li><b>Match</b>: how much of your item a seller’s one has. Every line you search with counts the same, so 80% often means one line of five is missing.</li>
        <li><b>Sort the sellers</b>: click <b>Price</b>, the number beside it (DPS, armour or item level), <b>Match</b> or <b>Listed</b> above the list. Click it again to turn the order round. It sorts the sellers loaded so far, so load a few pages first to find the best one among more of them.</li>
        <li><b>More sellers</b>: <b>Next</b> under the list shows ten more, up to 50. That doesn’t use up another search. For more than that, open the trade site.</li>
        <li><b>Travel</b> opens the trade site on just that seller’s item. Press the trade site’s own travel button there. Each press uses one search. <b>Gone</b> means it’s no longer for sale at that price, and <b>Full list</b> means the trade site was busy, so the whole search opened instead.</li>
        <li><b>“Not searched yet”</b>: the trade site only allows a few searches a minute. An orange banner counts down, and Lootsmith then searches by itself with your latest choices. Pressing Search before that only makes the banner flash.</li>
        <li><b>Quality</b> starts off on weapons and armour, so you see items with any quality. You can usually leave it off, because armour and DPS already include it. Switch it on when the quality itself matters to you.</li>
        <li><b>Compare</b>: click up to three sellers in the list, then <b>Compare with yours</b>. Every number and modifier stands side by side, and the highest in each row is green.</li>
        <li>The item shows straight away. Its price follows when the trade site answers, which can take a few seconds when the site is busy.</li>
        <li><b>Your last check comes back</b>: closed it by accident? Press your price check key with nothing under the mouse, then click <b>Show my last check</b>.</li>
        <li><b>Rarity</b>: your item is compared with items of its own rarity. Choose another from the menu next to Item.</li>
        <li><b>Empty slots</b>: at the end of the modifier list, compare with items that have the same empty prefix or suffix slots as yours, or the same number of any kind.</li>
        <li><b>Saved items</b>: press <b>☆ Save</b> to keep an item with the lines and numbers you chose. The star at the top opens your list. Click an item to search it again. It holds 50.</li>
        <li><b>Pin</b>: the pin at the top keeps the panel open while you play. Only its ✕ closes it then. It lights up softly by itself while you have item cards open.</li>
        <li><b>Key sound</b>: a soft knock tells you Lootsmith heard your key. Settings can turn it off.</li>
        <li>Press <b>Esc</b>, the ✕ or anywhere in the game to close it and carry on playing.</li>
        <li><b>Discord saves a clip or beeps?</b> To copy an item, Lootsmith presses the game’s own copy keys, <b>Ctrl + Alt + C</b>, and Discord’s clip key is <b>Alt + C</b> unless you change it. Pick another one in Discord’s settings, under <b>Clips</b>.</li></ul>`],
    ['gearcheck', 'Gear check', `
      <p>Is this item good for <b>you</b>? Hover a Normal, Magic or Rare item in game and press your gear check key. It sits next to your price check key: <b>Ctrl + G</b> if you price check with Ctrl + D, or <b>Alt + 2</b> if you use Alt + 1. You can change it in Settings.</p>
      ${fig('gearcheck')}
      <ol><li>Check any ring, body armour or other piece of gear.</li>
        <li>Mark the modifiers you want: click ☆ next to one, or click <b>Add a modifier you want</b> and type to find any other.</li>
        <li>Use − and + to set the lowest tier you accept.</li></ol>
      <ul><li><b>From then on</b>, every item of that kind gets a verdict: Perfect, Great, Good, Weak or Not for you. It compares with the most an item can hold, so marking ten modifiers doesn’t make a six-modifier item look bad.</li>
        <li><b>Compared with yours</b>: once you’ve saved what you wear in <b>My gear</b>, every new item is compared with it. If you have two rings or more than one weapon set, click the one to compare with. Your quality and runes count, so a new item without them can look worse than it would be when finished; Lootsmith tells you when that’s the case.</li>
        <li>Rings, boots and every other kind have their own list, and Lootsmith remembers them. The lists don’t change your loot filter or the price check, and Lootsmith can’t see an item until you check it.</li>
        <li>An unidentified item has no known modifiers yet, so identify it first.</li>
        <li><b>Craft guide</b>: what you can do with the item next. The best step comes first, then the others. Each shows the chance that it adds a modifier you want; click one for everything it can add. On a white item it also shows the uniques an <b>Orb of Chance</b> can make.</li>
        <li><b>Can still roll</b>: how many prefix and suffix slots are free, and every modifier the item can still get. Each line shows the best tier its item level allows; hover one for all its tiers and the item level each needs. A Normal or Magic item counts the slots it has once it’s Rare. When a side is full, its list shows what could take a modifier’s place. Kinds the item already has are left out, because it can’t hold the same kind twice. The % is the chance that the next random modifier is that one, at any tier; hover for the chance of each tier. A ≈ means a few chances aren’t known yet, so it’s roughly right, and some items have no known chances at all. It lists what ordinary crafting orbs can add, not special modifiers from essences or desecration, and new modifiers appear by themselves after a game patch. </li>
        <li><b>Try crafting this</b> opens a copy of the item in the crafting simulator.</li>
        <li>It never searches the trade site, so it opens straight away and you can use it as often as you like.</li></ul>`],
    ['mygear', 'My gear', `
      <p>Tell Lootsmith what you’re wearing, and the gear check compares every new item with it. Lootsmith can’t see your gear by itself, so you save each piece once.</p>
      ${fig('mygear')}
      <ol><li>Open your inventory in game, hover something you’re wearing and press your My gear key. It sits next to your other keys: <b>Ctrl + M</b> if you price check with Ctrl + D, or <b>Alt + 3</b> if you use Alt + 1. You can change it in Settings.</li>
        <li>Click the lit box it belongs in. That’s it.</li>
        <li>When you change an item, do the same again: the new one replaces the old one. Clicked the wrong box? Press <b>Undo</b>.</li></ol>
      <ul><li><b>Weapons</b> are saved in the set you’re looking at, so pick I, II or III first. A two-handed weapon fills both boxes.</li>
        <li><b>It’s a snapshot</b>: hovering a saved item shows its modifiers, tiers, quality, runes and whether it’s fractured or corrupted, as they were on the day you saved it. Save it again after you craft on it.</li>
        <li><b>Sockets</b> show on the item’s picture. The game only copies what the runes add up to, so Lootsmith works out which ones give that; when more than one mix fits, it shows the most likely and says so. For a jewel in a weapon, the game only says there’s a jewel socket, not which jewel.</li>
        <li><b>Each character</b> has its own gear. The game only tells Lootsmith who you’re playing when you level up or die, so check the name before you save on another character.</li>
        <li>The <b>Character</b> page shows the same gear in full, with everything written on it added up, and a button to remove an item. Click <b>−</b> in its corner to shrink it to one line.</li>
        <li>Your gear stays on this PC.</li></ul>`],
    ['waystone', 'Waystones', `
      <p>Some waystone modifiers make a map far harder for your build, like less maximum resistances or monsters firing extra projectiles. Price check a waystone before you run it and Lootsmith warns you about any modifier you’ve chosen to avoid.</p>
      ${fig('waystone')}
      <ul><li><b>Your own list</b>: everyone’s build is different, so you choose. Click ⚠ on a modifier you avoid and it turns red, or ✓ on one you want and it turns green. Click again to undo it. Lootsmith remembers both next time.</li>
        <li><b>Another tier</b>: the search starts at your waystone’s own tier. Raise the first number, say from 10 to 11, and press <b>Search</b> to find tier 11 or better. The second number sets a highest tier.</li>
        <li><b>New players</b> start with five that hurt almost every build: less maximum resistances, less life and energy shield recovery, extra projectiles, Temporal Chains and elemental penetration.</li>
        <li><b>Bonuses</b>, like more pack size, item rarity or waystone drop chance, are lines you can search by. They start off, because waystones mostly sell by tier. Switch one on to find waystones with at least your bonus. The boxes stop at the highest the game can roll.</li>
        <li>⚠ and ✓ count any roll of a modifier, so avoiding “Monsters fire 2 additional Projectiles” also warns about 3.</li></ul>`],
    ['share', 'Sharing your filter', `
      <p>Send your whole filter to a friend as one line of text: your strictness, tier moves, added items and looks.</p>
      <ol><li>Open <b>More…</b> (next to Save) and click <b>Copy a share code</b>. The code starts with <b>LS1:</b> and is usually short enough for a Discord message.</li>
        <li>Your friend opens <b>More… › Load a share code…</b>, pastes it and clicks <b>Use this filter</b>.</li>
        <li>They press <b>${WEB ? 'Download filter' : 'Save to Path of Exile 2'}</b> and reload the filter in game.</li></ol>
      <p>Loading a code replaces their strictness, tiers, added items and looks, so Lootsmith asks first. Their filter name, game mode, gear and characters stay theirs. To keep their old setup, they can click <b>Back up my settings</b> first.</p>`],
    ['character', 'Character', `
      <p>Lootsmith reads the game’s own log on your PC (nothing is sent anywhere) to show, for each character:</p>
      <ul><li>play time, sessions and where your time went,</li><li>campaign progress and time spent on each level,</li><li>maps run, deaths (with how many per hour) and the deadliest zones,</li><li>how long you’ve been AFK, in total and each session (it doesn’t count as play time),</li><li>the gear you’ve saved in <b>My gear</b>, added up for each weapon set.</li></ul>
      <p><b>AFK screen</b>: when the game puts you AFK, Lootsmith shows your session so far over the game (play time, levels, maps, deaths, where your time went) with a Path of Exile 2 tip. Move the mouse or press any key and it goes. Switch it off in Settings.</p>
      <p>Pick a character at the top of the page. If nothing shows, play for a moment with Lootsmith open.</p>`],
    ['settings', 'Settings & updates', `
      <p>Click <b>⚙ Settings</b> at the top right. In a small window, Settings, Feedback and Buy me a coffee show only their pictures. Settings opens as a panel on the right. Click anywhere outside it, press Esc or click ✕ to close it.</p>
      <ul><li><b>Display size</b>: make everything bigger or smaller.</li>
        <li><b>Price check key</b>, <b>Gear check key</b> and <b>My gear key</b>: the keys that open them in game. The last two follow your price check key until you pick your own.</li>
        <li><b>Pop-up place</b>: drag the pop-up by its title and it opens there from then on. Reset puts it back on the side away from your mouse.</li>
        <li><b>A filter for each character</b>: each character keeps its own strictness, Auto setting, tier moves, added items, game mode, Your gear, and socket and quality switches, while the looks stay the same for all. Lootsmith notices from the game’s log when you log in to another character and switches by itself. A character it hasn’t seen yet starts from the last one’s settings. With <b>Keep filter updated</b> on it re-saves the filter too, so just press reload in game.</li>
        <li><b>Personal tier name</b>: rename the P tier, e.g. “Build items”.</li>
        <li><b>Ember animation</b>: the drifting embers in the title bar. Switch them off here.</li>
        <li><b>Recent price checks</b>: each step of the last few checks. Useful when you report a problem.</li>
        <li><b>Feedback</b>, beside Settings: report a problem or suggest something.</li>
        <li><b>More… › Reset everything to defaults</b> clears your tiers, looks, gear and characters. <b>Show the filter text</b>, in the same window, shows exactly what goes in the filter file.</li>
        <li><b>League</b>: which league’s prices to use. Left on the current league, it moves to each new league by itself.</li>
        <li><b>Updates</b>: an update found when Lootsmith starts installs by itself. One found later asks before restarting. Turn off <b>Install updates by itself</b> and Lootsmith only tells you: nothing downloads until you press <b>Update now</b>. The light beside Settings is green when you’re up to date. It turns red with <b>Update available</b> when there’s a new version, with <b>Update now</b>: click it to install. Lootsmith closes and opens again by itself.</li></ul>`],
  ];

  function open() {
    let dlg = document.getElementById('dlgHelp');
    if (!dlg) {
      dlg = document.createElement('dialog'); dlg.id = 'dlgHelp'; dlg.setAttribute('aria-labelledby', 'helpTitle');
      dlg.innerHTML = `<div class="hhead"><h3 id="helpTitle">How to use Lootsmith</h3><button data-close aria-label="Close">✕</button></div>
        <div class="hbody"><nav class="hnav">${SECTIONS.map(([id, t], i) => `<button data-sec="${id}"${i ? '' : ' aria-current="true"'}>${t}</button>`).join('')}</nav>
        <div class="hmain">${SECTIONS.map(([id, t, html]) => `<section id="help-${id}"><h2>${t}</h2>${html}</section>`).join('')}</div></div>`;
      document.body.append(dlg);
      const main = dlg.querySelector('.hmain');
      dlg.querySelector('[data-close]').onclick = () => dlg.close();
      const mark = cur => dlg.querySelectorAll('[data-sec]').forEach(b => b.toggleAttribute('aria-current', b.dataset.sec === cur));
      // the section at the top of the view is the current one; at the very bottom, the last (it's too short to reach the top)
      let picked = 0; // after a click in the menu, keep that section marked while the page scrolls to it
      dlg.querySelector('.hnav').onclick = e => { const b = e.target.closest('[data-sec]'); if (!b) return; picked = Date.now(); mark(b.dataset.sec); main.querySelector('#help-' + b.dataset.sec).scrollIntoView({ behavior: 'smooth' }); };
      main.addEventListener('scroll', () => { if (Date.now() - picked < 1200) return; const secs = [...main.querySelectorAll('section')], top = main.getBoundingClientRect().top;
        mark(main.scrollTop + main.clientHeight >= main.scrollHeight - 4 ? secs.at(-1).id.slice(5) : (secs.filter(x => x.getBoundingClientRect().top - top < 120).at(-1) || secs[0]).id.slice(5)); });
    }
    dlg.showModal();
  }
  window.LootsmithHelp = { open, FIGS };
})();
