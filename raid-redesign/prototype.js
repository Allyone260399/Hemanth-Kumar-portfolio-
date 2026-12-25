{
// ---------- sample data ----------
const RAIDS = [
  {id: 'lugia', boss: 'Lugia', stars: 5, gym: 'Old Clock Tower', walk: 6, need: 5, meet: 'By the main door', x: 47, y: 38, slots: [
    {t: '17:45', leave: '17:37', firm: ['Fernwick', 'Suri_08'], maybe: []},
    {t: '18:00', leave: '17:52', firm: ['MossyBadger', 'TramRider22', 'Nilgiri_K'], maybe: ['QuietOtter']},
    {t: '18:15', leave: '18:07', firm: [], maybe: ['PixelPaati']}]},
  {id: 'hooh', boss: 'Ho-Oh', stars: 5, gym: 'Lake Bandstand', walk: 11, need: 5, meet: 'On the front steps', x: 82, y: 66, slots: [
    {t: '18:10', leave: '17:57', firm: ['Tarn_', 'BusStopBen', 'Meadowlark', 'Jo_Rides', 'Copperleaf', 'Isha_G', 'NoonOwl', 'Tilly77'], maybe: []}]},
  {id: 'onix', boss: 'Onix', stars: 1, gym: 'Stone Bridge', walk: 3, need: 1, meet: 'On the bridge', x: 21, y: 63, slots: [
    {t: 'Now', leave: 'now', firm: [], maybe: []}]},
  {id: 'regidrago', boss: 'Regidrago', stars: 5, gym: 'Hilltop Library', walk: 14, need: 5, meet: 'At the bike racks', x: 82, y: 22, slots: [
    {t: '18:30', leave: '18:14', firm: ['Wrenfield'], maybe: []}]}
];
const HUES = ['#7A4FC9', '#B8483A', '#1F7A8C', '#8A6A12', '#3D7A3B', '#A83E7D', '#4B5FA8', '#8C5230'];
const raid = id => RAIDS.find(r => r.id === id);
const start = () => ({view: 'near', sort: 'likely', id: 'lugia', slot: 1, mine: null, step: 0, trouble: null, out: [], extra: [], time: null, held: null});

// ---------- the ring: one part per person needed ----------
function ring(firm, maybe, need, mid = '', dark = false) {
  const n = Math.min(need, 12), all = firm + maybe, state = all >= need ? 'on' : need - all <= 2 ? 'filling' : 'quiet';
  const col = dark ? '#fff' : {on: '#0B7F56', filling: '#D98200', quiet: '#7A839B'}[state];
  let s = '';
  for (let i = 0; i < n; i++) {
    const got = i < firm || state === 'on', half = !got && i < all;
    s += `<circle cx="30" cy="30" r="24" fill="none" stroke="${got || half ? col : dark ? '#ffffff55' : '#D7DCE8'}" stroke-width="${half ? 3.5 : 7}" pathLength="${n * 100}" stroke-dasharray="${n === 1 ? 100 : 86} ${n * 100}" stroke-dashoffset="${-i * 100 - (n === 1 ? 0 : 7)}" transform="rotate(-90 30 30)"/>`;
  }
  const c = dark ? '#fff' : '#17203B';
  const body = mid || (state === 'on' ? `<path d="M21 31l6.500 6.500L40 24" fill="none" stroke="${dark ? '#fff' : col}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<text x="30" y="37" text-anchor="middle" font-size="20" font-weight="700" fill="${c}">${all}</text>`);
  return `<svg viewBox="0 0 60 60" aria-hidden="true">${s}${body}</svg>`;
}
const stars = n => `<g fill="#17203B">${[...Array(n)].map((_, i) => {
  const a = n === 1 ? [30, 30, 2.1] : [30 + 9 * Math.sin(i * 1.2566), 30 - 9 * Math.cos(i * 1.2566), 1];
  return `<path transform="translate(${a[0].toFixed(1)} ${a[1].toFixed(1)}) scale(${a[2]})" d="M0-4.500L1.300-1.500 4.500-1.300 2 .8 2.800 4 0 2.200-2.800 4-2 .8-4.500-1.300-1.300-1.500z"/>`; }).join('')}</g>`;

// ---------- counting ----------
function count(S, r, i) {
  const s = r.slots[i], here = S.mine && S.id === r.id && S.slot === i;
  let firm = s.firm.filter(n => !here || !S.out.includes(n)).length + (here ? S.extra.length : 0), maybe = s.maybe.length;
  if (here) S.mine === 'firm' ? firm++ : maybe++;
  if (r.need === 1) firm = 1;
  const all = firm + maybe, miss = Math.max(0, r.need - all);
  return {firm, maybe, all, miss, state: !miss ? 'on' : miss <= 2 ? 'filling' : 'quiet'};
}
const best = (S, r) => S.mine && S.id === r.id && S.view === 'near' ? S.slot : r.slots.map((s, i) => i).sort((a, b) => count(S, r, b).all - count(S, r, a).all)[0];
function words(S, r, i) {
  const c = count(S, r, i), at = r.slots[i].t === 'Now' ? '' : ' at ' + r.slots[i].t;
  if (S.mine && S.view === 'near' && S.id === r.id) return c.state === 'on' ? `You're going${S.time ? ' at ' + S.time : at}` : `Waiting for ${c.miss} more${at}`;
  if (r.need === 1) return 'You can win this alone';
  if (c.state === 'on') return `On${at}, ${c.all} going`;
  if (c.state === 'filling') return `${c.miss} more ${c.miss === 1 ? 'turns' : 'turn'} it on${at}`;
  return `Quiet, ${c.miss} more needed${at}`;
}

// ---------- drawing ----------
const MAP = `<svg viewBox="0 0 340 230" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="340" height="230" fill="#D5E8CC"/>
<path d="M205 118q50-34 140-10v125H232q-54-60-27-115z" fill="#9ED0EE"/><path d="M216 126q46-28 130-7v114H243q-49-56-27-107z" fill="#B4DDF4"/>
<path d="M-10 62Q90 88 160 84T350 38M66-10Q82 90 70 240M160 84Q176 160 150 240M-10 176q90-26 170-6M250-10q-14 40 10 72" fill="none" stroke="#fff" stroke-width="13"/>
<g fill="#C7BFDD"><path d="M94 22h40v34H94zM8 14h36v30H8zM186 22h44v34h-44zM92 192h34v30H92zM10 196h40v26H10z"/></g><g fill="#EEE9F7"><path d="M94 16h40v34H94zM8 8h36v30H8zM186 16h44v34h-44zM92 186h34v30H92zM10 190h40v26H10z"/></g>
<g fill="#8FBF86"><circle cx="24" cy="112" r="13"/><circle cx="44" cy="128" r="10"/><circle cx="112" cy="122" r="12"/><circle cx="130" cy="142" r="9"/><circle cx="296" cy="86" r="11"/><circle cx="318" cy="72" r="9"/></g>
<g fill="#A9D3A0"><circle cx="21" cy="108" r="9"/><circle cx="42" cy="125" r="6"/><circle cx="109" cy="118" r="8"/><circle cx="294" cy="83" r="7"/></g>
<circle cx="152" cy="176" r="22" fill="#3049D6" opacity=".18"/><circle cx="152" cy="176" r="9" fill="#3049D6" stroke="#fff" stroke-width="4"/></svg>`;
const bar = (t, inv = '') => `<div class="bar ${inv}"><span>${t}</span><svg viewBox="0 0 44 16" aria-hidden="true" fill="currentColor"><path d="M1 11h3v4H1zM6 8h3v7H6zM11 5h3v10h-3zM16 2h3v13h-3z"/><rect x="25" y="3" width="16" height="11" rx="3"/></svg></div>`;
const back = (a, t) => `<div class="top"><button class="bk" data-a="${a}" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg></button><h3 tabindex="-1">${t}</h3></div>`;

const VIEWS = {
  near(S) {
    const list = [...RAIDS].sort((a, b) => S.sort === 'close' ? a.walk - b.walk
      : count(S, a, best(S, a)).miss - count(S, b, best(S, b)).miss || b.stars - a.stars);
    return bar('17:20') + `<div class="in"><div class="map">${MAP}${RAIDS.map(r => { const c = count(S, r, best(S, r));
      return `<button class="pin" style="left:${r.x}%;top:${r.y}%" data-a="open" data-v="${r.id}" aria-label="${r.boss}, ${words(S, r, best(S, r))}">${ring(c.firm, c.maybe, r.need, stars(r.stars))}</button>`; }).join('')}</div>
      <h3 tabindex="-1">Raids near you</h3>
      <div class="sort"><button data-a="sort" data-v="likely" aria-pressed="${S.sort === 'likely'}">Most likely</button><button data-a="sort" data-v="close" aria-pressed="${S.sort === 'close'}">Closest</button></div>
      ${list.map(r => { const i = best(S, r), c = count(S, r, i);
        return `<button class="row" data-a="open" data-v="${r.id}">${ring(c.firm, c.maybe, r.need)}<span><b>${r.boss}</b><small>${r.gym}, ${r.walk} min walk</small><span class="st ${c.state}">${words(S, r, i)}</span></span></button>`; }).join('')}</div>`;
  },
  raid(S) {
    const r = raid(S.id), c = count(S, r, S.slot), s = r.slots[S.slot], solo = r.need === 1;
    const top = best(S, r), away = top !== S.slot && count(S, r, top).all > c.all;
    return bar('17:20') + `<div class="in">${back('near', r.boss)}
      <p class="sub">${r.stars === 1 ? 'One-star' : 'Five-star'} raid at ${r.gym}, ${r.walk} min walk</p>
      <div class="hero2">${ring(c.firm, c.maybe, r.need)}<b class="${c.state}">${words(S, r, S.slot)}</b><span class="sub">${solo ? 'No need to wait for a group' : `Needs about ${r.need} people`}</span></div>
      ${solo ? '' : `<p class="lab" id="lt">Choose a time</p><div role="radiogroup" aria-labelledby="lt">${r.slots.map((x, i) => { const k = count(S, r, i);
        return `<button class="row slot" role="radio" aria-checked="${i === S.slot}" data-a="slot" data-v="${i}">${ring(k.firm, k.maybe, r.need)}<span><b>${x.t}</b><small>${k.firm} going${k.maybe ? `, ${k.maybe} if it fills` : ''}</small></span></button>`; }).join('')}</div>`}
      ${away ? `<p class="tip">${r.slots[top].t} is closer to starting. Two half-full groups can't win, but one full group can.</p>` : ''}</div>
      <div class="ft"><button class="cta" data-a="join" data-v="firm">${solo ? 'Go now' : `I'm going at ${s.t}`}</button>${solo || c.state === 'on' ? '' : '<button class="cta alt" data-a="join" data-v="maybe">Only if it fills</button>'}</div>`;
  },
  plan(S) {
    const r = raid(S.id), s = r.slots[S.slot], c = count(S, r, S.slot), t = S.time || s.t;
    if (c.state !== 'on' && !S.trouble) {
      const top = best(S, r), away = top !== S.slot && count(S, r, top).all >= c.all;
      return bar('17:21') + `<div class="in">${back('near', r.boss)}<div class="hero2">${ring(c.firm, c.maybe, r.need)}<b>Waiting for ${c.miss} more</b><span class="sub">${S.mine === 'maybe' ? "Stay where you are. We'll tell you the moment it's on." : `You're going at ${t}. We'll tell you when it's on.`}</span></div>
        <p class="tip">If the raid isn't on by ${s.leave}, when you'd need to leave, we'll let you know and take you off the list.</p>
        ${away ? `<p class="tip">${count(S, r, top).all} people chose ${r.slots[top].t}. <button data-a="move" data-v="${top}">Move to ${r.slots[top].t}</button></p>` : ''}</div>
        <div class="ft"><button class="cta alt" data-a="leave">Take me off the list</button></div>`;
    }
    const crew = [...s.firm, ...s.maybe, ...S.extra], late = crew.length > 3 ? crew[2] : null;
    const tag = n => S.out.includes(n) ? ['no', "Can't come"] : n === 'Devi_R' ? ['here', 'Joining remotely']
      : S.step === 0 ? ['', 'Going'] : S.step === 1 ? n === late ? ['', 'Going'] : ['way', 'On the way']
      : S.step === 2 && n === late ? ['way', 'On the way'] : ['here', 'Here'];
    const you = [['', 'Going'], ['way', 'On the way'], ['here', 'Here'], ['here', 'Here']][S.step];
    const show = crew.length > 5 ? crew.slice(0, 4) : crew, n = c.all;
    const li = (name, i, [k, w], say) => `<li><i style="background:${HUES[i % 8]}" aria-hidden="true">${name[0]}</i><span>${name}${say ? `<em>${say}</em>` : ''}</span><b class="tag ${k}">${w}</b></li>`;
    const solo = r.need === 1, go = S.time ? '18:07' : s.leave;
    const clock = solo ? ['17:21', '17:21', '17:24', '17:24'][S.step] : ['17:21', go, t.replace(/(\d+):(\d+)/, (_, h, m) => { const q = h * 60 + +m - 2; return `${q / 60 | 0}:${String(q % 60).padStart(2, '0')}`; }), t][S.step];
    const body = S.trouble === 'open' ? `<p class="lab">Save this raid</p>
        <button class="row" data-a="fix" data-v="remote"><span><b>Ask a friend to join remotely</b><small>Devi_R is online and has a remote pass</small></span></button>
        <button class="row" data-a="fix" data-v="later"><span><b>Move everyone to 18:15</b><small>PixelPaati can come then</small></span></button>
        <button class="row" data-a="fix" data-v="switch"><span><b>Go to Ho-Oh</b><small>On at 18:10, 11 min walk</small></span></button>` : '';
    const head = S.trouble === 'open' ? `<b>1 short</b><span class="sub">TramRider22 can't make it</span>`
      : S.step === 3 || solo && S.step === 2 ? `<b>${solo ? "You're here" : 'Everyone is here'}</b><span class="sub">${r.meet}</span>`
      : S.step === 2 ? `<b>${n - 1} of ${n} are here</b><span class="sub">${r.meet}</span>`
      : `<b>${solo ? 'Ready when you are' : `Raid is on, ${t}`}</b><span class="sub">${S.step ? `Meet: ${r.meet.toLowerCase()}` : solo ? `${r.walk} min walk` : `Leave by ${go}. ${r.walk} min walk`}</span>`;
    const foot = S.trouble === 'open' ? '<button class="cta alt" data-a="leave">Leave the group</button>'
      : S.step === 0 ? `<button class="cta" data-a="step">I'm on my way</button><button class="cta alt" data-a="leave">I can't come</button>`
      : S.step === 1 ? `<button class="cta" data-a="step">I'm here</button>`
      : S.step === 2 && late ? `<button class="cta" disabled>Start together</button><button class="cta alt" data-a="step">Send “We'll wait for you”</button>`
      : '<button class="cta" data-a="go">Start together</button>';
    return bar(clock) + `<div class="in">${back('near', r.boss)}<p class="sub">${r.gym}</p>
      <div class="hero2 pop">${ring(c.firm, c.maybe, r.need)}${head}</div>${body}
      <p class="lab">${solo ? 'You' : 'Your group'}</p><ul class="who">${li('You', 0, you)}${show.map((x, i) => li(x, i + 1, tag(x),
        S.step === 2 && x === late ? 'Says: Running 5 minutes late' : S.step === 0 && s.maybe.includes(x) && !S.trouble ? 'Was waiting for it to fill' : '')).join('')}</ul>
      ${crew.length > show.length ? `<p class="sub" style="margin-top:.6em">and ${crew.length - show.length} more</p>` : ''}</div><div class="ft">${foot}</div>`;
  },
  done(S) {
    const r = raid(S.id), n = count(S, r, S.slot).all;
    return bar(S.time || (r.slots[S.slot].t === 'Now' ? '17:24' : r.slots[S.slot].t), 'inv') + `<div class="full">${ring(r.need, 0, r.need, '', true)}<h3 tabindex="-1">${n > 1 ? `All ${n} of you are in` : "You're in"}</h3><p>${n > 1 ? 'Everyone in the group enters the same battle.' : ''} The usual ${r.boss} raid starts from here.</p><button class="cta" data-a="again">Start again</button></div>`;
  }
};
const draw = S => VIEWS[S.view](S);

// ---------- clickable phone ----------
const $ = id => document.getElementById(id), demo = $('demo');
let S = start();
const HINTS = S => S.view === 'near' && S.mine ? `You are in the ${raid(S.id).boss} group. Open it to carry on, or look at another raid.` : S.view === 'near' ? 'Rings show how full each raid is. Lugia is one person short, so open it.'
  : S.view === 'raid' ? (S.id === 'lugia' && S.slot === 1 ? 'Four of the five people needed have answered. Choose either blue button and see what your answer does.' : 'Choose an answer, or go back and compare the other raids.')
  : S.view === 'done' ? 'Start again and try Regidrago to see a raid that has not filled yet.'
  : S.trouble === 'open' ? 'You found out before you got there. Pick a way to save the raid.'
  : count(S, raid(S.id), S.slot).state !== 'on' ? 'Not enough people yet, so nobody is asked to leave home.'
  : S.step < 2 && S.id === 'lugia' && !S.trouble ? 'The raid is on. Set off, or use the button below to see what happens when someone cancels.'
  : S.step === 2 ? 'One person is late and has told the group with a ready-made message.' : 'Carry on to the gym and start together.';
function paint(focus) {
  demo.innerHTML = draw(S);
  $('hint').textContent = HINTS(S);
  $('drop').disabled = !(S.view === 'plan' && S.id === 'lugia' && S.slot === 1 && S.step < 2 && !S.trouble);
  if (focus) (demo.querySelector(focus) || demo.querySelector('h3')).focus({preventScroll: true});
}
const ACT = {
  open: v => { if (S.mine && S.id === v) S.view = 'plan'; else S = {...start(), sort: S.sort, view: 'raid', id: v, slot: best(start(), raid(v)), held: S.mine ? S : null}; },
  near: () => { S = S.held ? {...S.held, sort: S.sort} : S.mine ? {...S, view: 'near'} : {...start(), sort: S.sort}; },
  sort: v => { S.sort = v; return `[data-a=sort][data-v=${v}]`; },
  slot: v => { S.slot = +v; return `[data-a=slot][data-v="${v}"]`; },
  join: v => { S = {...S, view: 'plan', mine: v, step: 0, held: null}; if (count(S, raid(S.id), S.slot).state === 'on') S.mine = 'firm'; },
  move: v => { S.slot = +v; if (count(S, raid(S.id), S.slot).state === 'on') S.mine = 'firm'; },
  leave: () => { S = {...start(), sort: S.sort}; },
  step: () => { S.step++; },
  go: () => { S.view = 'done'; },
  again: () => { S = start(); },
  fix: v => { if (v === 'switch') S = {...start(), view: 'plan', id: 'hooh', slot: 0, mine: 'firm'};
    else S = {...S, trouble: 'fixed', extra: [v === 'remote' ? 'Devi_R' : 'PixelPaati'], time: v === 'later' ? '18:15' : null}; }
};
demo.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) paint(ACT[b.dataset.a](b.dataset.v) || 'h3'); });
demo.addEventListener('keydown', e => {
  const d = {ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1}[e.key];
  if (!d || !e.target.matches('[role=radio]')) return;
  e.preventDefault(); const n = raid(S.id).slots.length; paint(ACT.slot((S.slot + d + n) % n));
});
$('drop').onclick = () => { S = {...S, trouble: 'open', out: ['TramRider22']}; paint('h3'); };
$('again').onclick = () => { S = start(); paint(); };
paint();

