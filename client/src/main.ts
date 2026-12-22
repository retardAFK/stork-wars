import { BIRDS } from '@stork-wars/shared';
import * as THREE from 'three';
import './ui/menu';
import './ui/settings';
import { animateBird } from './birds/factory';
import { setWind, tone } from './effects/audio';
import { fire, smoke } from './effects/particles';
import { modelsLoaded, probe, tiles } from './engine/city';
import { D2R, toGeo, toLocal } from './engine/geo';
import { pumpHeights, surfaceAt } from './engine/heights';
import { camera, floorMesh, renderer, scene, sky } from './engine/scene';
import { T, frame, tick } from './engine/time';
import { baseError } from './engine/view';
import { fireGuns } from './game/actions';
import { hurt, nextWave, pause, startBattle, toMenu } from './game/battle';
import { moveCamera } from './game/camera';
import { fly } from './game/flight';
import { spawnFoe, updateFoe } from './game/foes';
import { input, keys, press, type Input } from './game/input';
import { pickBird, player } from './game/player';
import { updateShots } from './game/projectiles';
import { S, bullets, decoys, foes, missiles } from './game/state';
import { communes, places, startStroll, teleport, togglePerch, updateStroll } from './game/stroll';
import { updateTarget } from './game/targeting';
import { $ } from './ui/dom';
import { updateHud } from './ui/hud';
import { drawOverlay } from './ui/overlay';
import { drawRadar } from './ui/radar';
import { toast } from './ui/toast';

(window as any).__booted = true;

/** Tirs et vagues, absents en Balade */
function fight(dt: number, inp: Input) {
  if (inp.fire && S.gunT <= 0) { fireGuns(); S.gunT = 1 / S.spec.gunRate; }
  if (!foes.length) {
    if (S.next === null) {                                 // vague terminée
      S.next = 6; S.score += 250 * S.wave; S.hp = Math.min(S.spec.hp, S.hp + S.spec.hp * 0.25); S.missiles = S.spec.missiles; S.decoys = 3;
      toast(`Vague ${S.wave} repoussée · +${250 * S.wave} · réparations`, 2600); [660, 880, 1320].forEach((f, i) => tone(f, 0.4, 0.1, 'sine', i * 0.1));
    }
    S.next -= dt;
    if (S.next <= 0) { S.next = null; nextWave(); }
  }
}
function simulate(dt: number) {
  const inp = input();
  if (S.mode === 'play') {
    const spec = S.spec;
    S.gunT -= dt; S.hurt = Math.max(0, S.hurt - dt * 1.5);
    S.spOn = Math.max(0, S.spOn - dt); S.spCd = Math.max(0, S.spCd - dt);
    if (S.missiles < spec.missiles) { S.misT += dt; if (S.misT > 5.5) { S.misT = 0; S.missiles++; } }
    if (S.decoys < 3) { S.decT += dt; if (S.decT > 11) { S.decT = 0; S.decoys++; } }
    fly(dt, inp);
    updateTarget(dt);
    if (S.game === 'balade') updateStroll(); else fight(dt, inp);
    setWind(S.speed);
  }
  if (S.mode === 'play' || S.mode === 'over') {
    for (const f of [...foes]) updateFoe(f, dt);
    updateShots(dt); fire.update(dt); smoke.update(dt);
  }
  if (S.mode === 'play') moveCamera(dt);
}
function render() {
  if (S.mode === 'menu') {                                   // accueil : l'oiseau choisi devant la zone
    const c = S.arena, a = T * 0.06;
    camera.position.set(c.x + Math.sin(a) * 430, 235, c.z + Math.cos(a) * 430);
    camera.fov = 62; camera.updateProjectionMatrix();
    camera.lookAt(c.x, 45, c.z); camera.updateMatrixWorld();
    probe.position.set(c.x, 260, c.z);
    const free = (innerWidth - 680) / 2;                      // place disponible à gauche de la fiche
    player.group.visible = free > 200;
    if (free > 200) {
      const depth = 16, unit = 2 * depth * Math.tan(31 * D2R) / innerHeight;   // mètres par pixel à cette distance
      player.group.scale.setScalar(Math.min(1.6, free * unit / 5.6));
      player.group.position.set((free / 2 - innerWidth / 2) * unit, 0, -depth).applyMatrix4(camera.matrixWorld);
      player.group.rotation.set(0.12, -(-a + 2.35 + Math.sin(T * 0.5) * 0.25), 0.1);
      animateBird(player, 0.016, 0.45, 0, false);
    }
    const ready = modelsLoaded > 0 && (modelsLoaded > 12 || tiles.loadProgress >= 1 || T > 12);
    $<HTMLButtonElement>('go').disabled = !ready;
    if (ready) $('load').textContent = tiles.loadProgress < 1 ? `Affinage des détails : ${Math.round(tiles.loadProgress * 100)} %` : 'Prêt au combat';
  } else probe.position.set(S.pos.x, Math.max(S.pos.y, S.ground) + 130, S.pos.z);
  floorMesh.position.x = camera.position.x; floorMesh.position.z = camera.position.z;
  camera.updateMatrixWorld(); probe.updateMatrixWorld();
  if (frame % 30 === 0) {
    if (tiles.lruCache.isFull()) tiles.errorTarget = Math.min(tiles.errorTarget * 1.2, 48);
    else if (tiles.errorTarget > baseError && tiles.lruCache.cachedBytes < tiles.lruCache.maxBytesSize * 0.8) tiles.errorTarget = Math.max(baseError, tiles.errorTarget / 1.08);
  }
  tiles.update();
  renderer.render(scene, camera);
  drawOverlay();
  if ((S.mode === 'play') && frame % 3 === 0) { drawRadar(); updateHud(); }
}
/** Un pas de jeu sans affichage, pour les essais automatiques */
function sim(dt: number) {
  if (S.mode !== 'pause') tick(dt);
  simulate(dt);
  pumpHeights();
}
function step(dt: number) {
  sim(dt);
  sky.material.uniforms.time.value = T;
  render();
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => step(Math.min(clock.getDelta(), 0.05)));

// Accès depuis la console du navigateur et les essais automatiques
(window as any).__game = { S, foes, bullets, missiles, decoys, keys, tiles, renderer, scene, camera, step, sim, startBattle, startStroll, teleport, togglePerch, communes, places, toMenu, pickBird, pause, spawnFoe, nextWave, press, surfaceAt, hurt, toLocal, toGeo, get player() { return player; }, BIRDS };
