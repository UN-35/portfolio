import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const root = document.documentElement, stage = $('#stage'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── rooms come straight from the HTML list ───────── */
const ROOMS = $$('.room').map(el => ({ el, id: el.id, name: el.dataset.name, a: new THREE.Color(el.dataset.a), b: new THREE.Color(el.dataset.b),
  dance: 'dance' in el.dataset, ants: 'ants' in el.dataset, line: $('.line', el).textContent, links: $('.links', el), found: new Set() }));
let room = Math.max(0, ROOMS.findIndex(r => '#' + r.id === location.hash));

/* ───────── ceiling light: flips between the shadow room and the plain list ───────── */
let dark = true;
function ceiling(lit) {
  dark = !lit; root.classList.toggle('dark', dark); $('#ceiling').setAttribute('aria-pressed', lit); $('#ceiling').textContent = lit ? 'Back to the dark' : 'Ceiling light';
  if (lit) { const r = ROOMS[room]; scrollTo(0, 0); if (room) r.el.scrollIntoView(); }
}
$('#ceiling').onclick = () => { click(); ceiling(dark); };

/* ───────── sound: nothing plays before a click ───────── */
let ac, master, muted = false;
function wake() { if (!ac) try { ac = new AudioContext(); master = ac.createGain(); master.connect(ac.destination); } catch {} ac?.resume(); }
function env(v, d, at = ac.currentTime) { const g = ac.createGain(); g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(.0001, at + d); g.connect(master); return g; }
function tone(f, v, d, type = 'sine', to, at) { if (!ac) return; at ??= ac.currentTime; const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + d); o.connect(env(v, d, at)); o.start(at); o.stop(at + d); }
let noiseBuf; function noise(v, d, hz, at) { if (!ac) return; at ??= ac.currentTime; if (!noiseBuf) { noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random()*2-1; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(); s.buffer = noiseBuf; f.type = 'highpass'; f.frequency.value = hz; s.connect(f).connect(env(v, d, at)); s.start(at, Math.random()*.5, d); }
function click() { wake(); tone(2100, .08, .03, 'square', 500); tone(150, .22, .2, 'sine', 75); }
$('#sound').onclick = e => { muted = !muted; wake(); if (master) master.gain.value = muted ? 0 : 1; e.target.textContent = muted ? 'Sound off' : 'Sound on'; e.target.setAttribute('aria-pressed', !muted); };

// A small 98 BPM beat in E minor, scheduled a little ahead so it stays tight.
const STEP = 60 / 98 / 4; let beatOn = false, beatStart = 0, beatStep = 0;
const KICK = 'x..x..x...x.....', SNARE = '....x.......x..x', HAT = 'x.x.x.xxx.x.x.xx', BASS = [41.2,0,0,41.2,0,0,49,0,0,0,55,0,0,0,36.7,0], MEL = [329.6,0,0,392,0,0,493.9,0,0,440,0,0,392,0,370,0];
function setBeat(on) { if (on) wake(); if (on && !ac) return; beatOn = on; beatStart = ac ? ac.currentTime + .08 : 0; beatStep = 0; $$('[data-beat]').forEach(b => b.textContent = on ? 'Stop the beat' : 'Play the beat'); }
setInterval(() => { if (!beatOn || !ac) return; while (beatStart + beatStep*STEP < ac.currentTime + .25) { const t = beatStart + beatStep*STEP, i = beatStep % 16, bar = beatStep/16|0;
  if (t > ac.currentTime - .02) { if (KICK[i] === 'x') tone(130, .55, .26, 'sine', 38, t); if (SNARE[i] === 'x' && !(i === 15 && bar%2 === 0)) { noise(.2, .16, 1400, t); tone(190, .14, .1, 'triangle', 120, t); }
    if (HAT[i] === 'x') noise(.055, .04, 7500, t); if (BASS[i]) tone(BASS[i]*(bar%4 === 3 ? 1.335 : 1), .4, .34, 'triangle', undefined, t); if (MEL[i] && bar > 0) tone(MEL[i]*(bar%4 === 3 ? 1.335 : 1), .06, .5, 'sine', undefined, t); }
  beatStep++; } }, 60);
document.addEventListener('click', e => { if (e.target.closest('[data-beat]')) setBeat(!beatOn); });

/* ───────── screenshots pop up over the list; arrows walk through that project's pictures ───────── */
const pop = $('#pop'); let set = [], at = 0;
function showShot(i) {
  at = (i + set.length) % set.length; const a = set[at], src = $('img', a), img = $('img', pop);
  img.src = a.href; img.alt = src.alt; $('span', pop).textContent = $('figcaption', a.parentNode).textContent;
  $$('[data-go]', pop).forEach(b => b.hidden = set.length < 2);
}
$$('.shots').forEach(g => g.addEventListener('click', e => { const a = e.target.closest('a'); if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); set = $$('a', g); showShot(set.indexOf(a)); pop.showModal(); }));
pop.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) showShot(at + +b.dataset.go); else if (!e.target.closest('p')) pop.close(); });
pop.addEventListener('keydown', e => { const d = { ArrowLeft:-1, ArrowRight:1 }[e.key]; if (d) { e.preventDefault(); showShot(at + d); } });

