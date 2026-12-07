import * as THREE from "three";
import type { Phase } from "./session";

export type SceneFrame = {
  phase: Phase;
  answerText: string;
  isEasterEgg: boolean;
  rollId: number;
  faceIndex: number;
  progress: number;
};

export type BallScene = {
  update(frame: SceneFrame): void;
  dispose(): void;
};

function makeTexture(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas textures are unavailable");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, context, texture };
}

function linesFor(context: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/u)) {
    const candidate = line ? line + " " + word : word;
    if (line && context.measureText(candidate).width > width) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function paintFace(surface: ReturnType<typeof makeTexture>, text: string, gold: boolean) {
  const { context, canvas, texture } = surface;
  const size = canvas.width;
  const gradient = context.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, gold ? "#188667" : "#6269e2");
  gradient.addColorStop(1, gold ? "#18513b" : "#25287c");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  context.beginPath();
  context.moveTo(size * .5, 8);
  context.lineTo(size - 12, size - 8);
  context.lineTo(12, size - 8);
  context.closePath();
  context.lineWidth = gold ? 10 : 6;
  context.strokeStyle = gold ? "#f1c96e" : "#9bafff";
  context.stroke();

  if (text) {
    let fontSize = 62;
    let lines: string[];
    do {
      context.font = "750 " + fontSize + "px system-ui";
      lines = linesFor(context, text, size * .55);
      if (lines.length <= 2) break;
      fontSize -= 4;
    } while (fontSize > 38);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = gold ? "#fff2bd" : "#f5f6ff";
    const lineHeight = fontSize * 1.12;
    lines.forEach((line, index) => {
      const y = size * .72 + (index - (lines.length - 1) / 2) * lineHeight;
      // The sides of the triangle get wider toward its base.
      context.fillText(line, size * .5, y * .85);
    });
  }
  texture.needsUpdate = true;
}

function paintLens(surface: ReturnType<typeof makeTexture>, gold: boolean) {
  const { context, canvas, texture } = surface;
  const size = canvas.width;
  const gradient = context.createRadialGradient(size * .43, size * .37, 0, size * .5, size * .5, size * .5);
  gradient.addColorStop(0, gold ? "#1b604a" : "#29286f");
  gradient.addColorStop(.78, gold ? "#08362b" : "#101336");
  gradient.addColorStop(1, "#060713");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  texture.needsUpdate = true;
}

function paintNumber(surface: ReturnType<typeof makeTexture>, gold: boolean) {
  const { context, canvas, texture } = surface;
  const size = canvas.width;
  context.fillStyle = gold ? "#edcd84" : "#e2e1ed";
  context.fillRect(0, 0, size, size);
  context.fillStyle = "#1a192a";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "850 76px system-ui";
  context.fillText(gold ? "60" : "8", size / 2, size * .51);
  texture.needsUpdate = true;
}

function faceOrientations(geometry: THREE.IcosahedronGeometry) {
  const positions = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const orientations: THREE.Quaternion[] = [];
  geometry.clearGroups();

  for (let first = 0; first < positions.count; first += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(positions, first);
    const b = new THREE.Vector3().fromBufferAttribute(positions, first + 1);
    const c = new THREE.Vector3().fromBufferAttribute(positions, first + 2);
    const center = a.clone().add(b).add(c).divideScalar(3);
    const up = a.clone().sub(center).normalize();
    const forward = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
    const right = up.clone().cross(forward).normalize();
    const basis = new THREE.Matrix4().makeBasis(right, up, forward);
    orientations.push(new THREE.Quaternion().setFromRotationMatrix(basis).invert());

    const bIsLeft = b.clone().sub(center).dot(right) < 0;
    uv.setXY(first, .5, 1);
    uv.setXY(first + 1, bIsLeft ? 0 : 1, 0);
    uv.setXY(first + 2, bIsLeft ? 1 : 0, 0);
    geometry.addGroup(first, 3, 0);
  }
  return orientations;
}

