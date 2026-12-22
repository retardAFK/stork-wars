import { V, angleDiff, clamp, damp, fwd, rv, tmpA } from '../engine/math';
import { camera } from '../engine/scene';
import { S } from './state';

/** `pitch` suit l'assiette, sauf pendant les figures où la caméra reste à plat */
export const cam = { yaw: 0, pitch: 0, dist: 13, turbo: 0 };
const look = V(), camPos = V();
export function moveCamera(dt: number) {
  // demi-tour : la caméra pivote dès que l'oiseau pointe vers le sol
  const back = S.move?.kind === 'turn' && Math.abs(S.pitch) > Math.PI / 2;
  cam.yaw += angleDiff(S.yaw + (back ? Math.PI : 0), cam.yaw) * (1 - Math.exp(-6 * dt));
  cam.pitch = S.move && S.move.side === 0 ? damp(cam.pitch, 0, 5, dt) : S.move ? S.pitch : damp(cam.pitch, S.pitch, 14, dt);
  const fx = Math.sin(cam.yaw), fz = -Math.cos(cam.yaw);
  const d = cam.dist * [1, 0.68, 2.2][S.view], pitch = cam.pitch * 0.75;
  camPos.set(S.pos.x - fx * Math.cos(pitch) * d, S.pos.y - Math.sin(pitch) * d + d * 0.27, S.pos.z - fz * Math.cos(pitch) * d);
  camPos.y = Math.max(camPos.y, S.ground + 2);
  camera.position.copy(camPos);
  look.copy(S.pos).addScaledVector(fwd(cam.yaw, cam.pitch, tmpA), 30); look.y += 2.2;
  S.shake = Math.max(0, S.shake - dt * 2.5);
  if (S.shake > 0) camera.position.add(rv(S.shake * 1.2));
  camera.lookAt(look);
  const fov = clamp(62 + (S.speed - 30) * 0.28, 60, 82) + 12 * cam.turbo;
  cam.turbo = damp(cam.turbo, S.boost ? 1 : 0, S.boost ? 5 : 3, dt);
  camera.fov = damp(camera.fov, fov, 3, dt); camera.updateProjectionMatrix();
}
