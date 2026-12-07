type MotionPermission = "granted" | "denied" | "unavailable";

type MotionAPI = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

type Vector = { x: number; y: number; z: number };

function motionAPI(): MotionAPI | undefined {
  return typeof DeviceMotionEvent === "undefined" ? undefined : DeviceMotionEvent;
}

export function needsMotionPermission(): boolean {
  return typeof motionAPI()?.requestPermission === "function";
}

export async function requestMotionPermission(): Promise<MotionPermission> {
  const api = motionAPI();
  if (!api) return "unavailable";
  try {
    return api.requestPermission ? await api.requestPermission() : "granted";
  } catch {
    return "denied";
  }
}

function readVector(value: DeviceMotionEventAcceleration | null): Vector | null {
  if (!value) return null;
  const { x, y, z } = value;
  if (x === null || y === null || z === null ||
      !Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  return { x, y, z };
}

export function createShakeDetector(onShake: () => void): (event: DeviceMotionEvent) => void {
  const threshold = 14;
  const impulseWindow = 160;
  const cooldown = 350;
  let previous: { vector: Vector; time: number } | undefined;
  let lastShake = -Infinity;

  return ({ acceleration, accelerationIncludingGravity, timeStamp }) => {
    const linear = readVector(acceleration);
    const gravity = readVector(accelerationIncludingGravity);
    let impulse = 0;
    if (linear) {
      impulse = Math.hypot(linear.x, linear.y, linear.z);
    } else if (gravity && previous && timeStamp - previous.time <= impulseWindow) {
      const { vector } = previous;
      impulse = Math.hypot(gravity.x - vector.x, gravity.y - vector.y, gravity.z - vector.z);
    }
    previous = gravity ? { vector: gravity, time: timeStamp } : undefined;

    if (impulse >= threshold && timeStamp - lastShake >= cooldown) {
      lastShake = timeStamp;
      onShake();
    }
  };
}