function eased(value: number) {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

export function createBallScene(canvas: HTMLCanvasElement, onContextLost: () => void): BallScene {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) throw new Error("WebGL 2 is unavailable");
  const lensSurface = makeTexture(384);
  const faceSurface = makeTexture(512);
  const numberSurface = makeTexture(128);
  const renderer = new THREE.WebGLRenderer({ canvas, context });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2.66, 2.66, 2.66, -2.66, .1, 20);
  camera.position.z = 8;
  const ambient = new THREE.HemisphereLight(0xd5d6ff, 0x232547, 2.1);
  const key = new THREE.DirectionalLight(0xe5e9ff, 3.0);
  key.position.set(-3, 4, 5);
  const fill = new THREE.DirectionalLight(0x8886ed, 1.2);
  fill.position.set(3, -1, -2);
  scene.add(ambient, key, fill);

  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(2.49, 56, 36),
    new THREE.MeshPhysicalMaterial({
      color: 0x141522, roughness: .26, metalness: .22, clearcoat: .78, clearcoatRoughness: .22,
    }),
  );
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(1.67, .085, 18, 96),
    new THREE.MeshStandardMaterial({ color: 0x34364e, metalness: .4, roughness: .32 }),
  );
  bezel.position.z = 2.43;
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(1.66, 96),
    new THREE.MeshBasicMaterial({ map: lensSurface.texture }),
  );
  lens.position.z = 2.43;

  const number = new THREE.Mesh(
    new THREE.CircleGeometry(.24, 48),
    new THREE.MeshBasicMaterial({ map: numberSurface.texture }),
  );
  number.position.set(.72, 1.98, 1.65);
  number.rotation.set(-.18, .12, -.20);

  const geometry = new THREE.IcosahedronGeometry(1.25);
  const orientations = faceOrientations(geometry);
  const submerged = new THREE.MeshStandardMaterial({
    color: 0x33388a, roughness: .45, metalness: .16, flatShading: true,
  });
  const active = new THREE.MeshBasicMaterial({ map: faceSurface.texture });
  const die = new THREE.Mesh(geometry, [submerged, active]);
  die.position.z = 3.75;
  scene.add(shell, bezel, lens, number, die);

  const idle = new THREE.Quaternion().setFromEuler(new THREE.Euler(.38, -.25, -.12));
  const spin = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, .7, .4).normalize();
  let frame: SceneFrame | undefined;
  let paintedFace = -1;
  let paintedText: string | undefined;
  let paintedTheme: boolean | undefined;

  function render() {
    if (!frame) return;
    const { phase, answerText, isEasterEgg, faceIndex, progress } = frame;
    const hasAnswer = phase === "rolling" || phase === "revealed";
    const targetFace = hasAnswer ? faceIndex : 0;
    const showText = phase === "revealed" || (phase === "rolling" && progress >= .86);
    const visibleText = showText ? answerText : "";
    if (paintedFace !== targetFace) {
      geometry.groups.forEach((group, index) => { group.materialIndex = index === targetFace ? 1 : 0; });
      paintedFace = targetFace;
    }
    if (paintedText !== visibleText || paintedTheme !== isEasterEgg) {
      paintFace(faceSurface, visibleText, isEasterEgg);
      paintedText = visibleText;
    }
    if (paintedTheme !== isEasterEgg) {
      paintLens(lensSurface, isEasterEgg);
      paintNumber(numberSurface, isEasterEgg);
      submerged.color.setHex(isEasterEgg ? 0x205a49 : 0x33388a);
      paintedTheme = isEasterEgg;
    }

    const target = orientations[targetFace];
    if (phase === "rolling") {
      const sink = eased(progress / .35) * (1 - eased((progress - .52) / .48));
      die.scale.setScalar(.72 + .59 * eased((progress - .50) / .50) - .34 * sink);
      die.position.set(0, -.23 * sink, 3.75 - .48 * sink);
      die.quaternion.slerpQuaternions(idle, target, eased((progress - .25) / .56));
      spin.setFromAxisAngle(axis, Math.PI * 2 * eased(progress / .8));
      die.quaternion.premultiply(spin);
    } else {
      die.scale.setScalar(phase === "revealed" ? 1.31 : .72);
      die.position.set(0, 0, 3.75);
      die.quaternion.copy(phase === "revealed" ? target : idle);
    }
    renderer.render(scene, camera);
  }

  function resize() {
    const size = canvas.clientWidth;
    if (size > 0) renderer.setSize(size, size, false);
    render();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  canvas.addEventListener("webglcontextlost", onContextLost);

  return {
    update(next) {
      frame = next;
      render();
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", onContextLost);
      observer.disconnect();
      for (const mesh of [shell, bezel, lens, number]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      geometry.dispose();
      submerged.dispose();
      active.dispose();
      lensSurface.texture.dispose();
      faceSurface.texture.dispose();
      numberSurface.texture.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