start().catch(err => { console.error(err); root.classList.remove('dark'); $('#tools').remove(); }); // no WebGL? the list is the site

async function start() {
/* ───────── scene constants (must match tools/bake.html) ───────── */
const LX = 5.5, LZ = 8, OFF = 6, W = 8.4, FLOOR = -4.2, CY = -.25;
const small = Math.min(innerWidth, innerHeight) < 600;
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const res = await fetch('rooms.bin', { cache: 'no-cache' }); if (!res.ok) throw new Error('rooms.bin ' + res.status);
const bin = new Int16Array(await res.arrayBuffer());
let seed = 11; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

renderer.toneMapping = THREE.ACESFilmicToneMapping; stage.prepend(renderer.domElement);
const scene = new THREE.Scene(), shadowScene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .1, 160), flat = new THREE.Camera();
const RECT = new THREE.Vector4(0, 4, 16, 9); // wall area covered by the shadow map: centre, half size
const rt = new THREE.WebGLRenderTarget(small ? 2048 : 4096, small ? 1152 : 2304, { samples: 4, depthBuffer: false });

/* ───────── plaster, painted once into a texture ───────── */
const FBM = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
  float fbm(vec2 p){return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.7+3.)*.15+vn(p*11.)*.08;}`;
const plaster = new THREE.WebGLRenderTarget(small ? 2048 : 4096, small ? 1024 : 2048, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping, anisotropy: 4 });
{ const s = new THREE.Scene(), m = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({ depthTest:false, vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 v;${FBM} void main(){vec2 p=v*vec2(40.,20.)+50.;float e=.012,c=fbm(p*6.);vec2 n=vec2(fbm((p+vec2(e,0.))*6.)-c,fbm((p+vec2(0.,e))*6.)-c)/e;gl_FragColor=vec4(n*.08+.5,fbm(p*1.3),1.);}` }));
  m.frustumCulled = false; s.add(m); renderer.setRenderTarget(plaster); renderer.render(s, flat); renderer.setRenderTarget(null); }

const U = { uL:{value:new THREE.Vector3(0,1.4,LZ)}, uCol:{value:new THREE.Color()}, uPow:{value:0}, uSoft:{value:.1}, uMap:{value:rt.texture}, uPl:{value:plaster.texture}, uRect:{value:RECT}, uTime:{value:0} };
// Exact shadows: every vertex is projected from the bulb onto the wall.
const castMat = new THREE.ShaderMaterial({ uniforms:U, depthTest:false, depthWrite:false, side:THREE.DoubleSide,
  vertexShader:`uniform vec3 uL; uniform vec4 uRect; void main(){ vec4 p=modelMatrix*instanceMatrix*vec4(position,1.); vec2 q=uL.xy+(p.xy-uL.xy)*uL.z/(uL.z-p.z); gl_Position=vec4((q-uRect.xy)/uRect.zw,0.,1.); }`,
  fragmentShader:`void main(){ gl_FragColor=vec4(1.); }` });
const WALL = `uniform vec3 uL,uCol; uniform float uPow,uSoft,uTime; uniform sampler2D uMap,uPl; uniform vec4 uRect;
  float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float shade(vec2 p,float r){ float s=0.,a=h21(gl_FragCoord.xy)*6.283; for(int i=0;i<14;i++){ float k=sqrt((float(i)+.5)/14.)*r, b=a+float(i)*2.39996;
      vec2 u=(p+vec2(cos(b),sin(b))*k-uRect.xy)/uRect.zw; if(abs(u.x)<1.&&abs(u.y)<1.) s+=texture2D(uMap,u*.5+.5).r; } return s/14.; }
  vec3 wall(vec2 p,float soft){ vec3 d=uL-vec3(p,0.); vec3 pl=texture2D(uPl,(p+vec2(20.,10.))/vec2(40.,20.)).xyz; vec2 n=(pl.xy-.5)/.08;
    float lit=max(dot(normalize(vec3(-n*.014,1.)),normalize(d)),0.); lit*=lit*90./(dot(d,d)+18.);
    return uCol*uPow*(lit*(.82+.3*pl.z)*(1.-shade(p,soft)*.965)+.006); }`;
const OUT = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n gl_FragColor.rgb+=(h21(gl_FragCoord.xy+uTime)-.5)*.022;`;
const VS = `varying vec3 vP; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(100,60), new THREE.ShaderMaterial({ uniforms:U, vertexShader:VS,
  fragmentShader:`varying vec3 vP;${WALL} void main(){ gl_FragColor=vec4(wall(vP.xy,uSoft)*(.55+.45*smoothstep(0.,.5,vP.y-(${FLOOR.toFixed(2)}))),1.);${OUT} }` })));
