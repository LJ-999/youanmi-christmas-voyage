import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SparkRenderer } from '@sparkjsdev/spark';
import { makeSpace } from './space.js';
import { makeShip } from './ship.js';
import { makeGifts, plateName } from './gifts.js';
import { cameraMotion, wideDeparture } from './flight.js';
import { makeEngineering } from './engineering.js';
import { makeDeckReflection } from './deck-reflection.js';
import { makeNewYearProjection } from './new-year-projection.js';
import { createAudio } from './audio.js';
import { v, cube, orb, mesh, group } from './geometry.js';
import './style.css';

const dom = (id) => document.getElementById(id);
const mount = dom('viewport'),
  loading = dom('loading'),
  root = dom('experience'),
  prompt = dom('interaction-prompt'),
  promptAction = dom('interaction-action'),
  crosshair = dom('crosshair');
const audio = createAudio();
const welcomeScreen = dom('welcome-screen');
const enterShipButton = dom('enter-ship');
const welcomeFootnote = dom('welcome-footnote');
let started = false;
let sceneReady = false;
let startRequested = false;
let welcomeExitTimer = 0;

function completeShipEntry() {
  if (started || !sceneReady) return;
  started = true;
  enterShipButton.disabled = false;
  welcomeFootnote.textContent = '建议戴上耳机 · 按 Esc 退出沉浸漫游';
  root.dataset.entered = 'true';
  welcomeScreen.dataset.state = 'closing';
  window.clearTimeout(welcomeExitTimer);
  welcomeExitTimer = window.setTimeout(() => {
    welcomeScreen.hidden = true;
    delete welcomeScreen.dataset.state;
  }, 850);
}

