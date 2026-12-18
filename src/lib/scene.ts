import * as THREE from "three";

const std = (color: string, roughness = 0.4) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.5 });
export const glow = new THREE.MeshBasicMaterial({ color: "#f4f6ff" });

export function mesh(
  g: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

// A side profile extruded to the car's width. Used until real GLB models are added.
export function standIn(paint: THREE.Material) {
  const g = new THREE.Group();
  const extrude = (pts: number[][], width: number, mat: THREE.Material) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(s, {
      depth: width,
      bevelThickness: 0.12,
      bevelSize: 0.1,
      bevelSegments: 4,
    });
    geo.translate(0, 0, -width / 2);
    geo.rotateY(-Math.PI / 2);
    mesh(g, geo, mat);
  };
  extrude(
    [
      [-2.1, 0.35],
      [2.1, 0.35],
      [2.2, 0.6],
      [1.7, 0.78],
      [0.7, 0.92],
      [-1.3, 1],
      [-2.1, 0.9],
    ],
    1.7,
    paint,
  );
  extrude(
    [
      [-1.3, 0.95],
      [0.7, 0.9],
      [0, 1.35],
      [-0.7, 1.38],
    ],
    1.35,
    std("#07090d", 0.08),
  );
  const tyre = new THREE.CylinderGeometry(0.43, 0.43, 0.3, 28),
    rim = new THREE.CylinderGeometry(0.26, 0.26, 0.32, 10);
  for (const x of [-0.92, 0.92])
    for (const z of [-1.4, 1.4]) {
      mesh(g, tyre, std("#0b0b0d", 0.8), x, 0.43, z).rotation.z = Math.PI / 2;
      mesh(g, rim, std("#b8bcc4", 0.25), x, 0.43, z).rotation.z = Math.PI / 2;
    }
  for (const x of [-0.6, 0.6])
    mesh(g, new THREE.BoxGeometry(0.4, 0.07, 0.05), glow, x, 0.67, 2.27);
  return g;
}

export function line(
  g: THREE.Object3D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  z: number,
) {
  const m = mesh(
    g,
    new THREE.BoxGeometry(Math.hypot(x2 - x1, y2 - y1), 0.1, 0.1),
    glow,
    (x1 + x2) / 2,
    (y1 + y2) / 2,
    z,
  );
  m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
}

export function facade(z: number) {
  const g = new THREE.Group();
  const steel = std("#171a20", 0.3);
  const blades: THREE.Mesh[] = [];
  const H = 7; // flat roof
  for (let x = -8.8; x <= 8.8; x += 0.4)
    blades.push(
      mesh(g, new THREE.BoxGeometry(0.37, H, 0.12), steel, x, H / 2, z),
    );
  for (const [o, y] of [
    [0, 0],
    [0.6, -0.55],
  ]) {
    const w = 9 - o;
    line(g, -w, 0, -w, H + y, z + 0.2);
    line(g, -w, H + y, w, H + y, z + 0.2);
    line(g, w, H + y, w, 0, z + 0.2);
  }
  mesh(g, new THREE.BoxGeometry(19, 0.35, 3.2), steel, 0, H + 0.18, z - 1.2); // roof slab
  for (const s of [-1, 1]) {
    line(g, s * 9, 3.6, s * 30, 3.6, z);
    const room = new THREE.MeshBasicMaterial({ color: "#4a4741" });
    for (let i = 0; i < 9; i++)
      mesh(
        g,
        new THREE.PlaneGeometry(2.2, 3.2),
        room,
        s * (10.3 + i * 2.35),
        1.7,
        z,
      );
  }
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 180;
  const t = c.getContext("2d")!;
  t.fillStyle = "#fff";
  t.textAlign = "center";
  t.textBaseline = "middle";
  t.font = `900 160px ${getComputedStyle(document.body).fontFamily}`;
  t.fillText("VELMORA", 512, 96, 1000);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.MeshBasicMaterial({ map, transparent: true });
  mesh(g, new THREE.PlaneGeometry(12, 2.1), sign, 0, 4.6, z + 0.3);
  // The logo standing on the roof: the car line mark over the name.
  const r = document.createElement("canvas");
  r.width = 1024;
  r.height = 440;
  const q = r.getContext("2d")!;
  q.save();
  q.translate(312, 40);
  q.scale(4, 4);
  q.strokeStyle = "#fff";
  q.lineWidth = 2.4;
  q.lineCap = "round";
  q.lineJoin = "round";
  q.stroke(
    new Path2D("M4 22C6 12 18 12 30 10 45 0 62 0 76 10c12 2 20 5 20 12"),
  );
  q.restore();
  q.fillStyle = "#fff";
  q.textAlign = "center";
  q.textBaseline = "middle";
  q.font = `italic 900 190px ${getComputedStyle(document.body).fontFamily}`;
  q.fillText("VELMORA", 512, 320, 980);
  const roofMap = new THREE.CanvasTexture(r);
  roofMap.colorSpace = THREE.SRGBColorSpace;
  mesh(
    g,
    new THREE.PlaneGeometry(10, 4.3),
    new THREE.MeshBasicMaterial({ map: roofMap, transparent: true }),
    0,
    H + 2.5,
    z - 1.2,
  );
  return { g, blades, sign };
}
