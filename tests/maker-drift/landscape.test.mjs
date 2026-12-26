import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Scene } from '../../games/skyspine/vendor/three.module.min.js';
import { arena, place, STEP } from '../../games/maker-drift/js/arena.js';
import { dist2, height, WALL } from '../../games/maker-drift/js/desert.js';
import { FAR, landscape, lighting } from '../../games/maker-drift/js/landscape.js';
import { Effects } from '../../games/maker-drift/js/effects.js';
import { Makers } from '../../games/maker-drift/js/maker.js';
import { View } from '../../games/maker-drift/js/view.js';
import { tuning } from '../../games/maker-drift/js/tuning.js';

test('reduced motion removes shake, roll and speed zoom immediately without changing the ride', () => {
  const world=arena(), w=world.me, scene=new Scene(), uniforms=lighting();
  const camera=new PerspectiveCamera(45, 16/9, .14, FAR);
  const view=Object.assign(Object.create(View.prototype), {
    camera, scene, uniforms, makers:new Makers(scene, uniforms), fx:{draw(){}}, renderer:{render(){}},
  });
  world.riders=[w];
  view.draw(world, STEP, false, true, false);
  const baseFov=camera.fov;
  w.bank=1; w.speed=tuning.surgeSpeedMPerSec;
  world.time=.1; view.draw(world, STEP, false, false, false);
  assert.ok(camera.fov>baseFov && camera.rotation.z!==0);
  view.draw(world, STEP, false, false, true);
  const y=camera.position.y;
  world.time=.2; view.draw(world, STEP, false, false, true);
  assert.equal(camera.position.y,y);
  assert.equal(camera.rotation.z,0);
  assert.equal(camera.fov,baseFov);
  assert.equal(w.bank,1); assert.equal(w.speed,tuning.surgeSpeedMPerSec);
});

test('one bounded dune draw covers the far wall from either rim, with full resolution under the chase camera',()=>{
  const scene=new Scene();
  landscape(scene,lighting());
  const sand=scene.children.filter(m=>m.material.uniforms.terrain);
  assert.equal(sand.length,1);
  const {geometry,material,frustumCulled}=sand[0];
  assert.equal(frustumCulled,false,'the shader moves the grid, not its CPU bounds');
  const pos=geometry.attributes.position, levels=new Map();
  for (const i of geometry.index.array) {
    const step=pos.getY(i), r=step*Math.max(Math.abs(pos.getX(i)),Math.abs(pos.getZ(i)));
    if (!levels.has(step)) levels.set(step,{inner:Infinity,outer:0});
    const ring=levels.get(step);
    ring.inner=Math.min(r,ring.inner); ring.outer=Math.max(r,ring.outer);
  }
  let edge=0;
  for (const ring of levels.values()) {
    assert.equal(ring.inner,edge); edge=ring.outer;
  }
  assert.ok(edge>2*WALL+64 && FAR>edge);
  assert.ok(geometry.index.count/3<150000);
  const {width,data}=material.uniforms.terrain.value.image;
  const step=Math.min(...levels.keys()), half=(width-1)/2;
  assert.ok(step<=1.55 && half*step>WALL+40);
  for (let i=-half;i<=half;i+=23) for (let j=-half;j<=half;j+=19) {
    const baked=data[4*((half+j)*width+half+i)]*32/255-16;
    assert.ok(Math.abs(baked-height(i*step,j*step))<.064);
  }
});

test('the last thumper renders even with eight plumes and a full burst pool, without growing sprite buffers',()=>{
  const world=arena(), fx=new Effects(new Scene(),lighting());
  const {spray}=fx, capacity=spray.base.count;
  for (const site of [world.spice[0],world.spice.at(-1)]) {
    for (const w of world.riders) place(w,site.x,site.z,0);
    for (let i=0;i<10;i++) fx.burst(world.me,1);
    fx.draw(world,STEP);
    assert.ok(spray.n<capacity && capacity===4096);
    const markers=[];
    for (let i=0;i<spray.n;i++) if (spray.data.getZ(i)===3) markers.push(spray.data.getW(i));
    assert.ok(markers.includes(world.spice.indexOf(site)));
    assert.ok(markers.length>=world.spice.filter(p=>dist2(site.x,site.z,p)<220**2).length);
    assert.ok(markers.length<world.spice.length/2);
  }
});