enterShipButton.addEventListener('click', () => {
  if (started || enterShipButton.disabled) return;
  audio.unlock();
  if (sceneReady) {
    completeShipEntry();
    return;
  }
  startRequested = true;
  enterShipButton.disabled = true;
  welcomeFootnote.textContent = '飞船正在准备中，准备好后即刻启程…';
});
enterShipButton.disabled = false;
const formats = ['full', 'portrait', 'wide'];
const frameLabels = { full: '全画幅', portrait: '9:16', wide: '16:9' };
const portraitCues = { button: 'director', duration: 22, gifts: [1.06, 1.82, 2.58, 3.3, 4.04, 4.74], float: 5.12, departure: 6.45, wire: 18.6, finishWire: 20.4 };
const wideCues = { button: 'director-wide', duration: 24, gifts: [2.2, 2.99, 3.77, 4.58, 5.38, 6.17], float: 9.65, departure: wideDeparture, wire: 21.05, finishWire: 23.55 };
async function run() {
  const mobile = matchMedia('(pointer:coarse)').matches;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = T.SRGBColorSpace;
  mount.append(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', '可交互的圣诞飞船船舱');
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(57, 1, 0.085, 1300);
  const envgen = new T.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = envgen.fromScene(room, 0.037).texture;
  scene.environmentIntensity = 0.126;
  room.dispose();
  envgen.dispose();
  const spark = new SparkRenderer({
    renderer,
    encodeLinear: true,
    enableLod: true,
    lodSplatCount: mobile ? 76000 : 140000,
    lodRenderScale: mobile ? 2.1 : 1.5,
    lodInflate: true,
    sortRadial: false,
    maxStdDev: mobile ? 2.15 : 2.4,
    minSortIntervalMs: mobile ? 48 : 36,
  });
  spark.renderOrder = 4;
  scene.add(spark);
  const spacePromise = makeSpace(scene),
    ship = makeShip(scene);
  const [space, giftFX] = await Promise.all([spacePromise, makeGifts(group(ship.cabin))]);
  const newYear = makeNewYearProjection(ship.mainWindow);
  const { gifts, beads } = giftFX;
  const photos = giftFX.photos;
  const personalizationKey = 'artemis-romance-settings-v1';
  let savedPersonalization = {};
  try {
    savedPersonalization = JSON.parse(localStorage.getItem(personalizationKey) || '{}') || {};
  } catch { /* Private browsing can disable local storage. */ }
  const shipNameInput = dom('ship-name-input');
  const anniversaryInput = dom('anniversary-date');
  if (typeof savedPersonalization.shipName === 'string') {
    shipNameInput.value = savedPersonalization.shipName === '阿尔忒弥斯' ? '幽安迷' : savedPersonalization.shipName;
  }
  if (typeof savedPersonalization.anniversary === 'string') anniversaryInput.value = savedPersonalization.anniversary;
  function savePersonalization() {
    savedPersonalization = {
      ...savedPersonalization,
      shipName: shipNameInput.value,
      anniversary: anniversaryInput.value,
      envelopeTitle: dom('envelope-title')?.value,
      envelopeMessage: dom('envelope-message')?.value,
      envelopeSignature: dom('envelope-signature')?.value,
      memoryTitle: dom('memory-title')?.value,
      memoryMessage: dom('memory-message')?.value,
      memorySignature: dom('memory-signature')?.value,
    };
    try { localStorage.setItem(personalizationKey, JSON.stringify(savedPersonalization)); } catch { /* Keep the current session usable. */ }
  }
  const photoUpload = dom('photo-upload');
  const photoList = dom('photo-list');
  const drawerMemoryPhoto = ship.details.drawers[2]?.photo;
  const defaultDrawerPhotoTexture = drawerMemoryPhoto?.material.map;
  function updateDrawerMemoryPhoto() {
    if (!drawerMemoryPhoto) return;
    drawerMemoryPhoto.material.map = photos.library[0]?.texture ?? defaultDrawerPhotoTexture;
    drawerMemoryPhoto.material.needsUpdate = true;
  }
  function renderPhotoList() {
    photoList.replaceChildren();
    if (!photos.library.length) { photoList.textContent = '尚未添加照片'; return; }
    photos.library.forEach((photo, index) => {
      const thumb = document.createElement('div');
      thumb.className = 'photo-thumb';
      const image = document.createElement('img');
      image.src = photo.url;
      image.alt = photo.file.name;
      image.title = photo.used ? '已弹出' : '等待糖珠弹出';
      const remove = document.createElement('button');
      remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', `移除 ${photo.file.name}`);
      remove.addEventListener('click', () => {
        photos.remove(index);
        updateDrawerMemoryPhoto();
        renderPhotoList();
      });
      thumb.append(image, remove); photoList.append(thumb);
    });
  }
  photoUpload.addEventListener('change', async () => {
    const incoming = [...photoUpload.files];
    photoUpload.value = '';
    if (!incoming.length) return;
    const result = await photos.addFiles(incoming);
    updateDrawerMemoryPhoto();
    renderPhotoList();
    dom('notice').textContent = result.added
      ? `已添加 ${result.added} 张照片 · 点开糖珠看看`
      : '照片数量已达上限，最多添加 12 张';
    noticeUntil = t + 3.2;
    dom('notice').hidden = false;
  });
  const customizer = dom('customizer');
  const customizerToggle = dom('customizer-toggle');
  function setCustomizer(open) {
    customizer.hidden = !open;
    customizerToggle.setAttribute('aria-expanded', String(open));
  }
  customizerToggle.addEventListener('click', () => setCustomizer(customizer.hidden));
  dom('customizer-close').addEventListener('click', () => setCustomizer(false));
  const shipNameDisplay = dom('ship-name-display');
  const welcomeShipName = dom('welcome-ship-name');
  const relationshipDays = dom('relationship-days');
  function updateRelationshipDays() {
    const dateText = anniversaryInput.value;
    relationshipDays.hidden = !dateText;
    if (!dateText) return;
    const [year, month, day] = dateText.split('-').map(Number);
    const start = new Date(year, month - 1, day);
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const dayDelta = Math.round((todayStart - start) / 86400000);
    relationshipDays.textContent = dayDelta >= 0
      ? `相伴第 ${dayDelta + 1} 天`
      : `距离你们的纪念日还有 ${Math.abs(dayDelta)} 天`;
  }
  function updateShipName() {
    const name = shipNameInput.value.trim() || '幽安迷';
    shipNameDisplay.textContent = name;
    welcomeShipName.textContent = name;
    document.title = `${name} · 圣诞深空号`;
    updateRelationshipDays();
    savePersonalization();
  }
  shipNameInput.addEventListener('input', updateShipName);
  anniversaryInput.addEventListener('input', () => {
    updateRelationshipDays();
    savePersonalization();
  });
  updateShipName();
  updateRelationshipDays();
  window.addEventListener('focus', updateRelationshipDays);
  window.setInterval(updateRelationshipDays, 60_000);
  const musicUpload = dom('music-upload');
  musicUpload.addEventListener('change', () => {
    const file = musicUpload.files?.[0];
    if (!file) return;
    if (!audio.isSupportedTrack(file)) {
      dom('music-name').textContent = '格式不支持，请选择 MP3、M4A、WAV、AAC、OGG 或 MP4 音频文件';
      musicUpload.value = '';
      return;
    }
    audio.setUploadedTrack(file);
    dom('music-name').textContent = `当前：${file.name}`;
    if (ship.aft.music.playing) audio.setVinyl(true);
    musicUpload.value = '';
  });
  window.addEventListener('uploaded-track-error', (event) => {
    dom('music-name').textContent = `无法播放：${event.detail}，请换一个音频文件`;
  });
  const reflection = makeDeckReflection(ship.cabin, mobile);
  space.earth.layers.enable(1);
  const qaMode = new URLSearchParams(location.search).has('diagnostics');
  const targetBuffer = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: mobile ? 0 : 2 });
  const composer = new EffectComposer(renderer, targetBuffer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.17, 0.43, 1.18);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const fxaa = new ShaderPass(FXAAShader);
  if (mobile) composer.addPass(fxaa);
  const canvas = renderer.domElement;
  const flight = cameraMotion(camera, canvas, ship.details.drawers, {
    reducedMotion: reduced,
    onFootstep: (foot, strength) => audio.play('step', foot, strength),
  });

  const engineering = makeEngineering(ship);

  let t = 0,
    zero = false,
    wire = false,
    frame = 'full',
    hidden = false,
    directing = null;
  let quality = 1,
    frameMedian = 0,
    baseDpr = 1,
    frameStats = [],
    lastFrame = 0,
    lastStatus = '',
    statusEvent = null,
    filmStill = false,
    stillTime = 0,
    orbitMoved = false,
    locked = false,
    aim = null,
    hover = null,
    lastPrompt = '',
    nextAim = 0,
    noticeUntil = 0,
    miniBursts = 0;
  const press = (id, on) => dom(id).setAttribute('aria-pressed', String(on));
  window.addEventListener('new-year-finished', () => {
    press('new-year', false);
    statusEvent = { until: t + 3.2, text: '跨年倒计时播放完毕 · 地球已恢复' };
  });
  const pickables = [],
    ray = new T.Raycaster(),
    mouse = new T.Vector2(),
    centerAim = new T.Vector2(),
    pickData = new Map(),
    candidates = [],
    intersections = [];
  const duvet = ship.details.duvet;
  const letterViewer = dom('letter-viewer');
  const letterClose = dom('letter-close');
  const helmetVideoOverlay = dom('helmet-video-overlay');
  const helmetVideo = dom('helmet-video');
  let letterTransitionTimer = 0;
  let letterAnimationFrame = 0;
  let helmetVideoTransitionTimer = 0;
  let helmetVideoAnimationFrame = 0;
  const envelopeTitle = dom('envelope-title');
  const envelopeMessage = dom('envelope-message');
  const envelopeSignature = dom('envelope-signature');
  const romanticMessages = [
    '谢谢你把平常的日子变成我最珍藏的回忆。往后的冬天，我还想和你一起慢慢走过。',
    '宇宙这么大，最幸运的是遇见你。愿每颗星星都记得，我一直爱你。',
    '有你并肩，最远的星球也像归途。谢谢你一直和我一起航行。',
    '我想收藏每一场雪、每次日落和每个普通的夜晚，因为里面都有你。',
    '以后还有很多圣诞节和小小的愿望，我最期待的，是身边一直有你。',
    '你出现后，回家的方向变简单了：走向你。愿每个季节都有星光。',
    '谢谢你成为我生活里温柔的光。飞船驶向哪里，我都想和你看沿途风景。',
  ];
  const memoryMessages = [
    '遇见你以后，连星星都像是在为我们的故事闪烁。',
    '把这张照片收好，也把那天有你的快乐收好。',
    '每次想起这一刻，我都会庆幸身边的人是你。',
    '我们的故事没有终点，下一页也想和你一起写。',
    '这一刻很美，而你让它变成了值得珍藏的回忆。',
    '愿未来的每一次回望，都能看见我们并肩的样子。',
  ];
  if (typeof savedPersonalization.envelopeTitle === 'string') envelopeTitle.value = savedPersonalization.envelopeTitle;
  if (typeof savedPersonalization.envelopeMessage === 'string') envelopeMessage.value = savedPersonalization.envelopeMessage;
  else envelopeMessage.value = romanticMessages[Math.floor(Math.random() * romanticMessages.length)];
  if (typeof savedPersonalization.envelopeSignature === 'string') envelopeSignature.value = savedPersonalization.envelopeSignature;
  const memoryTitle = dom('memory-title');
  const memoryMessage = dom('memory-message');
  const memorySignature = dom('memory-signature');
  if (typeof savedPersonalization.memoryTitle === 'string') memoryTitle.value = savedPersonalization.memoryTitle;
  if (typeof savedPersonalization.memoryMessage === 'string') memoryMessage.value = savedPersonalization.memoryMessage;
  else memoryMessage.value = memoryMessages[Math.floor(Math.random() * memoryMessages.length)];
  if (typeof savedPersonalization.memorySignature === 'string') memorySignature.value = savedPersonalization.memorySignature;
  const letterViewTitle = dom('letter-view-title');
  const letterViewMessage = dom('letter-view-message');
  const letterViewSignature = dom('letter-view-signature');
  const letterViewKicker = dom('letter-view-kicker');
  const letterViewPhoto = dom('letter-view-photo');
  const letterPaper = dom('letter-viewer').querySelector('.letter-paper');
  function updateEnvelope() {
    const content = {
      title: envelopeTitle.value,
      message: envelopeMessage.value,
      signature: envelopeSignature.value,
    };
    duvet.setLetterContent(content);
    letterViewTitle.textContent = content.title;
    letterViewMessage.textContent = content.message;
    letterViewSignature.textContent = content.signature;
    savePersonalization();
  }
  function updateMemoryCard() {
    letterViewTitle.textContent = memoryTitle.value;
    letterViewMessage.textContent = memoryMessage.value;
    letterViewSignature.textContent = memorySignature.value;
    savePersonalization();
  }
  [envelopeTitle, envelopeMessage, envelopeSignature].forEach((field) =>
    field.addEventListener('input', updateEnvelope),
  );
  [memoryTitle, memoryMessage, memorySignature].forEach((field) =>
    field.addEventListener('input', updateMemoryCard),
  );
  updateEnvelope();
  updateMemoryCard();
  dom('generate-memory-message').addEventListener('click', () => {
    const options = memoryMessages.filter((message) => message !== memoryMessage.value);
    memoryMessage.value = options[Math.floor(Math.random() * options.length)];
    updateMemoryCard();
  });
  function closeLetter() {
    if (letterViewer.hidden) return;
    cancelAnimationFrame(letterAnimationFrame);
    window.clearTimeout(letterTransitionTimer);
    letterViewer.dataset.state = 'closing';
    letterTransitionTimer = window.setTimeout(() => {
      letterViewer.hidden = true;
      delete letterViewer.dataset.state;
    }, 380);
  }
  function openLetter(memoryPhoto = null, fromDrawer = false) {
    if (!fromDrawer && duvet.fold < 0.88) return;
    exitLock();
    flight.clearKeys();
    if (fromDrawer) updateMemoryCard();
    else updateEnvelope();
    letterViewKicker.textContent = fromDrawer ? '一张珍藏的回忆' : '一封来自圣诞舱的信';
    letterViewPhoto.hidden = !memoryPhoto;
    letterViewPhoto.src = memoryPhoto?.url ?? '';
    letterViewPhoto.alt = memoryPhoto ? `回忆照片：${memoryPhoto.file.name}` : '';
    letterPaper.classList.toggle('has-photo', Boolean(memoryPhoto));
    cancelAnimationFrame(letterAnimationFrame);
    window.clearTimeout(letterTransitionTimer);
    letterViewer.hidden = false;
    letterViewer.dataset.state = 'opening';
    letterAnimationFrame = requestAnimationFrame(() => {
      letterViewer.dataset.state = 'open';
    });
    letterClose.focus();
  }
  letterClose.addEventListener('click', closeLetter);
  dom('generate-envelope-message').addEventListener('click', () => {
    const options = romanticMessages.filter((message) => message !== envelopeMessage.value);
    envelopeMessage.value = options[Math.floor(Math.random() * options.length)];
    updateEnvelope();
  });
  letterViewer.addEventListener('click', (event) => {
    if (event.target === letterViewer) closeLetter();
  });
  function finishHelmetVideo() {
    if (helmetVideoOverlay.hidden || helmetVideoOverlay.dataset.state === 'closing') return;
    cancelAnimationFrame(helmetVideoAnimationFrame);
    window.clearTimeout(helmetVideoTransitionTimer);
    helmetVideoOverlay.dataset.state = 'closing';
    helmetVideoTransitionTimer = window.setTimeout(() => {
      helmetVideo.pause();
      helmetVideo.currentTime = 0;
      helmetVideoOverlay.hidden = true;
      delete helmetVideoOverlay.dataset.state;
    }, 1450);
  }
  async function playHelmetVideo() {
    if (!helmetVideoOverlay.hidden) return;
    exitLock();
    flight.clearKeys();
    window.clearTimeout(helmetVideoTransitionTimer);
    helmetVideo.muted = true;
    helmetVideo.currentTime = 0;
    helmetVideoOverlay.hidden = false;
    helmetVideoOverlay.dataset.state = 'opening';
    helmetVideoAnimationFrame = requestAnimationFrame(() => {
      helmetVideoOverlay.dataset.state = 'open';
    });
    try {
      await helmetVideo.play();
    } catch {
      dom('notice').textContent = '头盔视频无法播放，请检查视频文件';
      noticeUntil = t + 3.25;
      dom('notice').hidden = false;
      finishHelmetVideo();
    }
  }
  helmetVideo.addEventListener('ended', finishHelmetVideo);
  helmetVideo.addEventListener('error', () => {
    if (helmetVideoOverlay.hidden) return;
    dom('notice').textContent = '头盔视频加载失败';
    noticeUntil = t + 3.25;
    dom('notice').hidden = false;
    finishHelmetVideo();
  });
  const noPaint = new T.MeshBasicMaterial({ visible: false, side: T.DoubleSide });
  function target(parent, kind, index, position, size, geometry = orb) {
    const proxy = mesh(parent, geometry, noPaint, position, size);
    register(proxy, kind, index);
    return proxy;
  }
  function register(object, kind, index = 0, enabled) {
    pickData.set(object, { kind, index, enabled });
    pickables.push(object);
  }
  for (const [i, g] of gifts.entries()) {
    const [w, h, d] = g.spec.size;
    target(g.wrapped, 'gift', i, [0, (h + 0.071) * 0.5, 0], [w, h + 0.19, d], cube);
    const [sx, sy, sz] = g.reveal.dimensions;
    target(g.actor, 'plush', i, [0, sy / 2, 0], [sx, sy, sz], cube);
  }
  target(ship.tree.star, 'star', 0, [0, 0, 0], [0.46, 0.49, 0.36]);
  ship.tree.hangings.forEach(({ item }, i) =>
    target(item, ship.tree.hangings[i].bell ? 'bell' : 'ornament', i, [0, -0.121, 0], [0.17, 0.179, 0.166]),
  );
  target(ship.tree.tree, 'tree', 0, [0, 1.48, 0], [1, 1, 1], new T.ConeGeometry(1.18, 3.28, 20).translate(0, 0.42, 0));
  ship.socks.forEach(({ p }, i) => target(p, 'sock', i, [-0.076, -0.225, 0], [0.36, 0.53, 0.19], cube));
  ship.floaters.forEach(({ p }, i) => target(p, 'balloon', i, [0, 0, 0], [0.27, 0.34, 0.27]));
  beads.all.forEach((b, index) => register(b.m, 'bead', index));
  register(duvet.mesh, 'duvet');
  register(duvet.postcard, 'duvet', 0, () => duvet.fold >= 0.88);
  ship.details.drawers.forEach(({ front, handle, present }, index) => {
    register(front, 'drawer', index);
    register(handle, 'drawer', index);
    if (present) {
      const prop = target(present, 'mini', index, [0, 0.025, 0], [0.185, 0.172, 0.183], cube);
      pickData.get(prop).enabled = () => ship.details.drawers[index].travel > 0.59;
    }
  });
  const keepsakeDrawer = ship.details.drawers[2];
  if (keepsakeDrawer?.photo) {
    register(keepsakeDrawer.photo, 'memory-photo', 0, () =>
      keepsakeDrawer.travel > 0.59 && photos.library.length > 0,
    );
  }
  target(ship.aft.airlock.wheel, 'hatch', 0, [0, 0, 0], [0.521, 0.52, 0.123], cube);
  target(ship.aft.helmet, 'helmet', 0, [0, 0, 0], [0.72, 0.69, 0.68], cube);
  target(ship.aft.music.deck, 'vinyl', 0, [0, 0.102, 0], [0.674, 0.20, 0.514], cube);
  target(ship.cabin, 'blocker', 0, [2.67, 0.413, -2.86], [2.21, 0.81, 3.57], cube);
  target(ship.cabin, 'blocker', 1, [-3.04, 1.058, -2.08], [1.19, 0.106, 2.63], cube);
  target(ship.cabin, 'blocker', 2, [2.76, 0.46, -7.18], [1.27, 0.96, 1.06], cube);
  const windowTarget = target(
    ship.mainWindow.p,
    'window',
    0,
    [0, 0, -0.028],
    [1, 1, 1],
    ship.mainWindow.pane.geometry,
  );

  function setResolution() {
    const dpr = baseDpr * quality;
    renderer.setPixelRatio(dpr);
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    composer.setPixelRatio(dpr);
    composer.setSize(mount.clientWidth, mount.clientHeight);
    fxaa.uniforms.resolution.value.set(1 / composer.readBuffer.width, 1 / composer.readBuffer.height);
    giftFX.sparks.resize(mount.clientHeight * dpr);
  }
  function resize() {
    const w = mount.clientWidth,
      h = mount.clientHeight;
    baseDpr = Math.min(
      devicePixelRatio,
      mobile ? 1.55 : 1.34,
      Math.sqrt((mobile ? 910000 : 2370000) / Math.max(1, w * h)),
    );
    setResolution();
    flight.resize(w, h, mount.dataset.frame ?? frame);
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  function setGravity(on) {
    if (zero === on) return;
    zero = on;
    press('gravity', on);
    if (on) ship.tree.chime(0, t);
    audio.play('gravity', +!on);
  }
  function setWire(on, sound = true) {
    if (wire === on) return;
    wire = on;
    press('wire', on);
    engineering.set(on);
    space.setEngineering(on);
    showFrame();
    if (sound) audio.play('tree', on ? 4 : 1);
  }
  function showFrame() {
    const shown = directing?.wide && wire ? 'full' : frame;
    dom('safe').hidden = hidden || shown === 'full';
    dom('frame-label').textContent = frameLabels[shown];
    if (mount.dataset.frame !== shown) {
      mount.dataset.frame = shown;
      resize();
    }
  }
  function setFrame(format) {
    frame = format;
    dom('safe').dataset.frame = frame;
    dom('frame').setAttribute('aria-label', '安全框 · ' + frameLabels[frame]);
    press('frame', frame !== 'full');
    showFrame();
  }
  function hideUi() {
    hidden = !hidden;
    document.querySelectorAll('.hud').forEach((e) => (e.hidden = hidden));
    showFrame();
    dom('restore').hidden = !hidden;
  }
  function openGift(i) {
    if (giftFX.open(i, t)) {
      audio.play('open', i);
      statusEvent = { until: t + 2.9, text: plateName[gifts[i].spec.kind] + ' · 正在成形' };
    }
  }
  function resetGifts() {
    giftFX.reset();
    renderPhotoList();
    ship.tree.resetBells();
  }
  function cancelDirector() {
    if (directing === null) return;
    const { cues, wide } = directing;
    directing = null;
    delete root.dataset.director;
    filmStill = false;
    press(cues.button, false);
    dom('timeline').hidden = true;
    setWire(false, false);
    showFrame();
    if (flight.mode === 'space') flight.completeDirector(wide);
    else flight.reset();
  }
  function exitLock() {
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
  function toggleLock() {
    if (document.pointerLockElement === canvas) {
      exitLock();
      return;
    }
    if (!flight.pickingCabin || !canvas.requestPointerLock) return;
    cancelDirector();
    try {
      canvas.requestPointerLock()?.catch(() => orbitHint('拖拽环顾 · WASD 漫步'));
    } catch {
      orbitHint('拖拽环顾 · WASD 漫步');
    }
  }
  function orbitHint(label) {
    statusEvent = { until: t + 3.15, text: label };
  }
  function beginDirector(wide) {
    if (directing?.wide === wide) {
      cancelDirector();
      return;
    }
    cancelDirector();
    exitLock();
    flight.clearKeys();
    resetGifts();
    ship.details.closeProps();
    if (ship.aft.music.playing) audio.setVinyl(ship.aft.music.toggle());
    setGravity(false);
    setWire(false, false);
    setFrame(wide ? 'wide' : 'portrait');
    flight.reset();
    filmStill = false;
    orbitMoved = false;
    const cues = wide ? wideCues : portraitCues;
    directing = { start: t, wide, cues, opened: 0, bells: false, pop: false, floating: false, flightSound: false };
    root.dataset.director = wide ? 'wide' : 'portrait';
    press(cues.button, true);
    dom('timeline').max = cues.duration;
    dom('timeline').value = 0;
    dom('timeline').hidden = false;
  }
  const commands = {
    gift: () => {
      if (!flight.pickingCabin) return;
      const next = gifts.findIndex((gift) => !gift.fired);
      if (next < 0) {
        resetGifts();
        statusEvent = { until: t + 2.9, text: '六份礼盒已重新包装' };
      } else openGift(next);
    },
    gravity: () => setGravity(!zero),
    voyage: () => {
      exitLock();
      filmStill = false;
      orbitMoved = false;
      audio.play('flight', +(flight.mode === 'space' || flight.mode === 'departing'));
      flight.manual(t);
    },
    frame: () => setFrame(formats[(formats.indexOf(frame) + 1) % formats.length]),
    hide: hideUi,
    restore: hideUi,
    director: () => beginDirector(false),
    'director-wide': () => beginDirector(true),
    'new-year': () => {
      if (flight.mode !== 'cabin') {
        statusEvent = { until: t + 2.8, text: '请先返回舱内再播放跨年倒计时' };
        return;
      }
      const on = newYear.toggle();
      press('new-year', on);
      statusEvent = { until: t + 2.8, text: on ? '跨年倒计时已显示在舷窗' : '舷窗显示已关闭' };
    },
    wire: () => setWire(!wire),
    crouch: () => flight.toggleCrouch(),
    roam: toggleLock,
  };
  function act(action) {
    if (!started) return;
    audio.unlock();
    if (!['director', 'director-wide', 'hide', 'restore', 'frame', 'roam'].includes(action)) {
      cancelDirector();
      filmStill = false;
    }
    commands[action]();
  }
  for (const id of ['gift', 'gravity', 'voyage', 'frame', 'hide', 'restore', 'director', 'director-wide', 'new-year', 'roam', 'wire'])
    dom(id).addEventListener('click', (event) => {
      event.currentTarget.blur();
      act(id);
    });
  const keys = { Space: 'gift', KeyG: 'gravity', KeyV: 'voyage', KeyE: 'wire', KeyH: 'hide', KeyC: 'crouch', KeyF: 'roam', KeyN: 'new-year' };
  document.addEventListener('keydown', (e) => {
    if (!started || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!helmetVideoOverlay.hidden) {
      if (e.code === 'Escape') finishHelmetVideo();
      return;
    }
    if (
      e.target instanceof Element &&
      e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]')
    ) return;
    if (!letterViewer.hidden) {
      if (e.code === 'Escape') closeLetter();
      return;
    }
    if (e.code === 'Escape' && locked) exitLock();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      flight.control(e.code, true);
      return;
    }
    if (flight.control(e.code, true)) {
      e.preventDefault();
      if (!e.repeat) {
        if (e.code !== 'KeyQ' && e.code !== 'KeyZ') audio.unlock();
        cancelDirector();
        filmStill = false;
      }
      return;
    }
    if (!keys[e.code] || (e.code === 'Space' && e.target instanceof HTMLButtonElement)) return;
    e.preventDefault();
    if (e.repeat) return;
    act(keys[e.code]);
  });
  document.addEventListener('keyup', (e) => flight.control(e.code, false));
  window.addEventListener('blur', flight.clearKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flight.clearKeys();
  });

  function visible(object) {
    for (let part = object; part; part = part.parent) if (!part.visible) return false;
    return pickData.get(object).enabled?.() ?? true;
  }
  function pointer(x, y) {
    const bounds = canvas.getBoundingClientRect();
    return mouse.set(((x - bounds.left) / bounds.width) * 2 - 1, 1 - ((y - bounds.top) / bounds.height) * 2);
  }
  function hit(point) {
    camera.updateMatrixWorld();
    ray.setFromCamera(point, camera);
    candidates.length = intersections.length = 0;
    for (const object of pickables)
      if (pickData.get(object).kind !== 'plush' && visible(object)) candidates.push(object);
    const picked = ray.intersectObjects(candidates, false, intersections)[0];
    if (!picked) return null;
    const data = pickData.get(picked.object);
    if (data.kind === 'blocker') return null;
    if (data.kind !== 'duvet') return data;
    const localPoint = duvet.mesh.worldToLocal(picked.point);
    return { ...data, localPoint, surface: picked.object === duvet.postcard ? 'postcard' : 'fabric' };
  }
  const detachedBells = () => ship.tree.bells.some((bell) => bell.detached);
  const duvetActions = { press: '轻拍被面', open: '掀开被角', close: '盖回羽绒被' };
  const simpleActions = {
    gift: '拆开礼盒', mini: '拆开隐藏迷你礼盒', bead: '糖珠炸成爱心',
    'memory-photo': '查看你们的回忆',
    helmet: '播放圣诞树视频',
    hatch: '转动气密门锁', window: '穿窗飞入深空', sock: '晃动圣诞袜', balloon: '轻推气球',
    ornament: '轻拨圣诞挂饰', bell: '敲响圣诞铃铛',
  };
  function interactionAction(data) {
    if (!data) return '';
    const { kind, index } = data;
    if (kind === 'bead') return photos.pendingCount ? '糖珠弹出照片' : '糖珠炸成爱心';
    if (kind === 'duvet') return data.surface === 'postcard' ? '查看信封' : duvetActions[duvet.actionAt(data.localPoint)];
    if (kind === 'drawer') return ship.details.drawers[index].open ? '合上抽屉' : '拉开抽屉';
    if (kind === 'tree') return detachedBells() ? '' : '摇落圣诞铃铛';
    if (kind === 'star') return detachedBells() ? '挂回铃铛' : '切换全舱失重';
    if (kind === 'vinyl') return ship.aft.music.playing ? '暂停黑胶' : '播放黑胶';
    return simpleActions[kind] ?? '';
  }
  function updatePrompt() {
    const action = interactionAction(aim);
    const label = hidden ? '' : action;
    if (locked) crosshair.dataset.hit = String(Boolean(action));
    if (label === lastPrompt) return;
    lastPrompt = label;
    prompt.dataset.active = String(Boolean(label));
    if (label) promptAction.textContent = label;
  }
  function pop(index) {
    if (giftFX.popBead(index, t)) {
      audio.play('pop', index);
      renderPhotoList();
    }
  }
  function dropBells() {
    if (ship.tree.dropBells(t)) audio.play('tree', 1);
  }
  function select(data) {
    if (!data) return;
    audio.unlock();
    cancelDirector();
    const { kind, index } = data;
    if (kind === 'helmet') {
      playHelmetVideo();
      return;
    }
    if (kind === 'memory-photo') {
      const photo = photos.library[0];
      if (photo) openLetter(photo, true);
      return;
    }
    if (kind === 'gift') openGift(index);
    if (kind === 'star') {
      if (ship.tree.resetBells()) {
        audio.play('tree', 4);
        orbitHint('铃铛已挂回树枝');
      } else setGravity(!zero);
    }
    if (kind === 'window') commands.voyage();
    if (kind === 'ornament' || kind === 'bell') {
      const detached = kind === 'bell' && ship.tree.bells.find((b) => b.h === ship.tree.hangings[index])?.detached;
      if (detached) audio.play('impact', index, 0.75);
      else {
        ship.tree.chime(index, t);
        audio.play('tree', index);
      }
    }
    if (kind === 'sock') {
      giftFX.kickSock(index, ship.socks[index]);
      audio.play('sock', index);
    }
    if (kind === 'balloon') {
      const b = ship.floaters[index];
      giftFX.kickBalloon(b, t);
      audio.play('balloon', +(b.kicks >= 2));
    }
    if (kind === 'hatch') {
      dom('notice').textContent = ship.aft.airlock.requestTransfer();
      audio.play('airlock');
      noticeUntil = t + 3.25;
      dom('notice').hidden = false;
    }
    if (kind === 'vinyl') audio.setVinyl(ship.aft.music.toggle());
    if (kind === 'bead') pop(index);
    if (kind === 'tree') dropBells();
    if (kind === 'duvet') {
      if (data.surface === 'postcard') {
        openLetter();
        return;
      }
      const action = duvet.touch(data.localPoint);
      audio.play(action === 'press' ? 'cloth-press' : 'cloth');
    }
    if (kind === 'drawer') {
      ship.details.drawers[index].toggle();
      audio.play('drawer');
    }
    if (kind === 'mini') {
      miniBursts++;
      giftFX.popMini(ship.details.drawers[index].present.getWorldPosition(v()).add(v(0, 0.105, 0)));
      audio.play('mini');
    }
  }
  let down = null;
  const lookScale = () => Math.min(mount.clientWidth, mount.clientHeight);
  function stopGesture() {
    if (!down) return;
    const { id } = down;
    down = null;
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  window.addEventListener('blur', () => {
    stopGesture();
    hover = null;
    nextAim = 0;
  });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === canvas;
    crosshair.hidden = !locked;
    crosshair.dataset.hit = 'false';
    prompt.dataset.locked = String(locked);
    press('roam', locked);
    canvas.style.cursor = locked ? 'none' : 'grab';
    stopGesture();
    hover = null;
    aim = null;
    nextAim = 0;
    updatePrompt();
    lastStatus = '';
  });
  document.addEventListener('mousemove', (e) => {
    if (locked && flight.pickingCabin && !directing && (e.movementX || e.movementY))
      flight.lookAround(e.movementX, e.movementY, lookScale());
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (!started || down || (e.button !== 0 && e.button !== 2)) return;
    if (locked) {
      if (e.button === 0 && flight.pickingCabin && !directing) select(hit(centerAim));
      return;
    }
    const cabinLook = flight.pickingCabin && !directing;
    if (e.button === 2 && !cabinLook) return;
    down = {
      id: e.pointerId,
      button: e.button,
      x: e.clientX,
      y: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      dragged: e.button === 2,
    };
    if (cabinLook) {
      canvas.setPointerCapture(e.pointerId);
      if (down.dragged) canvas.style.cursor = 'grabbing';
      nextAim = 0;
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (locked) return;
    if (e.pointerType === 'mouse') {
      hover ??= new T.Vector2();
      hover.set(e.clientX, e.clientY);
    }
    if (down?.id === e.pointerId) {
      const wasDragged = down.dragged;
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 8) {
        down.dragged = orbitMoved = true;
      }
      if (down.dragged && flight.pickingCabin && !directing) {
        const dx = e.clientX - (wasDragged ? down.lastX : down.x);
        const dy = e.clientY - (wasDragged ? down.lastY : down.y);
        flight.lookAround(dx, dy, lookScale());
      }
      down.lastX = e.clientX;
      down.lastY = e.clientY;
    }
    if (flight.mode === 'space') canvas.style.cursor = down ? 'grabbing' : 'grab';
  });
  canvas.addEventListener('pointerup', (e) => {
    if (down?.id !== e.pointerId) return;
    const click = down.button === 0 && e.button === 0 && !down.dragged && Math.hypot(e.clientX - down.x, e.clientY - down.y) <= 8;
    stopGesture();
    nextAim = 0;
    if (!started || !click || directing !== null) return;
    if (flight.pickingCabin) select(hit(pointer(e.clientX, e.clientY)));
    else if (flight.mode === 'space') {
      // A simple tap can return through the glass while drag and pinch retain orbit controls.
      ray.setFromCamera(pointer(e.clientX, e.clientY), camera);
      if (camera.position.z > 0.12 && ray.intersectObject(windowTarget, false).length > 0) act('voyage');
    }
  });
  canvas.addEventListener('pointercancel', stopGesture);
  canvas.addEventListener('lostpointercapture', (e) => {
    if (down?.id === e.pointerId) stopGesture();
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    nextAim = 0;
  });
  canvas.addEventListener(
    'wheel',
    () => {
      filmStill = false;
    },
    { passive: true },
  );
  canvas.addEventListener('pointerdown', () => {
    if (flight.mode === 'space') filmStill = false;
  });

  function directorBead() {
    const p = v();
    camera.updateMatrixWorld();
    const actors = gifts.map(({ actor, reveal }) =>
      actor.getWorldPosition(v()).add(v(0, reveal.dimensions[1] * 0.52, 0)).project(camera));
    let best = { index: -1, score: -Infinity };
    for (const [index, bead] of beads.all.entries()) {
      const at = bead.m.position;
      if (!bead.m.visible || at.x > 1.4 || at.x < -3.0 || at.z > -3.55 || at.z < -6.05) continue;
      p.copy(at).y += 0.34;
      p.project(camera);
      if (Math.abs(p.x) > 0.83 || Math.abs(p.y) > 0.8) continue;
      const distance = Math.min(...actors.map((actor) => Math.hypot((actor.x - p.x) * camera.aspect, actor.y - p.y)));
      const score = distance + (bead.floor ? 0.21 : 0) - Math.abs(p.x - 0.16) * 0.18;
      if (score > best.score) best = { index, score };
    }
    return best.index >= 0 ? best.index : beads.all.findIndex((bead) => bead.m.visible);
  }

  function directorStep() {
    const { cues, wide, start } = directing;
    const cue = t - start;
    while (directing.opened < cues.gifts.length && cue >= cues.gifts[directing.opened])
      openGift(directing.opened++);
    if (wide && cue >= 7.05 && !directing.bells) {
      dropBells();
      directing.bells = true;
    }
    if (wide && cue >= 8.88 && !directing.pop) {
      pop(directorBead());
      directing.pop = true;
    }
    if (cue >= cues.float && !directing.floating) {
      setGravity(true);
      directing.floating = true;
    }
    if (cue >= cues.departure && !directing.flightSound) {
      audio.play('flight', 0);
      directing.flightSound = true;
    }
    setWire(cue >= cues.wire && cue < cues.finishWire, false);
    dom('timeline').value = cue;
    flight.director(Math.min(cues.duration, cue), wide);
    if (cue >= cues.duration) {
      flight.completeDirector(wide);
      directing = null;
      delete root.dataset.director;
      filmStill = true;
      stillTime = t;
      press(cues.button, false);
      dom('timeline').hidden = true;
    }
  }
  function status() {
    const mode = flight.mode;
    const contextual = wire
      ? '工程视图'
      : directing !== null
        ? '导演演示'
        : mode === 'departing'
          ? '穿越舷窗'
          : mode === 'returning'
            ? '正在回舱'
            : mode === 'space'
              ? '深空绕飞'
              : zero
                ? '失重模式'
                : '圣诞舱';
    const hint = wire
      ? 'E 切回成片'
      : mode === 'space'
        ? '拖拽绕飞 · WASD 飞行 · Q / Z 升降'
        : statusEvent && t < statusEvent.until
          ? statusEvent.text
          : locked
            ? 'WASD 漫步 · Shift 快走 · C 蹲起 · Esc 退出'
            : '右键环顾 · WASD 漫步 · Shift 快走 · C 蹲起';
    const label = contextual + '~' + hint + '~' + mode;
    if (label === lastStatus) return;
    lastStatus = label;
    root.dataset.mode = mode;
    root.dataset.wire = String(wire);
    dom('roam').disabled = !flight.pickingCabin;
    dom('status').textContent = contextual;
    dom('hint').textContent = hint;
    dom('voyage-label').textContent = mode === 'space' || mode === 'departing' ? '回舱' : '穿窗';
    press('voyage', mode !== 'cabin');
  }
  const bellImpact = (index, strength) => audio.play('impact', index, strength);
  function draw(ms) {
    const elapsed = lastFrame ? (ms - lastFrame) * 0.001 : 0.016;
    lastFrame = ms;
    const dt = Math.min(elapsed, 0.05);
    if (!document.hidden) t += elapsed;
    if (directing) directorStep();
    else flight.update(t, dt);
    const presentationTime = filmStill ? stillTime : t;
    const physicsStep = filmStill ? 0 : dt;
    space.update(reduced ? 0 : presentationTime);
    ship.exterior.visible = flight.outside;
    ship.cabin.visible = !flight.outside;
    ship.body.visible = !flight.outside;
    const showingScans = camera.position.z < -0.15 && ship.cabin.visible;
    spark.visible = showingScans && !wire;
    ship.update(presentationTime, physicsStep, zero, flight.windowSweep, bellImpact);
    giftFX.update(presentationTime, physicsStep, zero, wire, !showingScans, camera);
    newYear.update(flight.mode === 'cabin' && ship.cabin.visible);
    reflection.visible = !wire && showingScans;
    // Update shadows on demand when gifts, bells, or zero-G are actively moving.
    const shadowActive =
      zero ||
      shadowWire !== wire ||
      nextShadow === 0 ||
      gifts.some((g) => g.fired && presentationTime - g.start < 2.2) ||
      ship.tree.bells.some((b) => b.detached && !b.grounded);
    if (showingScans && !wire && shadowActive && (presentationTime >= nextShadow || shadowWire !== wire)) {
      renderer.shadowMap.needsUpdate = true;
      nextShadow = presentationTime + 1 / 15;
    }
    shadowWire = wire;
    if (noticeUntil && t >= noticeUntil) {
      noticeUntil = 0;
      dom('notice').hidden = true;
    }
    if (t >= nextAim) {
      nextAim = t + 1 / 30;
      const cabinPicking = flight.pickingCabin && !directing;
      const point = cabinPicking && (locked ? centerAim : hover && !down?.dragged && pointer(hover.x, hover.y));
      aim = point ? hit(point) : null;
      updatePrompt();
      if (!locked && flight.mode !== 'space')
        canvas.style.cursor = cabinPicking ? down?.dragged ? 'grabbing' : interactionAction(aim) ? 'pointer' : 'grab' : 'default';
    }
    status();
    composer.render();
    if (started && !document.hidden && elapsed > 0.003 && !filmStill) {
      frameStats.push(elapsed);
      if (frameStats.length >= 120) {
        const sorted = frameStats.slice().sort((a, b) => a - b);
        const middle = sorted[60];
        frameMedian = middle;
        frameStats = [];
        const goal = mobile ? 0.037 : 0.022;
        const next =
          middle > goal
            ? Math.max(mobile ? 0.57 : 0.58, quality * 0.88)
            : middle < goal * 0.72
              ? Math.min(1, quality * 1.05)
              : quality;
        if (Math.abs(next - quality) > 0.025) {
          quality = next;
          setResolution();
        }
      }
    }
  }
  let nextShadow = 0, shadowWire = false;
  if (qaMode) {
    const world = v(),
      ndc = v();
    window.artemisHoldFrame = (hold) => {
      if (hold) renderer.setAnimationLoop(null);
      else {
        lastFrame = performance.now();
        renderer.setAnimationLoop(draw);
      }
    };
    const projection = (p, offset) => {
      if (offset) world.copy(offset).applyMatrix4(p.matrixWorld);
      else p.getWorldPosition(world);
      ndc.copy(world).project(camera);
      const bounds = canvas.getBoundingClientRect();
      return [bounds.left + ((ndc.x + 1) * bounds.width) / 2, bounds.top + ((1 - ndc.y) * bounds.height) / 2];
    };
    window.artemisPick = (x, y) => {
      const data = hit(pointer(x, y));
      return data ? {
        kind: data.kind, index: data.index, action: interactionAction(data), surface: data.surface,
        localPoint: data.localPoint?.toArray(),
      } : null;
    };
    window.artemisDuvet = () => Array.from(duvet.mesh.geometry.attributes.position.array);
    window.artemisFraming = () => {
      const bounds = new T.Box3(), project = v(), giftRay = new T.Raycaster();
      const occluders = [];
      ship.cabin.traverseVisible((part) => {
        if (part.isMesh && part.material.visible && !part.material.transparent && !part.material.wireframe) {
          occluders.push(part);
        }
      });
      return gifts.map((g) => {
        const subject = g.fired ? g.reveal.model ?? g.actor : g.wrapped;
        bounds.makeEmpty();
        if (g.fired && !g.reveal.model) {
          const [w, h, d] = g.reveal.dimensions, p = g.actor.getWorldPosition(v());
          bounds.set(v(p.x - w / 2, p.y, p.z - d / 2), v(p.x + w / 2, p.y + h, p.z + d / 2));
        } else {
          subject.traverseVisible((part) => {
            if (!part.isMesh || !part.material.visible) return;
            part.geometry.computeBoundingBox();
            bounds.union(part.geometry.boundingBox.clone().applyMatrix4(part.matrixWorld));
          });
        }
        const [x0, y0, z0] = bounds.min.toArray(), [x1, y1, z1] = bounds.max.toArray();
        const corners = [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) =>
          project.set(x, y, z).project(camera).toArray())));
        const minMargin = Math.min(...corners.map(([x, y]) => 1 - Math.max(Math.abs(x), Math.abs(y))));
        let clearCenter = false;
        for (const height of [0.37, 0.53, 0.68]) {
          bounds.getCenter(world);
          world.y = T.MathUtils.lerp(y0, y1, height);
          giftRay.ray.origin.copy(camera.position);
          giftRay.ray.direction.subVectors(world, camera.position).normalize();
          giftRay.near = camera.near;
          giftRay.far = camera.position.distanceTo(world) + 0.02;
          const first = giftRay.intersectObjects(occluders, false)[0];
          let part = first?.object;
          while (part && part !== subject) part = part.parent;
          clearCenter ||= !first || !!part;
        }
        return { name: g.spec.kind, minMargin, clearCenter };
      });
    };
    window.artemisDiagnostics = () => {
      const targets = pickables.map((p) => ({
        kind: pickData.get(p).kind,
        index: pickData.get(p).index,
        point: projection(p, p === duvet.mesh ? v(-0.61, 0.93, -1.18) : undefined),
        visible: visible(p),
      }));
      const earthCenter = space.earth.position;
      const earthRadius = space.earth.scale.x;
      const earthRight = v(1, 0, 0).applyQuaternion(camera.quaternion);
      const earthUp = v(0, 1, 0).applyQuaternion(camera.quaternion);
      const rim = Array.from({ length: 64 }, (_, i) => {
        const angle = (2 * Math.PI * i) / 64;
        return earthCenter
          .clone()
          .addScaledVector(earthRight, Math.cos(angle) * earthRadius)
          .addScaledVector(earthUp, Math.sin(angle) * earthRadius)
          .project(camera)
          .toArray();
      });
      return {
        time: t,
        cue: directing ? t - directing.start : null,
        earth: { center: projection(space.earth), rim, radius: earthRadius },
        moon: projection(space.moon),
        engineering: { meshes: engineering.count, contours: engineering.contours, survey: engineering.surveyCount },
        frameMedian,
        mode: flight.mode,
        zero,
        wire,
        safe: frame !== 'full',
        frame,
        viewportFrame: mount.dataset.frame ?? frame,
        crouched: flight.crouched,
        pointerLocked: locked,
        crosshairTarget: locked ? aim?.kind ?? null : null,
        interactionPrompt: lastPrompt,
        walking: flight.walking,
        hidden,
        filmStill,
        orbitMoved,
        camera: camera.position.toArray(),
        fov: camera.fov,
        look: camera.getWorldDirection(v()).toArray(),
        resolution: renderer.getDrawingBufferSize(new T.Vector2()).toArray(),
        renderer: renderer
          .getContext()
          .getParameter(
            renderer.getContext().getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ??
              renderer.getContext().RENDERER,
          ),
        targets,
        shipAim: v(0.05, 2.38, -3.33).project(camera).toArray(),
        activeSplats: spark.visible ? spark.activeSplats : 0,
        trim: { tree: ship.tree.trim, floor: ship.trim },
        lighting: {
          ambient: ship.lighting.ambient.intensity, environment: scene.environmentIntensity,
          earthshine: '#' + ship.lighting.earthshine.color.getHexString(),
          tree: ship.tree.accent.intensity, key: ship.lighting.key.intensity,
          shadow: ship.lighting.key.shadow.map?.width ?? null, shadowType: renderer.shadowMap.type,
          reflection: reflection.visible, reflectionSize: reflection.getRenderTarget().width,
        },
        tree: projection(ship.tree.tree),
        gravityHeight: gifts.map((g) => g.height),
        directorActive: directing !== null,
        director: directing ? (directing.wide ? 'wide' : 'portrait') : null,
        interactions: {
          hatch: ship.aft.airlock.wheel.rotation.z,
          vinyl: { playing: ship.aft.music.playing, position: ship.aft.music.rotation },
          fold: ship.details.duvet.fold,
          drawers: ship.details.drawers.map((d) => d.travel),
          miniBursts,
          secondaryCount: giftFX.sparks.secondaryCount,
          lastPop: giftFX.lastPop,
          hearts: giftFX.hearts.stats,
          bells: ship.tree.bells.map((b) => ({
            id: b.index, detached: b.detached, grounded: b.grounded, impacts: b.impacts, height: b.carrier.position.y,
          })),
        },
        draw: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        gifts: gifts.map((g) => ({
          fired: g.fired,
          source: g.reveal.source,
          count: g.reveal.count,
          name: g.spec.kind,
          base: g.base.toArray(),
          dimensions: g.reveal.dimensions,
          alignedMinY: g.reveal.alignedMinY,
          packedVisible: g.reveal.plush?.visible ?? false,
          pointCloud: g.reveal.cloud?.visible ?? false,
          meshVisible: g.reveal.model?.visible ?? false,
          meshWire: g.reveal.wire ?? false,
          burst: g.burst.shrapnel.visible,
          generatorError: String(g.reveal.plush?.generatorError ?? g.burst.shrapnel.generatorError ?? ''),
          position: g.actor.position.toArray(),
          rotation: g.actor.rotation.y,
          scale: g.reveal.model?.scale.y ?? null,
        })),
        accessories: {
          socks: ship.socks.map((s) => Math.abs(s.angle)),
          ornaments: ship.tree.hangings.map((s) => Math.abs(s.angle)),
          balloons: ship.floaters.map((b) => ({ kicks: b.kicks, visible: b.p.visible })),
        },
        beads: beads.all
          .map((b, id) => ({
            id,
            visible: b.m.visible,
            floor: b.floor,
            restingOnDeck: b.floor && b.m.position.y < 0.2,
            bounces: b.bounces,
            y: b.m.position.y,
          }))
          .filter((b) => b.visible),
      };
    };
  }
  camera.updateMatrixWorld();
  scene.updateMatrixWorld(true);
  // Decoding is complete here. Spark submits each scan when its parcel opens.
  await spark.update({ scene, camera });
  await renderer.compileAsync(scene, camera);
  draw(performance.now());
  loading.hidden = true;
  root.dataset.ready = 'true';
  sceneReady = true;
  renderer.setAnimationLoop(draw);
  if (startRequested) completeShipEntry();
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer.setAnimationLoop(null);
    welcomeScreen.hidden = true;
    loading.hidden = false;
    loading.textContent = 'WebGL 图形上下文已失效，请刷新页面恢复。';
  });
}
run().catch((error) => {
  console.error(error);
  welcomeScreen.hidden = true;
  loading.hidden = false;
  loading.textContent = '圣诞舱启动失败，请使用支持 WebGL 2 的浏览器并刷新。';
  root.dataset.ready = 'error';
});
