import * as THREE from "./node_modules/three/build/three.module.js";

const canvas = document.getElementById("sphereCanvas");
const countEl = document.getElementById("imageCount");
const emptyState = document.getElementById("emptyState");
const viewer = document.getElementById("viewer");
const viewerImage = document.getElementById("viewerImage");
const viewerCaption = document.getElementById("viewerCaption");
const closeViewer = document.getElementById("closeViewer");

const state = {
  imageItems: [],
  meshes: [],
  selected: null,
  mode: "orbit",
  dragging: false,
  pointerMoved: false,
  pointerStart: new THREE.Vector2(),
  pointerLast: new THREE.Vector2(),
  spinVelocity: new THREE.Vector2(0, 0),
  reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  tweens: [],
};

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  powerPreference: "high-performance",
});
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
camera.position.set(0, 0, 8.2);

const SPHERE_RADIUS = 2.42;
const WIRE_RADIUS = 2.445;
const PHOTO_RADIUS_MIN = 2.72;

const root = new THREE.Group();
scene.add(root);

const galleryGroup = new THREE.Group();
root.add(galleryGroup);

const globe = new THREE.Mesh(
  new THREE.SphereGeometry(SPHERE_RADIUS, 64, 40),
  new THREE.MeshStandardMaterial({
    color: 0x11100f,
    metalness: 0.18,
    roughness: 0.72,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  }),
);
globe.renderOrder = 0;
root.add(globe);

const wire = new THREE.Mesh(
  new THREE.SphereGeometry(WIRE_RADIUS, 28, 18),
  new THREE.MeshBasicMaterial({
    color: 0x73d7d2,
    wireframe: true,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  }),
);
wire.renderOrder = 1;
root.add(wire);

scene.add(new THREE.AmbientLight(0xf4f1e8, 1.15));

const keyLight = new THREE.DirectionalLight(0xe59a5c, 1.1);
keyLight.position.set(-2.2, 2.4, 5);
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x73d7d2, 0.9);
rimLight.position.set(3.5, -1.5, 3.8);
scene.add(rimLight);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clock = new THREE.Clock();

init();

async function init() {
  const images = await loadImageList();
  countEl.textContent = images.length;

  if (!images.length) {
    emptyState.hidden = false;
    renderer.setAnimationLoop(render);
    resize();
    return;
  }

  emptyState.hidden = true;
  state.imageItems = images;
  await buildSphere(images);
  bindEvents();
  resize();
  renderer.setAnimationLoop(render);
}

async function loadImageList() {
  const response = await fetch("/api/images", { cache: "no-store" });
  if (!response.ok) throw new Error("Unable to load image list");
  const data = await response.json();
  return data.images || [];
}

async function buildSphere(images) {
  const textureLoader = new THREE.TextureLoader();
  textureLoader.setCrossOrigin("anonymous");

  const radius = Math.max(PHOTO_RADIUS_MIN, Math.min(3.05, 2.52 + images.length * 0.012));
  const size = imagePlaneSize(images.length);
  const positions = photoSpherePositions(images.length, radius);

  const texturePromises = images.map(
    (image) =>
      new Promise((resolve) => {
        textureLoader.load(
          image.src,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
            resolve(texture);
          },
          undefined,
          () => resolve(makeFallbackTexture(image.name)),
        );
      }),
  );

  const textures = await Promise.all(texturePromises);

  positions.forEach((position, index) => {
    const texture = textures[index];
    const aspect = getTextureAspect(texture);
    const geometry = new THREE.PlaneGeometry(size * aspect, size);
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      color: 0xffffff,
      metalness: 0,
      roughness: 0.38,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 0.95,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = 2;
    mesh.position.copy(position);
    mesh.quaternion.copy(tangentQuaternion(position));
    mesh.userData = {
      image: images[index],
      homePosition: position.clone(),
      homeQuaternion: mesh.quaternion.clone(),
      scatterPosition: makeScatterPosition(position, index),
      scatterQuaternion: randomQuaternion(index),
      homeScale: new THREE.Vector3(1, 1, 1),
      scatterScale: new THREE.Vector3(0.62, 0.62, 0.62),
    };

    state.meshes.push(mesh);
    galleryGroup.add(mesh);
  });
}

function imagePlaneSize(count) {
  if (count <= 2) return 0.9;
  if (count <= 4) return 0.78;
  if (count <= 8) return 0.6;
  if (count <= 12) return 0.72;
  if (count <= 28) return 0.58;
  if (count <= 56) return 0.48;
  return 0.4;
}

function photoSpherePositions(count, radius) {
  if (count <= 8) return visibleHemispherePositions(count, radius);
  return fibonacciSphere(count, radius);
}

