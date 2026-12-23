import { BIRDS, damage, stepWorld } from '@stork-wars/shared';
import * as THREE from 'three';
import './ui/menu';
import './ui/settings';
import './ui/install';
import { setWind, tone } from './effects/audio';
import { damageSmoke, updateParticles } from './effects/particles';
import { updateTrails } from './effects/trails';
import { probe, tiles } from './engine/city';
import { toGeo, toLocal } from './engine/geo';
import { heightAt, pumpHeights, surfaceAt } from './engine/heights';
import { present } from './engine/post';
import { camera, floorMesh, renderer, scene, sky } from './engine/scene';
import { drawShadow } from './engine/shadow';
import { T, frame, tick } from './engine/time';
import { baseError, pace } from './engine/view';
import { fireGuns } from './game/actions';
import './game/events';
import { nextWave, pause, startBattle, toMenu } from './game/battle';
import { moveCamera } from './game/camera';
import { fly } from './game/flight';
import { drawFoe, spawnFoe } from './game/foes';
import { input, keys, press, type Input } from './game/input';
import { pickBird, player } from './game/player';
import { drawShots } from './game/projectiles';
import { drawZone } from './game/zone';
import { S, allies, foes, online, stealth, versus, world } from './game/state';
import { netStats, stepMatch } from './online/match';
import { communes, drawBeacons, places, startStroll, teleport, togglePerch, updateStroll } from './game/stroll';
import { updateTarget } from './game/targeting';
import { hideHome, renderHome } from './ui/home';
import { updateHud } from './ui/hud';
import { drawOverlay } from './ui/overlay';
import { drawRadar } from './ui/radar';
import { toast } from './ui/toast';

(window as any).__booted = true;
world.height = heightAt;

/** Tirs et vagues, absents en Balade */
function fight(dt: number, inp: Input) {
  if (inp.fire) fireGuns();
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
  if (online() && S.mode !== 'menu') {               // en ligne, le serveur fait avancer le monde
    stepMatch(dt, inp); drawShots(); updateParticles(dt); moveCamera(dt); updateTrails(dt); if (S.mode === 'play') setWind(S.down ? 0 : S.speed);
    return;
  }
  if (S.mode === 'play') {
    S.hurt = Math.max(0, S.hurt - dt * 1.5);
    fly(dt, inp);
    updateTarget(dt);
    if (S.game === 'balade') updateStroll(); else fight(dt, inp);
    setWind(S.speed);
  }
  if (S.mode === 'play' || S.mode === 'over') {
    stepWorld(world, dt);
    for (const f of foes) drawFoe(f, dt);
    drawShots(); updateParticles(dt);
    if (S.mode === 'play') { damageSmoke(S.pos, S.vel, 1 - S.hp / S.spec.hp); moveCamera(dt); }
    updateTrails(dt);
  }
}
function render() {
  if (S.mode === 'menu') {                                   // accueil
    renderHome();
  } else { hideHome(); probe.position.set(S.pos.x, Math.max(S.pos.y, S.ground) + 130, S.pos.z); }
  floorMesh.position.x = camera.position.x; floorMesh.position.z = camera.position.z;
  camera.updateMatrixWorld(); probe.updateMatrixWorld();
  if (frame % 30 === 0) {
    if (tiles.lruCache.isFull()) tiles.errorTarget = Math.min(tiles.errorTarget * 1.2, 48);
    else if (tiles.errorTarget > baseError && tiles.lruCache.cachedBytes < tiles.lruCache.maxBytesSize * 0.8) tiles.errorTarget = Math.max(baseError, tiles.errorTarget / 1.08);
  }
  drawBeacons(); drawZone();
  tiles.update();
  drawShadow(player.group, S.mode === 'menu' || !player.group.visible ? 0 : stealth() ? 0.3 : 1);
  present();
  drawOverlay();
  if ((S.mode === 'play' || S.mode === 'pause' && online()) && frame % 3 === 0) { drawRadar(); updateHud(); }
}
/** Un pas de jeu sans affichage, pour les essais automatiques */
function sim(dt: number) {
  if (S.mode !== 'pause' || online()) tick(dt);
  simulate(dt);
  pumpHeights();
}
function step(dt: number) {
  sim(dt);
  sky.material.uniforms.time.value = T;
  render();
}
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => { const dt = clock.getDelta(); if (S.mode === 'play') pace(dt); step(Math.min(dt, online() ? 0.25 : 0.05)); });

// Accès depuis la console du navigateur et les essais automatiques
(window as any).__game = { S, foes, allies, versus, netStats, world, keys, tiles, renderer, scene, camera, step, sim, startBattle, startStroll, teleport, togglePerch, communes, places, toMenu, pickBird, pause, spawnFoe, nextWave, press, surfaceAt, heightAt, hurt: (dmg: number) => damage(world, S, dmg, foes[0] ?? S, S.pos), toLocal, toGeo, get player() { return player; }, BIRDS };
