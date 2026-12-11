import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PCFShadowMap,
  Scene,
  Timer,
  Vector3,
  WebGLRenderer,
} from 'three';
import { xray } from './world/kinds';
import { CameraRig } from './core/CameraRig';
import { Input } from './core/Input';
import { Quality } from './core/Quality';
import { settings } from './core/Settings';
import { Sound } from './core/Sound';
import { Particles } from './fx/Particles';
import { Game } from './game/Game';
import { UI } from './ui/UI';
import { Space, SPACE_COLOR } from './world/Space';
import { World } from './world/World';

const container = document.getElementById('app')!;

// --- Renderer -------------------------------------------------------------
const renderer = new WebGLRenderer({
  // Retina screens (iPad is 2x) look fine without MSAA, and it's expensive there.
  antialias: (window.devicePixelRatio || 1) < 2,
  stencil: true, // holes cut the ground with the stencil buffer
  powerPreference: 'high-performance',
});
renderer.shadowMap.type = PCFShadowMap;
renderer.toneMapping = ACESFilmicToneMapping;
container.appendChild(renderer.domElement);

// --- Scene ----------------------------------------------------------------
// Past the edge of the city there is only outer space.
const SKY = SPACE_COLOR;
const FOG_NEAR = 45;
const FOG_FAR = 120;
const SHADOW_RANGE = 30;

const scene = new Scene();
scene.background = new Color(SKY);
const fog = new Fog(SKY, FOG_NEAR, FOG_FAR);
scene.fog = fog;
scene.add(new HemisphereLight(0xffffff, 0x7a8090, 1.4));

// The sun follows the camera focus so the shadow map only covers what's visible.
const sun = new DirectionalLight(0xffffff, 2.2);
const sunDir = { x: 12, y: 25, z: 8 };
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

const world = new World((Math.random() * 1e9) | 0, renderer.capabilities.getMaxAnisotropy());
scene.add(world.group);
const space = new Space();
scene.add(space.group);

const fx = new Particles();
scene.add(fx.mesh);

// --- Systems --------------------------------------------------------------
const rig = new CameraRig(window.innerWidth / window.innerHeight);
const quality = new Quality(renderer, scene, sun);
quality.configure(settings.quality);

const sound = new Sound();
sound.sfxOn = settings.sound;
sound.setMusic(settings.music);

const input = new Input(renderer.domElement, document.getElementById('joystick')!, document.getElementById('joystick-knob')!);

let game!: Game;
const ui = new UI({
  play: () => game.startRound(),
  pause: () => game.pause(),
  resume: () => game.resume(),
  restart: () => game.startRound(),
  quit: () => game.quitToMenu(),
  click: () => {
    sound.unlock();
    sound.click();
  },
  skinChanged: () => game.setPlayerSkin(),
  settingsChanged: (key) => {
    if (key === 'sound') sound.sfxOn = settings.sound;
    if (key === 'music') {
      sound.setMusic(settings.music);
      if (settings.music && (game.state === 'playing' || game.state === 'countdown')) sound.startMusic();
    }
    if (key === 'quality') quality.configure(settings.quality);
    if (key === 'showFps' && !settings.showFps) ui.setFps(null);
  },
});

game = new Game({ scene, world, rig, input, sound, fx, ui, quality });
if (import.meta.env.DEV) Object.assign(window, { game, world }); // for console debugging and tests

// --- Browser events -------------------------------------------------------
function onResize(): void {
  renderer.setSize(window.innerWidth, window.innerHeight);
  rig.resize(window.innerWidth / window.innerHeight);
}
window.addEventListener('resize', onResize);
// iPad rotation sometimes reports the old size on the first event.
window.addEventListener('orientationchange', () => setTimeout(onResize, 250));

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    game.pause();
    sound.suspend();
  } else {
    sound.resume();
  }
});

renderer.domElement.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  game.pause();
  ui.show('lost');
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (game.state === 'paused') game.resume();
    else game.pause();
  }
  // Dev helper: 1-5 jump the player to a hole size.
  if (import.meta.env.DEV) {
    const n = Number(e.key);
    if (n >= 1 && n <= 5) game.debugSetPlayerRadius([1, 1.5, 2.5, 4, 7][n - 1]);
  }
});

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Offline support is a bonus; the game works without it.
    });
  });
}

/** Fog distance and shadow coverage follow the camera zoom so a big hole still sees its surroundings. */
function scaleViewRange(zoom: number): void {
  const z = Math.max(1, zoom);
  fog.near = FOG_NEAR * z;
  fog.far = FOG_FAR * z;

  const cam = sun.shadow.camera;
  const s = Math.round(SHADOW_RANGE * z);
  if (cam.right !== s) {
    cam.left = cam.bottom = -s;
    cam.right = cam.top = s;
    cam.near = 1;
    cam.far = 80 * z;
    cam.updateProjectionMatrix();
  }
  const fx = rig.focusX;
  const fz = rig.focusZ;
  sun.position.set(fx + sunDir.x * z, sunDir.y * z, fz + sunDir.z * z);
  sun.target.position.set(fx, 0, fz);
}

/** Point the building x-ray cut-out at the player so towers never hide them. */
const xv = new Vector3();
const xEdge = new Vector3();
function updateXray(): void {
  const p = game.player;
  if (!p || !p.alive || game.state === 'menu') {
    xray.value.z = 0;
    return;
  }
  const cam = rig.camera;
  const w = renderer.domElement.width;
  const h = renderer.domElement.height;
  const depth = -xv.set(p.x, 0, p.z).applyMatrix4(cam.matrixWorldInverse).z;
  xv.set(p.x, 0, p.z).project(cam);
  // Circle reaches a bit past the rim, and never smaller than a thumb.
  xEdge.set(p.x + p.radius * 2.2, 0, p.z).project(cam);
  const r = Math.max(Math.abs(xEdge.x - xv.x) * 0.5 * w, 70 * renderer.getPixelRatio());
  xray.value.set((xv.x * 0.5 + 0.5) * w, (xv.y * 0.5 + 0.5) * h, r, depth - p.radius * 0.5);
}

// --- Loop -----------------------------------------------------------------
const timer = new Timer();
timer.connect(document); // pauses the clock while the tab is hidden
let fpsFrames = 0;
let fpsTime = 0;

renderer.setAnimationLoop((time) => {
  timer.update(time);
  // Clamp so a long hitch doesn't teleport anything.
  const dt = Math.min(timer.getDelta(), 0.1);
  const t = timer.getElapsed();

  game.update(dt, t);
  if (game.state !== 'paused') fx.update(dt);
  scaleViewRange(rig.zoomLevel);
  space.update(rig.focusX, rig.focusZ, t);
  rig.camera.updateMatrixWorld();
  updateXray();
  renderer.render(scene, rig.camera);
  if (game.state === 'playing' || game.state === 'countdown') ui.updateLabels(rig.camera);

  if (settings.showFps) {
    fpsFrames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      ui.setFps(Math.round(fpsFrames / fpsTime));
      fpsFrames = 0;
      fpsTime = 0;
    }
  }
});
