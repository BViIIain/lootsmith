// Writes a made-up game log for the pictures (tools/help-shots.js), so they never show a real player.
//   node tools/demo-log.js <folder>   writes <folder>/Grinding Gear Games/Path of Exile 2/logs/Client.txt
// Start the test server with ProgramFiles(x86) set to <folder>, and without Windows' folders in PATH so it can't find a real game.
const fs = require('fs'), path = require('path');
let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
const ACTS = [['Clearfell', 'The Grelwood', 'The Red Vale', 'Cemetery of the Eternals', 'Hunting Grounds', 'Ogham Village', 'The Manor Ramparts'], ['Vastiri Outskirts', 'Mawdun Quarry', 'Traitor\'s Passage', 'The Halani Gates', 'Keth', 'The Lost City', 'Deshar'], ['Sandswept Marsh', 'Jungle Ruins', 'Infested Barrens', 'Chimeral Wetlands', 'Jiquani\'s Machinarium', 'The Molten Vault', 'Utzaal'], ['Isle of Kin', 'Kedge Bay', 'Whakapanu Island', 'Shrike Island', 'Eye of Hinekora', 'Arastas'], ['Ashen Forest', 'Holten', 'The Blackwood'], ['Kriar Village', 'Glacial Tarn', 'Howling Caves']];
const MAPS = [['MapBluff', 'Bluff'], ['MapCrypt', 'Crypt'], ['MapSavannah', 'Savannah'], ['MapSteamingSprings', 'Steaming Springs'], ['MapMire', 'Mire'], ['MapAugury', 'Augury'], ['MapWoodland', 'Woodland'], ['MapVaalFoundry', 'Vaal Foundry']];
const out = [], WHO = 'Exile'; let t = new Date(); t.setDate(t.getDate() - 13); t.setHours(18, 0, 0, 0);
const p2 = n => String(n).padStart(2, '0'), at = () => `${t.getFullYear()}/${p2(t.getMonth() + 1)}/${p2(t.getDate())} ${p2(t.getHours())}:${p2(t.getMinutes())}:${p2(t.getSeconds())}`;
const say = s => out.push(`${at()} 1 a [INFO Client 1] ${s}`), go = (level, id, name) => { out.push(`${at()} 1 a [DEBUG Client 1] Generating level ${level} area "${id}" with seed ${rnd(1e6) + 1}`); say(`[SCENE] Set Source [${name}]`); }, wait = min => { t = new Date(+t + min * 60000); };
let lvl = 1; const level = () => say(`: ${WHO} (Ranger) is now level ${++lvl}`), odds = n => rnd(100) < n;
const extras = () => { if (odds(50)) say(`: ${1 + rnd(9)} Items identified`); if (odds(12)) say(': Trade accepted.'); if (odds(70)) say(': Successfully allocated passive skill id: x, name: x'); if (odds(9)) say(`: ${WHO} has been slain.`); };
const zones = ACTS.flatMap((a, i) => a.map((n, k) => [i + 1, k + 1, n])); let z = 0;
for (let day = 0; day < 14; day++) {
  out.push(`${at()} ***** LOG FILE OPENING *****`); const until = +t + (100 + rnd(110)) * 60000;
  if (day === 13) t = new Date(Date.now() - 3 * 3600000);
  const stop = day === 13 ? Date.now() - 6 * 60000 : until;
  while (+t < stop) {
    if (z < zones.length) { const [act, k, n] = zones[z++]; go(1 + z * 2, `G${act}_${k}`, n); wait(9 + rnd(9)); extras(); if (lvl < 64) { level(); wait(6 + rnd(6)); level(); } wait(3); if (odds(40)) { go(1, `G${act}_town`, 'Town'); wait(2 + rnd(5)); } }
    else { const [id, n] = MAPS[rnd(MAPS.length)]; go(68 + Math.min(10, Math.floor((z++ - zones.length) / 6)), id, n); wait(4 + rnd(6)); extras(); if (lvl < 70 || odds(lvl < 82 ? 35 : 8)) level(); wait(1); go(1, 'HideoutCanal', 'Hideout'); wait(1 + rnd(3)); if (odds(8)) { say(': AFK mode is now ON.'); wait(6 + rnd(12)); say(': AFK mode is now OFF.'); } }
  }
  if (day < 13) { say('Closing game gracefully'); t = new Date(until); t.setDate(t.getDate() + 1); t.setHours(18, rnd(50), 0, 0); }
}
const dir = path.join(process.argv[2], 'Grinding Gear Games', 'Path of Exile 2', 'logs'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'Client.txt'), out.join('\n') + '\n'); console.log(out.length + ' lines, level ' + lvl);