function visibleHemispherePositions(count, radius) {
  const layouts = {
    1: [[0, 0, 1]],
    2: [
      [-0.34, 0.18, 0.92],
      [0.34, -0.18, 0.92],
    ],
    3: [
      [0, 0.42, 0.91],
      [-0.42, -0.26, 0.87],
      [0.42, -0.26, 0.87],
    ],
    4: [
      [-0.42, 0.34, 0.84],
      [0.42, 0.34, 0.84],
      [-0.42, -0.34, 0.84],
      [0.42, -0.34, 0.84],
    ],
    5: [
      [0, 0, 1],
      [-0.46, 0.34, 0.82],
      [0.46, 0.34, 0.82],
      [-0.38, -0.42, 0.82],
      [0.38, -0.42, 0.82],
    ],
    6: [
      [-0.5, 0.38, 0.78],
      [0, 0.46, 0.89],
      [0.5, 0.38, 0.78],
      [-0.5, -0.36, 0.79],
      [0, -0.46, 0.89],
      [0.5, -0.36, 0.79],
    ],
    7: [
      [0, 0, 1],
      [-0.54, 0.4, 0.74],
      [0, 0.5, 0.87],
      [0.54, 0.4, 0.74],
      [-0.54, -0.4, 0.74],
      [0, -0.5, 0.87],
      [0.54, -0.4, 0.74],
    ],
    8: [
      [-0.72, 0.44, 0.54],
      [-0.24, 0.54, 0.8],
      [0.24, 0.54, 0.8],
      [0.72, 0.44, 0.54],
      [-0.72, -0.44, 0.54],
      [-0.24, -0.54, 0.8],
      [0.24, -0.54, 0.8],
      [0.72, -0.44, 0.54],
    ],
  };

  return layouts[count].map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize().multiplyScalar(radius));
}

function fibonacciSphere(count, radius) {
  const points = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i += 1) {
    const y = 1 - ((i + 0.5) / count) * 2;
    const ringRadius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * i;
    const x = Math.sin(theta) * ringRadius;
    const z = Math.cos(theta) * ringRadius;
    points.push(new THREE.Vector3(x, y, z).multiplyScalar(radius));
  }

  return points;
}

function tangentQuaternion(position) {
  const normal = position.clone().normalize();
  const quaternion = new THREE.Quaternion();
  quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  return quaternion;
}

function makeScatterPosition(position, index) {
  const normal = position.clone().normalize();
  const lateral = new THREE.Vector3(
    seeded(index * 13.17) - 0.5,
    seeded(index * 29.41) - 0.5,
    seeded(index * 47.73) - 0.5,
  )
    .normalize()
    .multiplyScalar(1.15 + seeded(index * 3.7) * 1.1);
  return normal.multiplyScalar(4.1 + seeded(index * 11.3) * 2.2).add(lateral);
}

function randomQuaternion(index) {
  const euler = new THREE.Euler(
    (seeded(index + 1) - 0.5) * Math.PI * 1.8,
    (seeded(index + 2) - 0.5) * Math.PI * 1.8,
    (seeded(index + 3) - 0.5) * Math.PI * 1.8,
  );
  return new THREE.Quaternion().setFromEuler(euler);
}

function seeded(value) {
  const x = Math.sin(value * 999.91) * 10000;
  return x - Math.floor(x);
}

function getTextureAspect(texture) {
  const image = texture.image;
  if (!image || !image.width || !image.height) return 1.35;
  return THREE.MathUtils.clamp(image.width / image.height, 0.72, 1.55);
}

function makeFallbackTexture(label) {
  const fallback = document.createElement("canvas");
  fallback.width = 512;
  fallback.height = 360;
  const ctx = fallback.getContext("2d");
  ctx.fillStyle = "#11100f";
  ctx.fillRect(0, 0, fallback.width, fallback.height);
  ctx.fillStyle = "#e59a5c";
  ctx.font = "28px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(label, fallback.width / 2, fallback.height / 2);
  const texture = new THREE.CanvasTexture(fallback);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function bindEvents() {
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.selected) closeSelection();
  });

  closeViewer.addEventListener("click", closeSelection);

  canvas.addEventListener("pointerdown", (event) => {
    if (state.mode !== "orbit") return;
    state.dragging = true;
    state.pointerMoved = false;
    state.spinVelocity.set(0, 0);
    state.pointerStart.set(event.clientX, event.clientY);
    state.pointerLast.copy(state.pointerStart);
    canvas.setPointerCapture(event.pointerId);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!state.dragging || state.mode !== "orbit") return;
    const current = new THREE.Vector2(event.clientX, event.clientY);
    const delta = current.clone().sub(state.pointerLast);
    if (current.distanceTo(state.pointerStart) > 6) state.pointerMoved = true;
    state.spinVelocity.set(delta.y * 0.0038, delta.x * 0.0046);
    root.rotation.x += state.spinVelocity.x;
    root.rotation.y += state.spinVelocity.y;
    state.pointerLast.copy(current);
  });

  canvas.addEventListener("pointerup", (event) => {
    if (!state.dragging) return;
    state.dragging = false;
    canvas.releasePointerCapture(event.pointerId);
    if (!state.pointerMoved && state.mode === "orbit") pickImage(event);
  });

  canvas.addEventListener("pointercancel", () => {
    state.dragging = false;
  });
}

