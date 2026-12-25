import * as T from '../skyspine/vendor/three.module.min.js';
export { T };

export function paint(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  fn(c.getContext('2d'), w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapT = map.wrapS = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}
export function boxMesh(scene, geometry, material, x = 0, y = 0, d = 0) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, -d);
  scene.add(mesh);
  return mesh;
}

// Batch the static city by geometry. Coordinates are right, up, forward.
const unit = new T.BoxGeometry(1, 1, 1);
export class Batch {
  constructor(scene, geometry = unit, material = new T.MeshLambertMaterial()) {
    Object.assign(this, { scene, geometry, material });
    this.items = [];
  }
  add(x, y, d, w, h, l, color, rx = 0, ry = 0, rz = 0) {
    this.items.push([x, y, d, w, h, l, color, rx, ry, rz]);
  }
  beam(x, y, d, X, Y, D, width, color) {
    const a = X - x, b = Y - y, c = D - d;
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(a, b, -c).normalize());
    const e = new T.Euler().setFromQuaternion(q);
    this.add((x + X) / 2, (y + Y) / 2, (d + D) / 2, width, Math.hypot(a, b, c), width, color, e.x, e.y, e.z);
  }
  finish() {
    const mesh = new T.InstancedMesh(this.geometry, this.material, this.items.length);
    const obj = new T.Object3D(), color = new T.Color();
    this.items.forEach(([x, y, d, w, h, l, c, rx, ry, rz], i) => {
      obj.position.set(x, y, -d);
      obj.rotation.set(rx, ry, rz);
      obj.scale.set(w, h, l);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, color.set(c));
    });
    this.scene.add(mesh);
    return mesh;
  }
}

// A blended rectilinear / stereographic lens. Warping in homogeneous space
// keeps the centre sharp without a second full-size post-process pass.
export function lens(scene, amount) {
  scene.traverse(o => {
    const m = o.material;
    if (!m || m.userData.lens) return;
    m.userData.lens = true;
    const compile = m.onBeforeCompile;
    m.onBeforeCompile = function(shader, renderer) {
      compile.call(this, shader, renderer);
      shader.uniforms.fisheye = amount;
      shader.vertexShader = 'uniform float fisheye;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        float depth = mix(gl_Position.w, length(mvPosition.xyz), fisheye);
        gl_Position.zw = vec2(-projectionMatrix[2].z * depth + projectionMatrix[3].z, depth);
      `);
    };
  });
}
