// The game's own 16 item filter alert sounds, so the Looks & sounds tab can play the real thing. Nothing of the game's
// is shipped: they're read from the player's own Path of Exile 2 install (FMOD\Desktop\Four_ItemFilter.bank), decoded
// once per game patch with the game's own fmod.dll (no sound is played while decoding), and kept as .wav files in
// Lootsmith's data folder.
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process');

const BANKS = ['Four_ItemFilter.bank', 'ItemFilter.bank'];
const bankIn = dir => BANKS.map(b => path.join(dir, 'FMOD', 'Desktop', b)).find(f => fs.existsSync(f));

// The bank is FMOD's RIFF container; the sounds are one FSB5 block inside it, which fmod.dll opens on its own.
function fsbSlice(bank) {
  const b = fs.readFileSync(bank), i = b.indexOf('FSB5');
  if (i < 0) throw new Error('no sounds in ' + path.basename(bank));
  const ver = b.readUInt32LE(i + 4), head = ver === 1 ? 60 : 64;
  return b.subarray(i, i + head + b.readUInt32LE(i + 12) + b.readUInt32LE(i + 16) + b.readUInt32LE(i + 20));
}

// C# over the FMOD C API, run in PowerShell: open the FSB, read each sub-sound as PCM, write a 16-bit WAV.
const DECODE = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System; using System.IO; using System.Text; using System.Runtime.InteropServices;
public static class LsFmod {
  [DllImport("fmod.dll")] static extern int FMOD_System_Create(out IntPtr s, uint v);
  [DllImport("fmod.dll")] static extern int FMOD_System_SetOutput(IntPtr s, int o);
  [DllImport("fmod.dll")] static extern int FMOD_System_Init(IntPtr s, int ch, uint f, IntPtr x);
  [DllImport("fmod.dll")] static extern int FMOD_System_Release(IntPtr s);
  [DllImport("fmod.dll")] static extern int FMOD_System_CreateSound(IntPtr s, byte[] name, uint mode, IntPtr ex, out IntPtr snd);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_GetNumSubSounds(IntPtr s, out int n);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_GetSubSound(IntPtr s, int i, out IntPtr sub);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_GetName(IntPtr s, StringBuilder n, int len);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_GetFormat(IntPtr s, out int type, out int fmt, out int ch, out int bits);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_GetDefaults(IntPtr s, out float freq, out int prio);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_GetLength(IntPtr s, out uint len, uint unit);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_Lock(IntPtr s, uint off, uint len, out IntPtr p1, out IntPtr p2, out uint l1, out uint l2);
  [DllImport("fmod.dll")] static extern int FMOD_Sound_Unlock(IntPtr s, IntPtr p1, IntPtr p2, uint l1, uint l2);
  static void Ok(int r, string what) { if (r != 0) throw new Exception(what + " failed (FMOD error " + r + ")"); }
  public static int Run(string fsb, string outDir, uint version, string only) {
    IntPtr sys; Ok(FMOD_System_Create(out sys, version), "System_Create");
    Ok(FMOD_System_SetOutput(sys, 2), "SetOutput"); // NOSOUND: decode only, never play
    Ok(FMOD_System_Init(sys, 8, 0, IntPtr.Zero), "Init");
    IntPtr snd; Ok(FMOD_System_CreateSound(sys, Encoding.UTF8.GetBytes(fsb + "\0"), 0, IntPtr.Zero, out snd), "CreateSound"); // DEFAULT: every sub-sound is decoded to PCM in memory
    int n, done = 0; Ok(FMOD_Sound_GetNumSubSounds(snd, out n), "GetNumSubSounds");
    for (int i = 0; i < n; i++) {
      IntPtr sub; Ok(FMOD_Sound_GetSubSound(snd, i, out sub), "GetSubSound");
      var nb = new StringBuilder(256); FMOD_Sound_GetName(sub, nb, 256); string name = nb.ToString();
      if (!name.StartsWith(only)) continue;
      int type, fmt, ch, bits; float freq; int prio; uint len, got;
      Ok(FMOD_Sound_GetFormat(sub, out type, out fmt, out ch, out bits), "GetFormat");
      Ok(FMOD_Sound_GetDefaults(sub, out freq, out prio), "GetDefaults");
      Ok(FMOD_Sound_GetLength(sub, out len, 4), "GetLength"); // PCMBYTES
      IntPtr p1, p2; uint l1, l2; Ok(FMOD_Sound_Lock(sub, 0, len, out p1, out p2, out l1, out l2), "Lock");
      var buf = new byte[l1]; Marshal.Copy(p1, buf, 0, (int)l1); FMOD_Sound_Unlock(sub, p1, p2, l1, l2); got = l1;
      byte[] pcm;
      if (fmt == 5) { pcm = new byte[got / 2]; for (int k = 0; k + 3 < got; k += 4) { float f = BitConverter.ToSingle(buf, k); f = f > 1 ? 1 : f < -1 ? -1 : f; short v = (short)(f * 32767); pcm[k / 2] = (byte)v; pcm[k / 2 + 1] = (byte)(v >> 8); } }
      else if (fmt == 2) { pcm = new byte[got]; Array.Copy(buf, pcm, got); }
      else throw new Exception("unexpected sample format " + fmt);
      using (var w = new BinaryWriter(File.Create(Path.Combine(outDir, name + ".wav")))) {
        int rate = (int)freq;
        w.Write(Encoding.ASCII.GetBytes("RIFF")); w.Write(36 + pcm.Length); w.Write(Encoding.ASCII.GetBytes("WAVEfmt "));
        w.Write(16); w.Write((short)1); w.Write((short)ch); w.Write(rate); w.Write(rate * ch * 2); w.Write((short)(ch * 2)); w.Write((short)16);
        w.Write(Encoding.ASCII.GetBytes("data")); w.Write(pcm.Length); w.Write(pcm);
      }
      done++;
    }
    FMOD_System_Release(sys);
    return done;
  }
}
'@
$env:PATH = $env:LS_GAME + ';' + $env:PATH
try { [LsFmod]::Run($env:LS_FSB, $env:LS_OUT, [uint32]$env:LS_VER, 'AlertSound_') }
catch { $x = $_.Exception; while ($x.InnerException) { $x = $x.InnerException }; [Console]::Out.WriteLine('ERROR: ' + $x.Message); exit 1 }
`;

// FMOD refuses a header version that doesn't match the dll, so ask the dll which one it is (e.g. 2.3.11 -> 0x00020311).
const fmodVersion = dll => new Promise((ok, no) => execFile('powershell', ['-NoProfile', '-NonInteractive', '-Command', `(Get-Item -LiteralPath $env:LS_DLL).VersionInfo.ProductVersion`],
  { env: { ...process.env, LS_DLL: dll }, windowsHide: true, timeout: 30000 }, (e, out) => {
    const m = !e && String(out).trim().match(/^(\d+)\.(\d+)\.(\d+)/);
    if (!m) return no(new Error('could not read the game\'s FMOD version'));
    ok(parseInt(m[1] + m[2].padStart(2, '0') + m[3].padStart(2, '0'), 16)); // FMOD writes the digits as hex: 2.3.11 -> 0x00020311
  }));

let busy = null;
// Returns the folder holding AlertSound_01.wav … AlertSound_16.wav, decoding them first if this patch hasn't been done yet.
function gameSounds(installDir, dataDir) {
  if (busy) return busy;
  busy = (async () => {
    const bank = installDir && bankIn(installDir), dll = installDir && path.join(installDir, 'fmod.dll');
    if (!bank || !fs.existsSync(dll)) throw new Error('Path of Exile 2 wasn\'t found on this PC');
    const st = fs.statSync(bank), root = path.join(dataDir, 'game-sounds'), dir = path.join(root, `${st.size}-${Math.round(st.mtimeMs)}`);
    if (fs.existsSync(path.join(dir, 'done.json'))) return dir;
    fs.rmSync(root, { recursive: true, force: true }); // an older patch's sounds
    fs.mkdirSync(dir, { recursive: true });
    const fsb = path.join(os.tmpdir(), `lootsmith-alerts-${process.pid}.fsb`);
    fs.writeFileSync(fsb, fsbSlice(bank));
    try {
      const ver = await fmodVersion(dll);
      await new Promise((ok, no) => execFile('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(DECODE, 'utf16le').toString('base64')],
        { env: { ...process.env, LS_GAME: installDir, LS_FSB: fsb, LS_OUT: dir, LS_VER: String(ver) }, windowsHide: true, timeout: 120000 },
        (e, out) => e ? no(new Error((String(out).match(/ERROR: (.*)/) || [])[1] || 'decode failed: ' + e.message.split('\n')[0])) : ok(out)));
      const n = fs.readdirSync(dir).filter(f => /^AlertSound_\d\d\.wav$/.test(f)).length;
      if (n < 16) throw new Error(`only ${n} of the 16 alert sounds were found`);
      fs.writeFileSync(path.join(dir, 'done.json'), JSON.stringify({ bank: path.basename(bank), at: new Date().toISOString() }));
      return dir;
    } catch (e) { fs.rmSync(dir, { recursive: true, force: true }); throw e; }
    finally { fs.rmSync(fsb, { force: true }); }
  })().finally(() => { busy = null; });
  return busy;
}

module.exports = { gameSounds, fsbSlice };
