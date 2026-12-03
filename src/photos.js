import * as T from 'three';
import { v } from './geometry.js';

const LIMIT = 12;
const CARD_W = 0.43;
const CARD_H = 0.54;
const LIFE = 3.2;
const FRAME_W = 512;
const FRAME_H = 640;

function makeCardTexture(image) {
  const canvas = document.createElement('canvas');
  canvas.width = FRAME_W;
  canvas.height = FRAME_H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4ecdd';
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);

  const left = 34;
  const top = 34;
  const width = FRAME_W - left * 2;
  const height = FRAME_H - top - 76;
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.drawImage(
    image,
    (image.width - sourceWidth) / 2,
    (image.height - sourceHeight) / 2,
    sourceWidth,
    sourceHeight,
    left,
    top,
    width,
    height,
  );
  ctx.strokeStyle = 'rgba(96, 72, 44, 0.24)';
  ctx.lineWidth = 2;
  ctx.strokeRect(left + 1, top + 1, width - 2, height - 2);
  ctx.fillStyle = 'rgba(126, 98, 62, 0.58)';
  ctx.font = 'italic 23px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('xmas · youanmi', FRAME_W / 2, FRAME_H - 25);

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function loadPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      try {
        const ratio = Math.min(1, 1200 / Math.max(image.width, image.height));
        const scaled = document.createElement('canvas');
        scaled.width = Math.max(1, Math.round(image.width * ratio));
        scaled.height = Math.max(1, Math.round(image.height * ratio));
        scaled.getContext('2d').drawImage(image, 0, 0, scaled.width, scaled.height);
        resolve({ file, url, texture: makeCardTexture(scaled), used: false });
      } catch (error) {
        URL.revokeObjectURL(url);
        reject(error);
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`无法读取照片：${file.name}`));
    };
    image.src = url;
  });
}

export function makePhotos(scene) {
  const geometry = new T.PlaneGeometry(1, 1);
  const cards = Array.from({ length: LIMIT }, () => {
    const group = new T.Group();
    const photo = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: T.DoubleSide,
        toneMapped: false,
      }),
    );
    photo.scale.set(CARD_W, CARD_H, 1);
    photo.renderOrder = 42;
    group.add(photo);
    group.visible = false;
    group.renderOrder = 42;
    scene.add(group);
    return { group, photo, from: v(), start: null, sway: 0, turn: 0 };
  });

  const library = [];
  let cursor = 0;
  let popCount = 0;
  const easeOut = (x) => 1 - (1 - x) ** 3;
  const backOut = (x) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
  };

  return {
    library,
    get pendingCount() { return library.filter((photo) => !photo.used).length; },
    async addFiles(files) {
      const incoming = Array.from(files || []).filter((file) => file.type.startsWith('image/'));
      let added = 0;
      for (const file of incoming) {
        if (library.length >= LIMIT) break;
        try {
          library.push(await loadPhoto(file));
          added++;
        } catch (error) {
          console.warn(error);
        }
      }
      return { count: library.length, added };
    },
    remove(index) {
      const [photo] = library.splice(index, 1);
      if (!photo) return;
      URL.revokeObjectURL(photo.url);
    },
    pop(origin, t) {
      const image = library.find((photo) => !photo.used);
      if (!image) return false;
      const card = cards[cursor];
      cursor = (cursor + 1) % cards.length;
      const cycle = library.indexOf(image);
      image.used = true;
      card.photo.material.map = image.texture;
      card.photo.material.needsUpdate = true;
      card.photo.material.opacity = 0;
      card.from.copy(origin);
      card.start = t;
      card.sway = (popCount % 2 ? -1 : 1) * (0.025 + (popCount % 3) * 0.012);
      card.turn = ((cycle % 5) - 2) * 0.035;
      card.group.visible = true;
      card.group.position.copy(origin);
      popCount++;
      return true;
    },
    update(t, camera, hidden) {
      for (const card of cards) {
        if (card.start == null) continue;
        const f = (t - card.start) / LIFE;
        if (f >= 1) {
          card.start = null;
          card.group.visible = false;
          continue;
        }
        card.group.visible = !hidden;
        if (hidden) continue;
        const rise = easeOut(Math.min(1, f * 1.5));
        card.group.position.set(
          card.from.x + card.sway * Math.sin(f * 3.2) * rise,
          card.from.y + 0.72 * rise + 0.025 * Math.sin(t * 1.8 + card.turn * 20),
          card.from.z + card.turn * 0.16 * rise,
        );
        card.group.quaternion.copy(camera.quaternion);
        card.group.rotateZ(card.turn * (1 - rise * 0.5));
        const appear = backOut(Math.min(1, f / 0.2));
        const opacity = Math.min(f / 0.12, 1) * (1 - T.MathUtils.smoothstep(f, 0.64, 1));
        card.group.scale.setScalar(0.18 + 0.82 * appear);
        card.photo.material.opacity = opacity;
      }
    },
    clear() {
      for (const card of cards) {
        card.start = null;
        card.group.visible = false;
      }
    },
    reset() {
      this.clear();
      library.forEach((photo) => { photo.used = false; });
    },
  };
}
