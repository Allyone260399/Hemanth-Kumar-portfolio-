/* Installs the APK on a running Android emulator and uses it: plays with the screen off, presses the
   lock-screen controls, goes Back, and recovers from a lost page.

     node test/phone.mjs path/to/Haadu-Haadu.apk

   It reads the page through the WebView's debugging port, which only debug builds open. */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const APP = 'com.hemanthkumar.haaduhaadu';
const ADB = process.env.ANDROID_HOME ? `${process.env.ANDROID_HOME}/platform-tools/adb` : 'adb';
const adb = (...args) => execFileSync(ADB, args, { maxBuffer: 1e8, timeout: 120000 });
const sh = (command) => { try { return adb('shell', command).toString(); } catch (e) { return String(e.stdout || ''); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (name) => sh(`input keyevent KEYCODE_${name}`);

let failed = 0;
const check = (what, good, seen) => { if (!good) failed++; console.log(`${good ? '  ok  ' : ' FAIL '} ${what}${seen === undefined || seen === '' ? '' : `  (${typeof seen === 'string' ? seen : JSON.stringify(seen)})`}`); };
const picture = (name) => { mkdirSync('pictures', { recursive: true }); writeFileSync(`pictures/${name}.png`, adb('exec-out', 'screencap -p')); };

async function until(test, seconds = 20) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(300)) { try { if (await test()) return true; } catch { /* not ready yet */ } }
  return false;
}

/* Runs code in the app's page. Connects afresh each time, so it also works after the page was replaced. */
async function page(code) {
  const pid = sh(`pidof ${APP}`).trim(); if (!pid) throw new Error('the app is not running');
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
  const target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  try {
    return await new Promise((resolve, reject) => {
      setTimeout(() => reject(new Error('the page did not answer')), 15000).unref();
      ws.onerror = () => reject(new Error('no connection to the page'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true, userGesture: true } }));
      ws.onmessage = (m) => { const { result: r } = JSON.parse(m.data); if (r?.exceptionDetails) reject(new Error(r.exceptionDetails.exception?.description)); else resolve(r.result.value); };
    });
  } finally { ws.close(); }
}
const position = () => page('HAADU.player.pos()');
const song = () => page('HAADU.S.now.cur');
const playing = 'HAADU.engine.playing && !HAADU.engine.loading && HAADU.player.pos() > .5';

