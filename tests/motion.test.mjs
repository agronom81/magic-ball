import assert from "node:assert/strict";
import test from "node:test";
import { createShakeDetector } from "../app/ball/motion.ts";

test("rejects gravity and empty sensor data", () => {
  let shakes = 0;
  const detect = createShakeDetector(() => shakes++);
  const gravityOnly = (x, y, z, timeStamp) => detect({
    acceleration: { x: null, y: null, z: null },
    accelerationIncludingGravity: { x, y, z },
    timeStamp,
  });
  detect({ acceleration: null, accelerationIncludingGravity: null, timeStamp: 0 });
  gravityOnly(0, 0, 9.81, 20);
  gravityOnly(0, 0, 9.81, 40);
  for (let step = 1; step <= 18; step++) {
    const angle = step * Math.PI / 36;
    gravityOnly(9.81 * Math.sin(angle), 0, 9.81 * Math.cos(angle), 40 + step * 30);
  }
  assert.equal(shakes, 0);
  gravityOnly(28, 0, 0, 610);
  assert.equal(shakes, 1);

  detect({ acceleration: { x: 20, y: 0, z: 1 }, timeStamp: 1100 });
  assert.equal(shakes, 2);
});
