import * as THREE from 'three';

// Low-poly airliner built from primitives.
// Local axes: nose → +Z, top → +Y, right wing → +X. Overall length ≈ 1 unit.

function flatShape(points, depth) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
}

export function createPlane() {
  const body = new THREE.MeshStandardMaterial({ color: 0xf4f6fa, roughness: 0.35, metalness: 0.2, emissive: 0x222831 });
  const wingMat = new THREE.MeshStandardMaterial({ color: 0xc9d1dc, roughness: 0.45, metalness: 0.3, emissive: 0x1a1f26 });
  const accent = new THREE.MeshStandardMaterial({ color: 0xff5a36, roughness: 0.4, metalness: 0.1, emissive: 0x3a0f05 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a5361, roughness: 0.5, metalness: 0.4 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.1, metalness: 0.6 });

  const plane = new THREE.Group();

  // Fuselage
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.055, 0.8, 20), body);
  fuselage.rotation.x = Math.PI / 2;
  plane.add(fuselage);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), body);
  nose.scale.set(1, 1, 1.9);
  nose.position.z = 0.4;
  plane.add(nose);

  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.4), glass);
  cockpit.scale.set(1.1, 0.7, 1.6);
  cockpit.position.set(0, 0.035, 0.44);
  plane.add(cockpit);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 20), body);
  tail.rotation.x = -Math.PI / 2;
  tail.position.z = -0.51;
  plane.add(tail);

  // Swept main wing (shape drawn in X / forward plane, then laid flat)
  const wing = new THREE.Mesh(
    flatShape(
      [
        [0.07, 0.16],
        [0.62, -0.1],
        [0.62, -0.17],
        [0.07, -0.02],
        [-0.07, -0.02],
        [-0.62, -0.17],
        [-0.62, -0.1],
        [-0.07, 0.16],
      ],
      0.022,
    ),
    wingMat,
  );
  wing.rotation.x = Math.PI / 2;
  wing.position.set(0, -0.01, 0.02);
  plane.add(wing);

  // Horizontal stabilizer
  const stab = wing.clone();
  stab.scale.set(0.42, 0.42, 0.7);
  stab.position.set(0, 0.0, -0.43);
  plane.add(stab);

  // Vertical fin (accent color)
  const fin = new THREE.Mesh(
    flatShape(
      [
        [-0.34, 0.03],
        [-0.5, 0.03],
        [-0.6, 0.27],
        [-0.52, 0.27],
      ],
      0.018,
    ),
    accent,
  );
  fin.rotation.y = -Math.PI / 2;
  fin.position.x = 0.009;
  plane.add(fin);

  // Engines
  for (const x of [-0.26, 0.26]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.16, 14), dark);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(x, -0.045, 0.1);
    plane.add(engine);
  }

  // Ground shadow — positioned separately on the surface below the plane.
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.5, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2; // face +Y (surface normal)
  shadow.scale.set(1.1, 0.85, 1);
  const shadowGroup = new THREE.Group();
  shadowGroup.add(shadow);

  return { plane, shadow: shadowGroup, shadowMaterial: shadow.material };
}
