// Original procedural soundscape. No recordings, permission prompts or network.
// The window is to the right of the listener, the turntable to the left.
let ctx, master, water, needle, timer, nextChime;
let shower, raining = false;
let enabled = false, view = 'home';
const pick = (a,b) => a + Math.random() * (b-a);
const now = () => ctx.currentTime;

function level(target, value, seconds=.14) {
  target.cancelScheduledValues(now());
  target.setTargetAtTime(value, now(), seconds);
}
function stage(amount, pan) {
  const g = ctx.createGain();
  g.gain.value = amount;
  const stereo = ctx.createStereoPanner();
  stereo.pan.value = pan;
  g.connect(stereo).connect(master);
  return g;
}
function noise(seconds) {
  const data = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
  const values = data.getChannelData(0);
  for (let i=0; i<values.length; i++) values[i]=Math.random()*2-1;
  return data;
}
function swell(buffer, pan, frequency, rate) {
  const source=ctx.createBufferSource(), tone=ctx.createBiquadFilter(), gain=ctx.createGain();
  const lfo=ctx.createOscillator(), breadth=ctx.createGain();
  tone.type='bandpass';
  tone.frequency.value=frequency;
  tone.Q.value=.52;
  gain.gain.value=.064;
  breadth.gain.value=.048;
  lfo.frequency.value=rate;
  lfo.connect(breadth).connect(gain.gain);
  const filterDepth=ctx.createGain();
  filterDepth.gain.value=frequency*.36;
  lfo.connect(filterDepth).connect(tone.frequency);
  source.buffer=buffer;
  source.loop=true;
  const position=ctx.createStereoPanner();
  position.pan.value=pan;
  source.connect(tone).connect(gain).connect(position).connect(water);
  source.start(0,pick(0,buffer.duration));
  lfo.start();
}
function build() {
  ctx = new AudioContext();
  master=ctx.createGain();
  master.gain.value=0;
  master.connect(ctx.destination);
  water=stage(0,.16);
  const surf=noise(5.1);
  swell(surf,-.50,260,.094);
  swell(surf,.55,480,.133);
  swell(surf,.28,940,.076);
  needle=noise(.18);
  shower=stage(0,.18);
  // Separate, decorrelated rain layers for the roof and the window.
  for (const [pitch, pan, gain] of [[1350,-.44,.038],[3650,.45,.021]]) {
    const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
    const volume=ctx.createGain(), stereo=ctx.createStereoPanner();
    src.buffer=surf;
    src.loop=true;
    filter.type='bandpass';
    filter.frequency.value=pitch;
    filter.Q.value=.8;
    volume.gain.value=gain;
    stereo.pan.value=pan;
    src.connect(filter).connect(volume).connect(stereo).connect(shower);
    src.start(0,pick(0,surf.duration));
  }
}
// Damped transients, from tiny needle pops to the soft shuffling of a sleeve.
function tick(at, duration, pitch, amp, pan) {
  const src=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
  src.buffer=needle;
  filter.type='bandpass';
  filter.frequency.value=pitch;
  filter.Q.value=1.4;
  const envelope=stage(0,pan);
  envelope.gain.setValueAtTime(0,at);
  envelope.gain.linearRampToValueAtTime(amp,at+duration*.07);
  envelope.gain.exponentialRampToValueAtTime(.00001,at+duration);
  src.connect(filter).connect(envelope);
  src.start(at);
  src.stop(at+duration);
}
function bell(at, hz) {
  // The high partials decay first, like a little brass tube.
  const pan=pick(.23,.58);
  for (const [ratio, volume, tail] of [[1,.025,3.6],[2.76,.006,1.5],[5.40,.0018,.58]]) {
    const tone=ctx.createOscillator(), envelope=stage(0,pan);
    tone.frequency.value=hz*ratio;
    envelope.gain.setValueAtTime(0,at);
    envelope.gain.linearRampToValueAtTime(volume,at+.013);
    envelope.gain.exponentialRampToValueAtTime(.00001,at+tail);
    tone.connect(envelope);
    tone.start(at);
    tone.stop(at+tail);
  }
}
function chime() {
  const notes=[587.33,659.26,783.99,880,987.77];
  const i=Math.floor(pick(0,notes.length));
  bell(now(),notes[i]);
  bell(now()+pick(.19,.48),notes[(i+2)%notes.length]);
  nextChime=now()+pick(12,23);
}
export function rain(on) {
  raining=!!on;
  if (enabled && ctx) ambient();
}
function ambient() {
  level(shower.gain,raining ? (view==='window' ? 1 : .68) : 0, .38);
  level(water.gain, view==='window'? .90 : view==='home'? .57 : .38, .5);
}
function scatter() {
  if (!enabled || document.hidden) return;
  if (view==='window' && now()>=nextChime) chime();
  if (raining) {
    for (let i=0;i<5;i++) {
      tick(now()+pick(0,.29),pick(.026,.088),pick(840,4300),pick(.012,.034),pick(-.66,.88));
    }
  }
  if (view==='deck') tick(now(),pick(.007,.028),pick(1100,3400),pick(.012,.048),-.48);
  timer=setTimeout(scatter,pick(330,990));
}

export function cue(place) {
  if (place!=='lamp') view=place;
  if (!enabled || document.hidden || !ctx) return;
  ambient();
  if (place==='window' && now()>nextChime-10) chime();
  if (place==='books') {
    tick(now(),.15,1800,.046,.5);
    tick(now()+.14,.17,920,.058,.4);
  }
  if (place==='lamp' || place==='deck') {
    const pan=place==='lamp' ? .40 : -.55;
    tick(now(),.018,2650,.12,pan);
    tick(now()+.035,.055,560,.17,pan);
  }
}

async function sync() {
  clearTimeout(timer);
  if (!ctx) return;
  if (document.hidden || !enabled) {
    if (document.hidden) await ctx.suspend();
    else {
      level(master.gain,0,.045);
      timer=setTimeout(() => { if (!enabled) ctx.suspend(); },300);
    }
    return;
  }
  await ctx.resume();
  if (!enabled || document.hidden) return;
  clearTimeout(timer);
  level(master.gain,.65,.2);
  ambient();
  scatter();
}
document.addEventListener('visibilitychange', () => { sync().catch(()=>{}); });

export async function sound(on) {
  if (on && !ctx) build();
  enabled=!!on;
  if (enabled) nextChime=now()+pick(3,7);
  try { await sync(); }
  catch (error) { enabled=false; throw error; }
}