function pickImage(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);

  const intersections = raycaster.intersectObjects(state.meshes, false);
  const hit = intersections.find((item) => {
    const worldNormal = new THREE.Vector3(0, 0, 1).applyQuaternion(item.object.getWorldQuaternion(new THREE.Quaternion()));
    const cameraDirection = camera.position.clone().sub(item.object.getWorldPosition(new THREE.Vector3())).normalize();
    return worldNormal.dot(cameraDirection) > 0.04;
  });

  if (hit) openSelection(hit.object);
}

function openSelection(mesh) {
  state.mode = "scatter";
  state.selected = mesh;
  viewerImage.src = mesh.userData.image.src;
  viewerImage.alt = mesh.userData.image.name;
  viewerCaption.textContent = mesh.userData.image.name;
  viewer.classList.add("is-open");
  viewer.setAttribute("aria-hidden", "false");
  mesh.material.opacity = 0;
  mesh.visible = false;

  state.meshes.forEach((item, index) => {
    if (item === mesh) return;
    animateMesh(item, {
      position: item.userData.scatterPosition,
      quaternion: item.userData.scatterQuaternion,
      scale: item.userData.scatterScale,
      opacity: 0.24,
      duration: 980 + (index % 9) * 34,
      ease: easeOutExpo,
    });
  });
}

function closeSelection() {
  if (!state.selected) return;
  const selected = state.selected;
  state.mode = "returning";
  viewer.classList.remove("is-open");
  viewer.setAttribute("aria-hidden", "true");
  selected.visible = true;

  state.meshes.forEach((mesh, index) => {
    animateMesh(mesh, {
      position: mesh.userData.homePosition,
      quaternion: mesh.userData.homeQuaternion,
      scale: mesh.userData.homeScale,
      opacity: 0.95,
      duration: 820 + (index % 8) * 28,
      ease: easeInOutCubic,
      onComplete: mesh === selected ? finishReturn : null,
    });
  });
}

function finishReturn() {
  state.selected = null;
  state.mode = "orbit";
}

function animateMesh(mesh, target) {
  state.tweens = state.tweens.filter((tween) => tween.mesh !== mesh);
  state.tweens.push({
    mesh,
    startTime: performance.now(),
    duration: target.duration,
    fromPosition: mesh.position.clone(),
    toPosition: target.position.clone(),
    fromQuaternion: mesh.quaternion.clone(),
    toQuaternion: target.quaternion.clone(),
    fromScale: mesh.scale.clone(),
    toScale: target.scale.clone(),
    fromOpacity: mesh.material.opacity,
    toOpacity: target.opacity,
    ease: target.ease,
    onComplete: target.onComplete,
  });
}

function updateTweens(now) {
  state.tweens = state.tweens.filter((tween) => {
    const progress = Math.min((now - tween.startTime) / tween.duration, 1);
    const eased = tween.ease(progress);
    tween.mesh.position.lerpVectors(tween.fromPosition, tween.toPosition, eased);
    tween.mesh.quaternion.slerpQuaternions(tween.fromQuaternion, tween.toQuaternion, eased);
    tween.mesh.scale.lerpVectors(tween.fromScale, tween.toScale, eased);
    tween.mesh.material.opacity = THREE.MathUtils.lerp(tween.fromOpacity, tween.toOpacity, eased);

    if (progress >= 1) {
      if (typeof tween.onComplete === "function") tween.onComplete();
      return false;
    }
    return true;
  });
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.position.z = width < 720 ? 9.3 : 8.2;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function render() {
  const delta = clock.getDelta();
  const now = performance.now();
  updateTweens(now);

  if (state.mode === "orbit" && !state.dragging && !state.reducedMotion) {
    root.rotation.x += state.spinVelocity.x;
    root.rotation.y += delta * 0.08 + state.spinVelocity.y;
    state.spinVelocity.multiplyScalar(0.94);
  }

  const scale = state.mode === "orbit" ? 1 : 0.88;
  root.scale.lerp(new THREE.Vector3(scale, scale, scale), 0.045);
  renderer.render(scene, camera);
}

function easeOutExpo(x) {
  return x === 1 ? 1 : 1 - 2 ** (-10 * x);
}

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}