scene.add(new THREE.Mesh(new THREE.PlaneGeometry(100,50).rotateX(-Math.PI/2).translate(0,FLOOR,25), new THREE.ShaderMaterial({ uniforms:U, vertexShader:VS,
  // polished floor: follow the reflected ray back to the wall and sample the same light there
  fragmentShader:`varying vec3 vP;${WALL} void main(){ vec3 v=normalize(vP-cameraPosition); float f=.10+.75*pow(1.-abs(v.y),4.); v.y=-v.y; vec2 q=(vP+v*(vP.z/max(-v.z,.001))).xy; vec3 d=uL-vP;
    float l=90./(dot(d,d)+30.)*max(normalize(d).y,0.); gl_FragColor=vec4(wall(q,uSoft+vP.z*.09)*f*exp(-vP.z*.1)+uCol*uPow*l*.035,1.);${OUT} }` })));

/* ───────── junk ───────── */
function junk() {
  const ex = (s, d) => new THREE.ExtrudeGeometry(s, { depth:d, bevelEnabled:false, curveSegments:6 }).translate(0,0,-d/2);
  const hole = (s, r) => { const p = new THREE.Path(); p.absarc(0,0,r,0,Math.PI*2,true); s.holes.push(p); return s; };
  const poly = f => { const s = new THREE.Shape(); f.forEach(([x,y],i) => i ? s.lineTo(x,y) : s.moveTo(x,y)); s.closePath(); return s; };
  const gear = Array.from({length:40}, (_,i) => { const a = i/40*Math.PI*2, r = i%4<2 ? .98 : .76; return [Math.cos(a)*r, Math.sin(a)*r]; });
  const hex = Array.from({length:6}, (_,i) => [Math.cos(i*Math.PI/3)*.95, Math.sin(i*Math.PI/3)*.95]);
  const box = (x,y,z,tx=0,ty=0) => new THREE.BoxGeometry(x,y,z).translate(tx,ty,0), cyl = (a,b,h,n,ty=0) => new THREE.CylinderGeometry(a,b,h,n).translate(0,ty,0);
  const merge = (...g) => mergeGeometries(g.map(x => x.index ? x.toNonIndexed() : x)), stud = x => cyl(.16,.16,.3,8).rotateX(Math.PI/2).translate(x,.2,.2);
  return [ ex(hole(poly(gear), .2), .34), ex(hole(poly(hex), .34), .5), merge(cyl(.5,.5,.35,6,.75), cyl(.24,.24,1.5,8,-.1)),
    merge(new THREE.TorusGeometry(.32,.13,6,14).translate(0,.52,0), box(.2,1.1,.16,0,-.4), box(.3,.14,.16,.2,-.82), box(.24,.14,.16,.18,-.52)),
    box(1.12,1.12,1.12), new THREE.TetrahedronGeometry(1), cyl(.96,.96,.16,20).rotateX(Math.PI/2), merge(box(1.3,1,.24), stud(-.35), stud(.35)) ];
}
// rooms.bin: room count, 8 piece counts per room, then size,x,y,z per piece (grouped by type, biggest first)
const nRooms = bin[0], counts = Array.from({length:nRooms}, (_,r) => [...bin.subarray(1+r*8, 9+r*8)]); let off = 1 + nRooms*8;
if (nRooms !== ROOMS.length) throw new Error('rooms.bin is stale, rerun tools/bake.html');
const layout = counts.map(c => c.map(n => { const a = new Float32Array(n*4); for (let i = 0; i < n*4; i++) a[i] = bin[off+i] / (i%4 ? 2500 : 1e4); off += n*4; return a; }));
const sculpture = new THREE.Group(), caster = new THREE.Group(); scene.add(sculpture); shadowScene.add(caster);
const tones = ['#e9e4da','#a9adb3','#6f747c','#2c2d31','#d7b98a','#f6f4ef'].map(c => new THREE.Color(c));
const junkMat = new THREE.MeshStandardMaterial({ roughness:.42, metalness:.15 }), eu = new THREE.Euler(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3();
// The same pieces are reused in every room. Each keeps its shape, colour and tilt for life.
const pool = junk().map((geo, type) => {
  const n = Math.max(...counts.map(c => c[type])), im = new THREE.InstancedMesh(geo, junkMat, n), c = new THREE.InstancedMesh(geo, castMat, n);
  const o = { type, n, im, quat: [], axis: [], delay: new Float32Array(n), kick: new Float32Array(n*3), from: new Float32Array(n*4), to: new Float32Array(n*4), cur: new Float32Array(n*4) };
  for (let i = 0; i < n; i++) { const free = type===4 || type===5 ? 6 : 1.1; o.quat.push(new THREE.Quaternion().setFromEuler(eu.set((rnd()-.5)*free, (rnd()-.5)*free, rnd()*6.28)));
    o.axis.push(new THREE.Vector3(rnd()-.5, rnd()-.5, rnd()-.5).normalize()); o.delay[i] = rnd()*.4; o.kick.set([(rnd()-.5)*5, (rnd()-.35)*4, (rnd()-.4)*2.4], i*3); im.setColorAt(i, tones[rnd()*tones.length|0]); }
  c.instanceMatrix = im.instanceMatrix; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = c.frustumCulled = false; sculpture.add(im); caster.add(c); return o;
});
const tg = new THREE.CylinderGeometry(.006,.006,1,4).translate(0,.5,0), ties = [];
for (const t of [0,1,4,6]) { const safe = Math.min(...counts.map(c => c[t])); for (let i = 0; i < 9 && i < safe; i++) ties.push([pool[t], i]); }
const threads = new THREE.InstancedMesh(tg, new THREE.MeshBasicMaterial({ color:'#55504a', transparent:true, opacity:.5 }), ties.length), threadCast = new THREE.InstancedMesh(tg, castMat, ties.length);
threadCast.instanceMatrix = threads.instanceMatrix; threads.frustumCulled = threadCast.frustumCulled = false; sculpture.add(threads); caster.add(threadCast); threads.visible = false;

let flight = 1; const FLY = 1.7;
function retarget(r) { for (const o of pool) { o.from.set(o.cur); const a = layout[r][o.type]; for (let i = 0; i < o.n; i++) { const j = i*4; if (j < a.length) { o.to.set(a.subarray(j, j+4), j); if (!o.from[j]) o.from.set([0, a[j+1], a[j+2], a[j+3]], j); } else o.to.set([0, o.from[j+1], o.from[j+2], o.from[j+3]], j); } } }
function place(T) { // T: 0..1 through the flight
  for (const o of pool) { const { from, to, cur, kick } = o;
    for (let i = 0; i < o.n; i++) { const j = i*4, u = clamp((T - o.delay[i])/.6, 0, 1), e = u*u*u*(u*(u*6-15)+10), b = calm ? 0 : Math.sin(u*Math.PI);
      for (let k = 0; k < 4; k++) cur[j+k] = from[j+k] + (to[j+k]-from[j+k])*e;
      cur[j+1] += kick[i*3]*b; cur[j+2] += kick[i*3+1]*b; cur[j+3] = Math.min(6.6, cur[j+3] + kick[i*3+2]*b);
      q.copy(o.quat[i]); if (b > 0) q.premultiply(q2.setFromAxisAngle(o.axis[i], e*Math.PI*2));
      M.compose(P.set(cur[j+1],cur[j+2],cur[j+3]), q, S.setScalar(cur[j])).toArray(o.im.instanceMatrix.array, i*16); }
    o.im.instanceMatrix.needsUpdate = true; }
  ties.forEach(([o,i], k) => M.compose(P.set(o.cur[i*4+1],o.cur[i*4+2],o.cur[i*4+3]), q.identity(), S.set(1,16,1)).toArray(threads.instanceMatrix.array, k*16)); threads.instanceMatrix.needsUpdate = true;
}
retarget(room); for (const o of pool) o.from.set(o.to); place(1);

/* ───────── light and bulb ───────── */
const point = new THREE.PointLight('#fff', 0, 0, 0), fill = new THREE.HemisphereLight('#8fa0c0', '#201008', 0); scene.add(point, fill);
const bulb = new THREE.Group(), black = new THREE.MeshBasicMaterial({ color:'#0b0b0c' }), glass = new THREE.MeshBasicMaterial({ color:'#fff', toneMapped:false });
bulb.add(new THREE.Mesh(new THREE.SphereGeometry(.17,24,16), glass), new THREE.Mesh(new THREE.CylinderGeometry(.085,.1,.2,16).translate(0,.25,0), black), new THREE.Mesh(new THREE.CylinderGeometry(.014,.014,30,6).translate(0,15.3,0), black));
const gc = document.createElement('canvas'); gc.width = gc.height = 256; { const g = gc.getContext('2d'), r = g.createRadialGradient(128,128,0,128,128,128); [[0,.9],[.12,.35],[.4,.07],[1,0]].forEach(([s,a]) => r.addColorStop(s, `rgba(255,255,255,${a})`)); g.fillStyle = r; g.fillRect(0,0,256,256); }
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(gc), blending:THREE.AdditiveBlending, depthWrite:false })); glow.scale.setScalar(3.6); bulb.add(glow); bulb.visible = false; scene.add(bulb);

