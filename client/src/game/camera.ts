import { V, angleDiff, clamp, damp, fwd, rv, tmpA } from '../engine/math';
import { camera } from '../engine/scene';
import { S } from './state';

export const cam = { yaw: 0, dist: 13 };
const look = V(), camPos = V();
export function moveCamera(dt: number) {
  cam.yaw += angleDiff(S.yaw, cam.yaw) * (1 - Math.exp(-6 * dt));
  const fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
  const d = cam.dist * [1, 0.68, 2.2][S.view], pitch = S.pitch * 0.75;
  camPos.set(S.pos.x - fx * Math.cos(pitch) * d, S.pos.y - Math.sin(pitch) * d + d * 0.27, S.pos.z - fz * Math.cos(pitch) * d);
  camPos.y = Math.max(camPos.y, S.ground + 2);
  camera.position.copy(camPos);
  look.copy(S.pos).addScaledVector(fwd(cam.yaw, S.pitch, tmpA), 30); look.y += 2.2;
  S.shake = Math.max(0, S.shake - dt * 2.5);
  if (S.shake > 0) camera.position.add(rv(S.shake * 1.2));
  camera.lookAt(look);
  const fov = clamp(62 + (S.speed - 30) * 0.28, 60, 82);
  camera.fov = damp(camera.fov, fov, 3, dt); camera.updateProjectionMatrix();
}
