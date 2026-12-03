// Install and open the app on a phone from the terminal, without Android Studio's Run button.
//
//   npm run android:run              build, install, open (standalone app)
//   npm run android:live             phone loads from `npm run dev:phone` and reloads on every save
//
// It fixes the two things that usually break `cap run` on Windows:
//   1. Gradle needs Java. If JAVA_HOME isn't set, use the Java that ships inside Android Studio.
//   2. Live reload needs the PC's Wi‑Fi address, not a virtual one (vEthernet / WSL / Docker).
// Any extra arguments go straight to `cap run` (e.g. --target <id>, --host <ip>).
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const live = args.includes('--live');
const rest = args.filter((a) => a !== '--live');

/** Java for Gradle: JAVA_HOME if valid, else Android Studio's bundled JBR. */
function findJava() {
  const exe = process.platform === 'win32' ? 'java.exe' : 'java';
  const ok = (dir) => dir && existsSync(join(dir, 'bin', exe));
  if (ok(process.env.JAVA_HOME)) return process.env.JAVA_HOME;
  const pf = process.env.ProgramFiles ?? 'C:\\Program Files';
  const local = process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local');
  const candidates = [
    join(pf, 'Android', 'Android Studio', 'jbr'),
    join(pf, 'Android', 'Android Studio', 'jre'),
    join(local, 'Programs', 'Android Studio', 'jbr'),
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    '/opt/android-studio/jbr',
    join(homedir(), 'android-studio', 'jbr'),
  ];
  return candidates.find(ok) ?? null;
}

/** The address the phone can reach: prefer Wi‑Fi, skip virtual adapters. */
export function pickHost(ifaces = networkInterfaces()) {
  const virtual = /vethernet|virtual|vmware|vbox|docker|wsl|hyper-?v|loopback|tailscale|zerotier/i;
  const wifi = /wi-?fi|wlan|wireless/i;
  const found = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    for (const a of addrs ?? []) {
      if (a.family !== 'IPv4' && a.family !== 4) continue;
      if (a.internal || virtual.test(name) || a.address.startsWith('169.254.')) continue;
      found.push({ name, address: a.address });
    }
  }
  return (found.find((f) => wifi.test(f.name)) ?? found.find((f) => /^192\.168\./.test(f.address)) ?? found[0])?.address ?? null;
}

const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const java = findJava();
  if (!java) {
    console.error('Java олдсонгүй. Android Studio → File → Settings → Build Tools → Gradle → Gradle JDK-ийн замыг JAVA_HOME болгож тохируулна уу.');
    process.exit(1);
  }
  const env = { ...process.env, JAVA_HOME: java };
  const capArgs = ['cap', 'run', 'android', ...rest];
  if (live) {
    const host = rest.includes('--host') ? null : pickHost();
    if (!rest.includes('--host') && !host) {
      console.error('Wi‑Fi хаяг олдсонгүй. Жишээ: npm run android:live -- --host 192.168.1.3');
      process.exit(1);
    }
    capArgs.push('--live-reload', '--port', '5173');
    if (host) capArgs.push('--host', host);
    console.log(`Live reload: утас http://${host ?? '(--host)'}:5173 -с ачаална. "npm run dev:phone" ажиллаж байх ёстой.`);
  }
  console.log(`Java: ${java}`);
  const child = spawn('npx', capArgs, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  child.on('exit', (code) => process.exit(code ?? 1));
}