/* ───────── shadow puppets: drawn on canvas, then cast onto the wall like everything else ───────── */
const puppets = { vertexShader:`uniform vec4 c,uRect; varying vec2 v; void main(){ v=uv; gl_Position=vec4((c.xy+position.xy*c.zw-uRect.xy)/uRect.zw,0.,1.); }`, fragmentShader:`uniform sampler2D m; varying vec2 v; void main(){ gl_FragColor=vec4(1.,1.,1.,texture2D(m,v).a); }` };
function puppet(tex) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2,2), new THREE.ShaderMaterial({ ...puppets, transparent:true, depthTest:false, side:THREE.DoubleSide, uniforms:{ m:{value:tex}, c:{value:new THREE.Vector4()}, uRect:U.uRect } })); m.frustumCulled = false; m.renderOrder = 5; m.visible = false; shadowScene.add(m); return m; }
const MS = 384, mc = document.createElement('canvas'); mc.width = mc.height = MS; const g = mc.getContext('2d'), mt = new THREE.CanvasTexture(mc), manMesh = puppet(mt);
const man = { mode:'none', t:0, x:0, y:0, vy:0, dir:1, phase:0, speed:0, curl:1, wave:0, aim:0, dance:0, jump:0, hat:0, goal:0, after:1 };
function drawMan(beat) {
  const { phase:p, curl, dance:D } = man, go = clamp(man.speed/1.6, 0, 1), run = clamp((man.speed-2.6)/4, 0, 1), open = 1-curl;
  g.clearRect(0,0,MS,MS); g.save(); g.translate(MS/2, 366); g.scale(man.dir, 1); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  const dip = D*Math.abs(Math.sin(beat*Math.PI))*15, sway = D*Math.sin(beat*Math.PI)*12, hip = -20-108*open - Math.abs(Math.sin(p))*7*go + dip, neck = hip-18-74*open - Math.sin(man.t*2.2)*1.5, lean = 8*go+20*run+sway*.6;
  const limb = (x,y,a,b,l1,l2,w,end) => { const kx = x+Math.sin(a)*l1, ky = y+Math.cos(a)*l1, ex = kx+Math.sin(b)*l2, ey = ky+Math.cos(b)*l2; g.lineWidth = w; g.beginPath(); g.moveTo(x,y); g.lineTo(kx,ky); g.lineTo(ex,ey); g.stroke(); end?.(ex,ey,b); };
  for (const s of [0, Math.PI]) { const side = s ? 1 : -1, a = Math.sin(p+s)*(.6+.35*run)*go + side*(.13+.12*D)*(1-go) + D*.35*Math.abs(Math.sin(beat*Math.PI))*side, k = Math.max(0,Math.cos(p+s))*(.95+.5*run)*go + D*.6*Math.abs(Math.sin(beat*Math.PI))*side;
    limb(sway*.5+side*5, hip, a, a-k, 60*open, 60*open, 23, (x,y) => { g.lineWidth = 15; g.beginPath(); g.moveTo(x,y+4); g.lineTo(x+17*open, y+4); g.stroke(); }); }
  g.lineWidth = 14; g.beginPath(); g.moveTo(lean-19*open, neck+18); g.lineTo(lean+19*open, neck+18); g.lineTo(sway*.5+11, hip+3); g.lineTo(sway*.5-11, hip+3); g.closePath(); g.fill(); g.stroke();
  const hand = (x,y) => { g.beginPath(); g.arc(x,y,10.5*open,0,7); g.fill(); }, sw = Math.sin(p)*(.7+.5*run)*go, up = Math.max(man.wave, man.aim), hi = man.wave >= man.aim ? 1.8 : 1.64, fore = man.wave >= man.aim ? 2.65+Math.sin(man.t*11)*.42 : 1.6, dz = Math.sin(beat*Math.PI);
  limb(lean-15, neck+20, lerp(-sw-.2, -1.7-dz*.5, D), lerp(-sw+(.3+1.1*run)*go-.1, -2.6-dz*.6, D), 43*open, 42*open, 15, hand);
  limb(lean+15, neck+20, lerp(lerp(sw+.2, hi, up), 1.7-dz*.5, D), lerp(lerp(sw+.35+1.1*run*go, fore, up), 2.6-dz*.6, D), 43*open, 44*open, 15, hand);
  const hx = lean*1.15+2, hy = neck-27*open+D*4*dz; g.lineWidth = 18; g.beginPath(); g.moveTo(lean, neck+14); g.lineTo(hx, hy); g.stroke(); g.beginPath(); g.ellipse(hx, hy, 29, 32, 0, 0, 7); g.fill();
  if (man.hat) { g.fillRect(hx-38, hy-31, 76, 8); g.fillRect(hx-23, hy-72, 46, 44); } else { g.lineWidth = 8; g.beginPath(); g.moveTo(hx-4, hy-28); g.quadraticCurveTo(hx+2, hy-42, hx+15, hy-39); g.stroke(); }
  if (curl > 0) { g.globalAlpha = curl; g.beginPath(); g.ellipse(0,-42,44,42,0,0,7); g.fill(); }
  g.restore(); mt.needsUpdate = true;
}
function stepMan(dt, lock, R, beat) {
  if (man.mode === 'none') return; man.t += dt; manMesh.visible = true;
  const ease = (k, v, r = 7) => man[k] += (v-man[k])*(1-Math.exp(-dt*r)); let wx = man.x, wave = 0, aim = 0, dance = 0, top = 2.6;
  if (man.mode === 'fall') { man.vy -= 15*dt; man.y += man.vy*dt; if (man.y <= 0) { man.y = 0; man.vy *= -.35; if (Math.abs(man.vy) < 1) { man.mode = 'rise'; man.t = 0; } else tone(80,.14,.2,'sine',40); } }
  else if (man.mode === 'rise') { ease('curl', 0, 6); if (man.t > .9) { man.curl = 0; man.mode = 'hello'; man.t = 0; } }
  else if (man.mode === 'hello') { wave = 1; if (man.t > 2) man.mode = 'live'; }
  else if (man.mode === 'exit') { wx = man.goal*18; top = 11; if (Math.abs(man.x) > 15 && man.x*man.goal > 0) { man.x = -man.goal*15; man.mode = 'enter'; } }
  else if (man.mode === 'enter') { wx = -man.goal*2.5; top = 8; if (Math.abs(wx-man.x) < .3) man.mode = 'live'; }
  else { // lead the visitor to the shadow they haven't seen yet, then hang out under the one that's lit
    const left = !R.found.has(-1) ? -1 : !R.found.has(1) ? 1 : 0, show = beatOn || (R.dance && lock === 1 && R.found.size === 2);
    wx = left && !beatOn ? left*3 : lock ? -lock*OFF : clamp(-U.uL.value.x, -6, 6);
    if (Math.abs(wx-man.x) < .3) { if (show) dance = 1; else if (left) { aim = 1; man.dir = left; } else wave = lock ? 1 : 0; }
    if (man.jump || man.y > 0) { if (man.jump && man.y === 0) man.vy = 5.4; man.vy -= 15*dt; man.y = Math.max(0, man.y+man.vy*dt); }
  }
  man.jump = 0; const moves = /live|exit|enter/.test(man.mode), dx = wx-man.x, want = moves && Math.abs(dx) > .12 ? Math.min(top, Math.abs(dx)*2.5) : 0;
  ease('speed', want, 8); if (want) man.dir = Math.sign(dx); man.x += man.dir*Math.min(man.speed*dt, Math.abs(dx)); man.phase += man.speed*dt*(man.speed > 3 ? 2 : 3.2);
  ease('wave', wave); ease('aim', aim); ease('dance', dance); drawMan(beat); const s = 1.32; manMesh.material.uniforms.c.value.set(man.x, FLOOR + man.y + s*(366/MS*2-1), s, s);
}
// a line of ants for the ant room
const ac2 = document.createElement('canvas'); ac2.width = ac2.height = 128; const ants = Array.from({length:18}, (_,i) => Object.assign(puppet(new THREE.CanvasTexture(ac2)), { i }));
const antTex = ants[0].material.uniforms.m.value; ants.forEach(a => a.material.uniforms.m.value = antTex); let antsIn = 0;
function stepAnts(now, dt, show) {
  antsIn += ((show?1:0)-antsIn)*(1-Math.exp(-dt*3)); const vis = antsIn > .01; ants.forEach(a => a.visible = vis); if (!vis) return;
  const c = ac2.getContext('2d'); c.clearRect(0,0,128,128); c.fillStyle = c.strokeStyle = '#fff'; c.lineCap = 'round'; const el = (x,y,a,b) => { c.beginPath(); c.ellipse(x,y,a,b,0,0,7); c.fill(); };
  el(34,84,22,15); el(66,86,12,9); el(92,78,13,12); c.lineWidth = 5; [52,64,76].forEach((x,k) => [0,1].forEach(m => { const w = Math.sin(now*16+k*2.1+m*Math.PI)*9; c.beginPath(); c.moveTo(x,88); c.lineTo(x+(k-1)*9+w*.5,104); c.lineTo(x+(k-1)*13+w,120); c.stroke(); }));
  c.lineWidth = 4; c.beginPath(); c.moveTo(98,70); c.lineTo(108,52); c.lineTo(119,50); c.stroke(); antTex.needsUpdate = true;
  const L = 34; for (const a of ants) { const x = ((now*1.5 + a.i*1.05) % L) - L/2; a.material.uniforms.c.value.set(x, FLOOR + .42 - (1-antsIn)*1.2, .48, .48); }
}