/* What Android's lock screen and headphones see. */
function controls() {
  const all = sh('dumpsys media_session'), at = all.indexOf(`package=${APP}`), own = at < 0 ? '' : all.slice(at, at + 2500);
  return { state: own.match(/state=PlaybackState \{state=(\w+)/)?.[1], song: own.match(/description=(.*)/)?.[1]?.trim() };
}
const service = () => { const s = sh(`dumpsys activity services ${APP}`); return /PlaybackService/.test(s) && /isForeground=true/.test(s); };

const steps = {
  async 'Opens without a connection'() {
    sh('cmd connectivity airplane-mode enable'); sh('logcat -c');
    sh(`am start -W -n ${APP}/.MainActivity`);
    check('the player is drawn', await until(() => page("!!document.querySelector('#bar .now b')"), 60));
    const seen = JSON.parse(await page(`JSON.stringify({ webview: Number(navigator.userAgent.match(/Chrome\\/(\\d+)/)[1]), height: innerHeight,
      top: getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top'), bottom: getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-bottom'),
      wide: document.documentElement.scrollWidth > innerWidth, tabs: Math.round(innerHeight - document.querySelector('#tabs').getBoundingClientRect().bottom) })`));
    // From version 140 the page fills the screen and is told how much to leave free. Before that, Capacitor makes the page smaller.
    const [, high] = sh('wm size').match(/\d+x(\d+)/), dots = sh('wm density').match(/(\d+)\s*$/)[1], full = high * 160 / dots;
    check('it leaves room for the clock and the gesture bar', seen.webview >= 140 ? parseFloat(seen.top) > 0 && parseFloat(seen.bottom) > 0 : full - seen.height > 30, { ...seen, full });
    check('nothing is wider than the screen', !seen.wide);
    picture('1-home');
  },
  async 'Plays a song'() {
    await page("location.hash = '#release-dosa-disco'"); await wait(1200);
    await page("document.querySelector('.field .btn.go').click()");
    check('the song plays', await until(() => page(playing)), await song());
    check('Android has the controls', await until(() => controls().state === 'PLAYING' && /Dosa Disco/.test(controls().song)), controls());
    check('the playback service runs', await until(service));
    picture('2-playing');
  },
  async 'Keeps playing with the screen off'() {
    key('HOME'); await wait(1500); key('SLEEP'); await wait(2000);
    check('the screen is off', /mWakefulness=(Asleep|Dozing)/.test(sh('dumpsys power')));
    const from = await position(); await wait(15000); const to = await position();
    check('15 seconds later the song has moved on', to - from > 12, `${from.toFixed(1)} to ${to.toFixed(1)} s`);
    const was = await song(); await page('HAADU.player.seek(HAADU.player.dur() - 5)');
    check('the next song starts by itself', await until(async () => await song() !== was && await page(playing), 30), await song());
    check('the lock screen shows the new song', await until(() => controls().state === 'PLAYING' && !/^Dosa Disco,/.test(controls().song)), controls());
  },
  async 'Answers the lock screen and headphones'() {
    sh('cmd media_session dispatch pause');
    check('pause', await until(() => page('!HAADU.engine.playing')) && await until(() => controls().state === 'PAUSED'), controls().state);
    sh('cmd media_session dispatch play');
    check('play', await until(() => page(playing)) && await until(() => controls().state === 'PLAYING'), controls().state);
    let was = await song(); sh('cmd media_session dispatch next');
    check('next', await until(async () => await song() !== was && await page(playing)), await song());
    was = await song(); sh('cmd media_session dispatch previous');
    check('previous', await until(async () => await song() !== was && await page(playing)), await song());
    const note = sh('dumpsys notification --noredact').split('NotificationRecord(').find((n) => n.includes(`pkg=${APP}`)) || '';
    check('the notification has its buttons', /"Previous song"/.test(note) && /"Pause"/.test(note) && /"Next song"/.test(note), note.match(/android\.title=.*/)?.[0]);
    key('WAKEUP'); await wait(2500); picture('3-lock-screen'); sh('wm dismiss-keyguard'); await wait(1500);
  },
  async 'Goes back'() {
    sh(`am start -W -n ${APP}/.MainActivity`); await wait(1500);
    await page("location.hash = '#library'"); await wait(800); await page("document.querySelector('#bar .open').click()"); await wait(1200); picture('4-player');
    key('BACK'); check('Back closes the full-screen player', await until(() => page("document.querySelector('#stage').hidden")));
    await wait(600); key('BACK'); check('Back again goes to the page before', await until(() => page("location.hash === '#release-dosa-disco'")));
    await wait(600); key('BACK'); check('and then to Home', await until(() => page("['', '#home'].includes(location.hash)")));
    await wait(600); key('BACK'); const away = () => !sh('dumpsys activity activities').match(/topResumedActivity=.*/)?.[0].includes(APP);
    check('Back from Home leaves the app', await until(away));
    const from = await position(); await wait(4000); check('the music is still on', await position() - from > 2.5);
  },
  async 'Takes the Spotify sign-in address'() {
    await page("window.address = ''; Capacitor.Plugins.App.addListener('appUrlOpen', (e) => { window.address = e.url; }); 1");
    sh("am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'haadu-haadu://callback?error=access_denied'");
    check('the address reaches the page', await until(() => page("window.address.startsWith('haadu-haadu://callback')")), await page('window.address'));
  },
  async 'Survives losing its page'() {
    adb('root'); adb('wait-for-device'); await wait(1500);
    const app = sh(`pidof ${APP}`).trim(), last = await song();
    sh("kill -9 $(ps -A -o PID,NAME | grep webview:sandboxed | awk '{print $1}')"); await wait(3000);
    check('the page starts again', await until(() => page("!!document.querySelector('#bar .now b')"), 40));
    check('the app never closed', sh(`pidof ${APP}`).trim() === app);
    check('it remembers the song', await song() === last, last);
  },
  async 'Leaves a clean log'() {
    // Capacitor also sets the screen's margins once before the page exists, which it reports and then does again.
    const bad = sh('logcat -d').split('\n').filter((l) => /FATAL EXCEPTION|ANR in com\.hemanthkumar|E Capacitor/.test(l) && !/Error injecting safe area CSS/.test(l));
    check('no errors', !bad.length, bad.slice(0, 5).join('\n'));
  },
};

adb('install', '-r', process.argv[2]);
for (const [name, step] of Object.entries(steps)) { console.log(`\n${name}`); try { await step(); } catch (e) { check(name, false, e.message); } }
sh('cmd connectivity airplane-mode disable');
console.log(failed ? `\n${failed} failed` : '\nAll good'); process.exit(failed ? 1 : 0);
