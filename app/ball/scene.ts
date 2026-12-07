import * as THREE from "three";
import type { Phase } from "./session";

export type SceneFrame = {
  phase: Phase;
  answerText: string;
  isEasterEgg: boolean;
  rollId: number;
  faceIndex: number;
  progress: number;
  floatTime: number;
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

function paintFaceText(context: CanvasRenderingContext2D, text: string, size: number) {
  const words = text.split(/\s+/u);
  context.textAlign = "center";
  context.textBaseline = "alphabetic";

  for (let fontSize = 68; fontSize >= 20; fontSize -= 2) {
    context.font = "650 " + fontSize + "px system-ui";
    for (let lineCount = 1; lineCount <= Math.min(3, words.length); lineCount++) {
      const lastBaseline = size * (.79 + (lineCount - 1) * .027);
      const lines: { text: string; baseline: number }[] = [];
      let nextWord = 0;

      for (let row = 0; row < lineCount && nextWord < words.length; row++) {
        const baseline = lastBaseline - (lineCount - row - 1) * fontSize * 1.18;
        let line = "";
        for (; nextWord < words.length; nextWord++) {
          const candidate = line ? line + " " + words[nextWord] : words[nextWord];
          const glyphs = context.measureText(candidate);
          // The top of the glyphs sits at the narrowest part of the face they occupy.
          const top = baseline - glyphs.actualBoundingBoxAscent;
          const halfWidth = (top - 8) * (size / 2 - 12) / (size - 16) - 12;
          if (Math.max(glyphs.actualBoundingBoxLeft, glyphs.actualBoundingBoxRight) > halfWidth ||
              baseline + glyphs.actualBoundingBoxDescent > size - 20) break;
          line = candidate;
        }
        if (!line) break;
        lines.push({ text: line, baseline });
      }

      if (nextWord === words.length) {
        for (const line of lines) context.fillText(line.text, size / 2, line.baseline);
        return;
      }
    }
  }
}

function paintFace(surface: ReturnType<typeof makeTexture>, text: string, gold: boolean) {
  const { context, canvas, texture } = surface;
  const size = canvas.width;
  const gradient = context.createRadialGradient(size * .47, size * .59, 0, size * .5, size * .6, size * .61);
  gradient.addColorStop(0, gold ? "#268967" : "#353a77");
  gradient.addColorStop(1, gold ? "#145741" : "#181e43");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  context.beginPath();
  context.moveTo(size * .5, 8);
  context.lineTo(size - 12, size - 8);
  context.lineTo(12, size - 8);
  context.closePath();
  context.lineWidth = gold ? 8 : 2;
  context.strokeStyle = gold ? "#e9be66" : "#383e6a";
  context.stroke();

  if (text) {
    context.fillStyle = gold ? "#fff2bd" : "#f5f6ff";
    paintFaceText(context, text, size);
  }
  texture.needsUpdate = true;
}

function paintLens(surface: ReturnType<typeof makeTexture>, gold: boolean) {
  const { context, canvas, texture } = surface;
  const size = canvas.width;
  const gradient = context.createRadialGradient(size * .46, size * .49, 0, size * .5, size * .5, size * .55);
  gradient.addColorStop(0, gold ? "#163629" : "#13191e");
  gradient.addColorStop(.6, gold ? "#081c17" : "#0c1013");
  gradient.addColorStop(1, "#06080a");
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  const reflection = context.createRadialGradient(size * .25, size * .16, 0, size * .25, size * .16, size * .55);
  reflection.addColorStop(0, "rgba(196, 208, 212, .08)");
  reflection.addColorStop(1, "rgba(196, 208, 212, 0)");
  context.fillStyle = reflection;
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
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true, stencil: true });
  if (!context?.getContextAttributes()?.stencil) throw new Error("WebGL 2 stencil is unavailable");
  const lensSurface = makeTexture(384);
  const faceSurface = makeTexture(512);
  const numberSurface = makeTexture(128);
  const renderer = new THREE.WebGLRenderer({ canvas, context, stencil: true });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-2.66, 2.66, 2.66, -2.66, .1, 20);
  camera.position.z = 8;
  const ambient = new THREE.HemisphereLight(0xd8dde0, 0x242422, 1.8);
  const key = new THREE.DirectionalLight(0xf9f4eb, 2.7);
  key.position.set(-3, 4, 5);
  const fill = new THREE.DirectionalLight(0x939eab, .75);
  fill.position.set(3, -1, -2);
  scene.add(ambient, key, fill);

  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(2.49, 56, 36),
    new THREE.MeshPhysicalMaterial({
      color: 0x151617, roughness: .43, metalness: .15, clearcoat: .42, clearcoatRoughness: .34,
    }),
  );
  const windowY = -.23;
  const windowRadius = 1.12;
  const windowStencil = { stencilWrite: true, stencilRef: 1 };
  const bezel = new THREE.Mesh(
    new THREE.TorusGeometry(windowRadius + .04, .075, 18, 96),
    new THREE.MeshStandardMaterial({ color: 0x323738, metalness: .35, roughness: .38 }),
  );
  bezel.position.set(0, windowY, 2.52);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(windowRadius, 96),
    new THREE.MeshBasicMaterial({
      ...windowStencil, map: lensSurface.texture, stencilZPass: THREE.ReplaceStencilOp,
    }),
  );
  // The shell's front reaches z = 2.49 at the center of the lens.
  lens.position.set(0, windowY, 2.52);

  const number = new THREE.Mesh(
    new THREE.CircleGeometry(.24, 48),
    new THREE.MeshBasicMaterial({ map: numberSurface.texture }),
  );
  number.position.set(.72, 1.98, 1.65);
  number.rotation.set(-.18, .12, -.20);

  const geometry = new THREE.IcosahedronGeometry(1.25);
  const orientations = faceOrientations(geometry);
  // Every face is drawn only inside the circular lens.
  const behindLens = { ...windowStencil, stencilFunc: THREE.EqualStencilFunc, stencilWriteMask: 0 };
  const submerged = new THREE.MeshBasicMaterial({
    ...behindLens, color: 0x3a426e, transparent: true, depthWrite: false,
  });
  const active = new THREE.MeshBasicMaterial({
    ...behindLens, map: faceSurface.texture, transparent: true,
  });
  const die = new THREE.Mesh(geometry, [submerged, active]);
  die.position.z = 3.75;
  scene.add(shell, bezel, lens, number, die);

  const idle = new THREE.Quaternion().setFromEuler(new THREE.Euler(.38, -.25, -.12));
  const spin = new THREE.Quaternion();
  const surfaceTilt = new THREE.Quaternion();
  const tilt = new THREE.Euler();
  const axis = new THREE.Vector3(1, .7, .4).normalize();
  let frame: SceneFrame | undefined;
  let paintedFace = -1;
  let paintedText: string | undefined;
  let paintedTheme: boolean | undefined;

  function render() {
    if (!frame) return;
    const { phase, answerText, isEasterEgg, faceIndex, progress, floatTime } = frame;
    const rolling = phase === "rolling";
    const revealed = phase === "revealed";
    const hasAnswer = rolling || revealed;
    const targetFace = hasAnswer ? faceIndex : 0;
    const showText = revealed || (rolling && progress >= .84);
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
      submerged.color.setHex(isEasterEgg ? 0x38745c : 0x3a426e);
      paintedTheme = isEasterEgg;
    }

    const descent = rolling ? eased(progress / .34) : 0;
    const ascent = revealed ? 1 : rolling ? eased((progress - .43) / .57) : 0;
    const depth = descent * (1 - ascent);
    const rocking = Math.sin(floatTime * 1.6);
    const drift = Math.sin(floatTime * 1.1);
    die.scale.setScalar(.72 - .30 * depth + .90 * ascent);
    die.position.set(-.14 * depth + .04 * drift, windowY - .24 * depth + .028 * rocking, 3.75 - .57 * depth);

    tilt.set(.035 * drift, .045 * rocking, -.15 + .026 * drift);
    surfaceTilt.setFromEuler(tilt).multiply(orientations[targetFace]);
    const alignment = revealed ? 1 : rolling ? eased((progress - .22) / .72) : 0;
    die.quaternion.slerpQuaternions(idle, surfaceTilt, alignment);
    if (rolling) {
      spin.setFromAxisAngle(axis, Math.PI * 2 * eased((progress - .08) / .74));
      die.quaternion.premultiply(spin);
    }
    submerged.opacity = .10 * (1 - ascent) * (1 - .55 * depth);
    active.opacity = .12 * (1 - depth) + .88 * ascent;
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