/* ───────── interface ───────── */
const nav = $('#rooms'), text = $('#text'), prev = $('#prev'), next = $('#next'), hint = $('#hint');
ROOMS.forEach((r,i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = r.name; b.onclick = () => go(i); nav.append(b); r.tab = b; });
function caption() {
  const r = ROOMS[room]; text.replaceChildren(); const h = document.createElement('h2'), p = document.createElement('p'); h.textContent = r.name; h.style.color = r.el.dataset.a; p.textContent = r.line; text.append(h, p); if (r.links) text.append(r.links.cloneNode(true));
  $$('[data-beat]', text).forEach(b => b.textContent = beatOn ? 'Stop the beat' : 'Play the beat');
  ROOMS.forEach((o,i) => i === room ? o.tab.setAttribute('aria-current','true') : o.tab.removeAttribute('aria-current'));
  prev.hidden = room === 0; next.hidden = room === ROOMS.length-1; if (room) prev.textContent = '← ' + ROOMS[room-1].name; if (room < ROOMS.length-1) next.textContent = ROOMS[room+1].name + ' →';
}
let hintTimer; const say = (t, ms) => { clearTimeout(hintTimer); hint.style.opacity = 0; hintTimer = setTimeout(() => { hint.textContent = t; hint.style.opacity = ''; if (ms) hintTimer = setTimeout(() => hint.style.opacity = 0, ms); }, 300); };
prev.onclick = () => go(room-1); next.onclick = () => go(room+1);
let on = false, onAt = 0, lock = 0, held = 0, focus = 0, idle = 0; const aim = new THREE.Vector2(0,1.6), vel = new THREE.Vector2(), colA = ROOMS[room].a.clone(), colB = ROOMS[room].b.clone();
function go(i, push = true) {
  if (i < 0 || i >= ROOMS.length || i === room || !on) return; const d = Math.sign(i-room); room = i; retarget(i); flight = 0; lock = 0; held = 0; idle = 0;
  if (push) history.replaceState(null, '', room ? '#'+ROOMS[i].id : location.pathname); if (beatOn && !ROOMS[i].dance) setBeat(false); if (hint.textContent) say('');
  for (let k = 0; k < 9; k++) if (ac) { const at = ac.currentTime + .05 + Math.random()*1.1; tone(900+Math.random()*2600, .012, .05, 'triangle', undefined, at); }
  Object.assign(man, { curl:0, y:0, goal:d, mode: man.mode === 'none' ? 'enter' : 'exit' }); if (man.mode === 'enter') man.x = -d*15; text.style.opacity = 0; setTimeout(() => { caption(); text.style.opacity = ''; }, 280);
}
const wide = () => camera.aspect > 1.3, K = () => wide() ? 1.2 : OFF;
// The bulb is the cursor: it sits exactly under the pointer, and buttons are clicked with it.
const ptr = { x:0, y:0, has:false, ui:false }, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3();
const toAim = e => { if (!on || !dark) return; idle = 0; Object.assign(ptr, { x:e.clientX, y:e.clientY, has:true, ui:!!e.target.closest?.('button,a,#rooms,#tools') }); root.classList.toggle('mouse', e.pointerType === 'mouse' && wide()); };
addEventListener('pointermove', toAim); addEventListener('pointerdown', toAim); renderer.domElement.addEventListener('pointerdown', () => { if (man.mode === 'live') man.jump = 1; });
function frameCam(x, y) { const z = Math.max(34, (OFF-K()+W/2+.8)/(Math.tan(12*Math.PI/180)*camera.aspect)); camera.position.set(-x/LX*K(), CY+.15+y*.06, z); camera.lookAt(camera.position.x, CY, 0); camera.updateMatrixWorld(); }
// Where the pointer is at the bulb's depth. Low on the screen the bulb comes forward instead, so it never sinks into the floor.
function pointerWorld(out) {
  ndc.set(ptr.x/innerWidth*2-1, 1-ptr.y/innerHeight*2); let y = U.uL.value.y;
  for (let i = 0; i < 3; i++) { frameCam(0, y); ray.setFromCamera(ndc, camera); const { origin:o, direction:d } = ray.ray; let t = (LZ-o.z)/d.z; if (o.y+d.y*t < FLOOR+.45) t = (FLOOR+.45-o.y)/d.y; out.copy(o).addScaledVector(d, t); y = out.y; }
  out.x /= 1 + K()/LX; return out; // the camera slides with the bulb, so solve for that too
}
addEventListener('keydown', e => { if (!on || !dark || e.metaKey || e.ctrlKey || e.altKey) return; const k = { ArrowLeft:-LX, ArrowRight:LX }[e.key]; if (k) { aim.set(k, 0); idle = 0; ptr.has = false; } else if (e.key === 'ArrowDown' || e.key === 'PageDown') go(room+1); else if (e.key === 'ArrowUp' || e.key === 'PageUp') go(room-1); else return; e.preventDefault(); });
let wheelSum = 0, wheelLast = 0, wheelGo = 0; addEventListener('wheel', e => { if (!dark || !on) return; const t = performance.now(); if (t-wheelLast > 160) wheelSum = 0; wheelLast = t; wheelSum += e.deltaY; if (Math.abs(wheelSum) > 50 && t-wheelGo > 1300) { wheelGo = t; go(room + Math.sign(wheelSum)); wheelSum = 0; } }, { passive:true });
addEventListener('hashchange', () => { const i = ROOMS.findIndex(r => '#'+r.id === location.hash); if (i >= 0) go(i, false); });
const sw = $('#switch'); sw.disabled = false; $('b', sw).textContent = 'Turn on the light'; caption();
sw.onclick = () => { if (on) return; click(); sw.classList.add('go'); on = true; onAt = performance.now()/1000; root.classList.add('on'); bulb.visible = threads.visible = true; setTimeout(() => { sw.hidden = true; say(matchMedia('(pointer:fine)').matches ? 'Move the light to either side' : 'Drag the light to either side'); }, 900);
  if (room) Object.assign(man, { mode:'enter', curl:0, goal:1, x:-15 }); };