// ---------- still pictures of the same screens ----------
const base = {...start(), view: 'plan', mine: 'firm'};
$('track').innerHTML = [
  [{}, 'Which raid will happen?', 'Raids are sorted by how likely they are to go ahead, not only by distance.'],
  [{view: 'raid'}, 'Two ways to say yes', 'A firm yes, or a yes that only counts once enough people agree.'],
  [base, 'The raid is on', 'The last answer switches it on. Everyone gets a time to leave, not just a start time.'],
  [{...base, trouble: 'open', out: ['TramRider22']}, 'Someone drops out', 'You hear about it on the way, with three ways to save the raid.'],
  [{...base, step: 2}, 'Meeting up', 'You can see who is here, and one tap tells a late player you will wait.']
].map(([s, t, d]) => `<figure><div class="ph" role="img" aria-label="Screen: ${t}"><div inert style="display:contents">${draw({...start(), ...s})}</div></div><figcaption><b>${t}</b>${d}</figcaption></figure>`).join('');
$('rings').innerHTML = [[1, 0, 5, 'Quiet', 'One of five. Nobody is asked to leave home yet.'], [3, 1, 5, 'Filling', 'Three going. The thin part is someone waiting for it to fill.'],
  [5, 0, 5, 'On', 'Enough people. Everyone gets a time to leave.'], [20, 0, 1, 'Full', 'Twenty is the limit, so the next answer starts a second group.', '20']]
  .map(([f, m, n, t, d, x]) => `<li>${ring(f, m, n, x ? `<circle cx="30" cy="30" r="20" fill="#fff"/><text x="30" y="37" text-anchor="middle" font-size="20" font-weight="700" fill="#0B7F56">${x}</text>` : `<circle cx="30" cy="30" r="20.500" fill="#fff"/>` + (f + m >= n ? '<path d="M21 31l6.500 6.500L40 24" fill="none" stroke="#0B7F56" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>' : `<text x="30" y="37" text-anchor="middle" font-size="20" font-weight="700" fill="#17203B">${f + m}</text>`))}<b>${t}</b><span>${d}</span></li>`).join('');
}
