import * as T from 'three';
import { rounded } from './geometry.js';

const WIDTH = 1488;
const HEIGHT = 800;
const FADE_DURATION = 2600;

export function makeNewYearProjection(shipWindow) {
  const geometry = rounded(new T.Shape(), 4.52, 2.38, 0.55);
  const shapeGeometry = new T.ShapeGeometry(geometry, 18);
  const positions = shapeGeometry.attributes.position;
  const uv = new Float32Array(positions.count * 2);
  for (let i = 0; i < positions.count; i++) {
    uv[i * 2] = positions.getX(i) / 4.52 + 0.5;
    uv[i * 2 + 1] = positions.getY(i) / 2.38 + 0.5;
  }
  shapeGeometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext('2d');
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.minFilter = T.LinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = false;

  const material = new T.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
    opacity: 0,
  });
  const screen = new T.Mesh(shapeGeometry, material);
  screen.position.set(0, 0, -0.07);
  screen.rotation.y = Math.PI;
  screen.renderOrder = 6;
  screen.visible = false;
  shipWindow.p.add(screen);

  let frame = null;
  let matrixCanvas = null;
  let messageCanvas = null;
  let active = false;
  let viewVisible = true;
  let transition = '';
  let transitionStarted = 0;

  function beginTransition(next) {
    transition = next;
    transitionStarted = performance.now();
  }

  function stop() {
    active = false;
    transition = '';
    material.opacity = 0;
    screen.visible = false;
    if (frame) {
      frame.remove();
      frame = null;
    }
    matrixCanvas = messageCanvas = null;
    context.clearRect(0, 0, WIDTH, HEIGHT);
    texture.needsUpdate = true;
  }

  return {
    get active() { return active; },
    start() {
      if (active) return;
      active = true;
      viewVisible = true;
      screen.visible = true;
      material.opacity = 0;
      frame = document.createElement('iframe');
      frame.title = '跨年倒计时动画';
      frame.tabIndex = -1;
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = `position:fixed;left:-${WIDTH + 20}px;top:0;width:${WIDTH}px;height:${HEIGHT}px;opacity:0;pointer-events:none;border:0;`;
      frame.addEventListener('load', () => {
        if (!active || !frame) return;
        const doc = frame.contentDocument;
        matrixCanvas = doc?.querySelector('#matrix-canvas') ?? null;
        messageCanvas = doc?.querySelector('canvas.canvas') ?? null;
        frame.contentWindow?.addEventListener('newyear:complete', () => {
          if (active && frame) beginTransition('out');
        }, { once: true });
        if (!messageCanvas) {
          stop();
          return;
        }
        frame.contentWindow?.startNewYearAnimation?.();
        beginTransition('in');
      }, { once: true });
      frame.src = '/new-year-effects.html';
      document.body.append(frame);
    },
    toggle() {
      if (active) stop();
      else this.start();
      return active;
    },
    update(visible = true) {
      viewVisible = visible;
      screen.visible = active && viewVisible;
      if (!active) return;
      if (transition) {
        const progress = Math.min(1, (performance.now() - transitionStarted) / FADE_DURATION);
        const eased = progress * progress * (3 - 2 * progress);
        material.opacity = transition === 'in' ? eased : 1 - eased;
        if (progress >= 1) {
          const completedFade = transition === 'out';
          transition = '';
          if (completedFade) {
            stop();
            window.dispatchEvent(new Event('new-year-finished'));
            return;
          }
        }
      }
      if (!viewVisible || !messageCanvas) return;
      context.clearRect(0, 0, WIDTH, HEIGHT);
      context.fillStyle = '#02030a';
      context.fillRect(0, 0, WIDTH, HEIGHT);
      if (matrixCanvas) {
        context.globalAlpha = 0.58;
        context.drawImage(matrixCanvas, 0, 0, WIDTH, HEIGHT);
        context.globalAlpha = 1;
      }
      context.drawImage(messageCanvas, 0, 0, WIDTH, HEIGHT);
      texture.needsUpdate = true;
    },
    stop,
  };
}