let ratio = Math.min(devicePixelRatio, 1.5), slow = 0;
function resize() { renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth/innerHeight; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();
const WARM = new THREE.Color(1,.78,.52), side = new THREE.Color(); let last = performance.now()/1000;

function frame() {
  const now = performance.now()/1000, raw = now-last, dt = Math.min(.05, raw); last = now; if (!dark) return; const L = U.uL.value, R = ROOMS[room];
  if (on && now-onAt > 4 && raw < .2) { slow = slow*.97 + raw*.03; if (slow > .024 && ratio > .9) { ratio = Math.max(.85, ratio-.25); slow = .012; resize(); } } // keep it smooth on weaker machines
  if (flight < 1) { flight = Math.min(1, flight + dt/(calm ? .5 : FLY)); place(flight); }
  // left alone, the light finds the shadows by itself
  if (on) { idle += dt; if (idle > 6) { const s = calm || ((idle-6)/6 % 2) < 1 ? -1 : 1; aim.set(s*LX, 0); } }
  const follow = on && ptr.has && idle <= 6; let tz = LZ; if (follow && wide()) { pointerWorld(hit); aim.set(hit.x, hit.y); tz = hit.z; }
  // narrow screens: the camera follows the bulb, so the pointer steers it with extra reach instead of sitting on it
  else if (follow) aim.set(clamp((ptr.x/innerWidth*2-1)*7, -7.5, 7.5), clamp((1-ptr.y/innerHeight*2)*5.5+CY, -3.2, 4.6));
  // anywhere near a shadow's sweet spot, the bulb is pulled into it (not while pointing at a button)
  let spot = 0, pull = 0; if (on && flight > .55 && !(follow && ptr.ui)) for (const s of [-1,1]) { const p = 1 - smoothstep(Math.hypot(aim.x-s*LX, aim.y*1.15), 1.7, 3.9); if (p > pull) { pull = p; spot = s; } }
  const tx = lerp(aim.x, spot*LX, pull), ty = lerp(aim.y, 0, pull), k1 = idle > 6 ? 14 : follow ? 260 : 70, k2 = idle > 6 ? 7.5 : follow ? 30 : 15; tz = lerp(tz, LZ, pull);
  for (let i = 0; i < 4; i++) { const h = dt/4; vel.x += ((tx-L.x)*k1 - vel.x*k2)*h; vel.y += ((ty-L.y)*k1 - vel.y*k2)*h; L.x += vel.x*h; L.y += vel.y*h; }
  L.z += (tz-L.z)*(1-Math.exp(-dt*24));
  const near = spot && flight === 1 && Math.hypot(L.x-spot*LX, L.y) < .06 ? spot : 0;
  if (near && near !== lock) { if (!beatOn) { const f = [110,123.5,130.8,146.8,164.8,174.6,196,220,246.9,261.6][room%10]; tone(f,.2,1.6); tone(f*(near<0?1.5:2),.09,1.9); } held = 0; }
  lock = near; held = lock ? held+dt : 0; focus += ((lock?1:0)-focus)*(1-Math.exp(-dt*7));
  if (lock && held > .5 && !R.found.has(lock)) { R.found.add(lock); const total = ROOMS.reduce((n,r) => n+r.found.size, 0);
    if (total === ROOMS.length*2) { man.hat = 1; man.jump = 1; say('You found every shadow. He has earned the hat.'); }
    else if (room === 0) say(R.found.size === 1 ? 'Same junk. Now try the other side.' : 'You just had to look at it from the right angle.', R.found.size === 2 ? 5000 : 0); else if (hint.textContent) say('');
    if (man.mode === 'none') Object.assign(man, { mode:'fall', x:-lock*(OFF-2.2), y:2.2, vy:0, dir:lock }); }

  const bt = beatOn && ac ? Math.max(0, ac.currentTime-beatStart)/(STEP*4) : now*98/60, pulse = beatOn ? Math.exp(-(bt%1)*4) : 0; stepMan(dt, lock, R, bt); stepAnts(now, dt, on && R.ants);
  const sway = calm ? 0 : 1-focus; sculpture.rotation.set(0, Math.sin(now*.5)*.09*sway, Math.sin(now*.37)*.02*sway); caster.rotation.copy(sculpture.rotation);
  const a = now-onAt, flick = !on ? 0 : calm ? Math.min(1,a*2) : a<.07 ? .8 : a<.16 ? .04 : a<.22 ? .6 : a<.42 ? .08 : 1-.5*Math.exp(-(a-.42)*5), m = 1-Math.exp(-dt*3.5); colA.lerp(R.a, m); colB.lerp(R.b, m);
  side.copy(L.x < 0 ? colA : colB); const k = smoothstep(Math.abs(L.x), .6, LX*.92); U.uCol.value.copy(WARM).lerp(side, k); const c = U.uCol.value, lum = .2126*c.r+.7152*c.g+.0722*c.b;
  U.uPow.value = flick*1.12*Math.pow(lum, -.28)*(1-.22*(beatOn?1:0)+pulse*.5); U.uSoft.value = lerp(.1, .025, focus); U.uTime.value = now%10;
  point.position.copy(L); point.color.copy(c).lerp(WARM,.3); point.intensity = flick*2.6*(1+pulse*.3); fill.intensity = flick*.35;
  bulb.position.copy(L); glow.material.color.copy(c).lerp(WARM,.35); glow.material.opacity = flick; glow.scale.setScalar(3.6+pulse*1.6); glass.color.copy(WARM).lerp(c,.25).multiplyScalar(flick*1.3);
  // frame the shadow; on a phone the camera follows it almost fully
  frameCam(L.x, L.y);
  renderer.setRenderTarget(rt); renderer.setClearColor(0,0); renderer.clear(); renderer.render(shadowScene, flat); renderer.setRenderTarget(null); renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
if (location.hostname === '127.0.0.1') window.dev = { snap: () => { frame(); return renderer.domElement; }, go, stats: () => ({ room, lock, ratio, slow, man: { ...man }, found: ROOMS.map(r => r.found.size), bulb: (v => [Math.round((v.x+1)/2*innerWidth), Math.round((1-v.y)/2*innerHeight)])(U.uL.value.clone().project(camera)), L: U.uL.value.toArray().map(n => +n.toFixed(2)) }) };
}
