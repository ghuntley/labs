export default async (engine, params, { THREE }) => {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), engine.material('standard', { color: 0x777777 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true;
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), engine.material('standard', { color: 0xaa5533, roughness: 0.4 })); s.position.y = 1; s.castShadow = true;
  engine.scene.add(g, s); engine.camera.position.set(3, 2.5, 5); engine.camera.lookAt(0, 1, 0);
  return {};
};
