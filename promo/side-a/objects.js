// Physical scale in scene units. At z=0, one world unit covers 100 pixels.
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export function stage(artwork, record, jacket) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(1920, 1080);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera((2 * Math.atan(5.4 / 24) * 180) / Math.PI, 16 / 9, 0.1, 90);
  cam.position.z = 24;
  const key = new T.DirectionalLight(0xfff7e8, 2.7),
    rim = new T.DirectionalLight(0xffe6cd, 3);
  key.position.set(-3, 7, 4);
  rim.position.set(3, 2, -1);
  scene.add(key, rim, new T.AmbientLight(0xffffff, 1.38));
  const tape = new T.Group(),
    sleeve = new T.Group(),
    disc = new T.Group();
  scene.add(tape, sleeve, disc);
  function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const paint = (color, metalness = 0.05, roughness = 0.35) =>
    new T.MeshStandardMaterial({ color, metalness, roughness });
  function printed(art) {
    const map = new T.Texture(art);
    map.colorSpace = T.SRGBColorSpace;
    map.needsUpdate = true;
    map.anisotropy = 8;
    return new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.05 });
  }
  const shell = paint(0xfb6111, 0.27, 0.21),
    seam = paint(0x892c02, 0.32, 0.19);
  mesh(tape, new RoundedBoxGeometry(10, 6.22, 0.72, 5, 0.29), shell);
  mesh(tape, new RoundedBoxGeometry(10.035, 6.234, 0.076, 3, 0.036), seam);
  for (let i = 0; i < 32; i++)
    for (const side of [-1, 1])
      mesh(tape, new T.BoxGeometry(0.025, 0.045, 0.46), seam, 5 * side, (i - 15.5) * 0.082, 0);
  mesh(tape, new T.PlaneGeometry(10.79, 7.195), printed(artwork), 0, 0, 0.37);
  const reels = [];
  for (const x of [-2.115, 2.1]) {
    const wheel = new T.Group();
    tape.add(wheel);
    wheel.position.set(x, 0.324, 0.393);
    reels.push(wheel);
    const ivory = paint(0xffefcb, 0.12, 0.29);
    mesh(wheel, new T.CircleGeometry(0.535, 80), new T.MeshBasicMaterial({ color: 0x351908 }));
    mesh(wheel, new T.TorusGeometry(0.513, 0.037, 10, 64), ivory);
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3;
      mesh(
        wheel,
        new RoundedBoxGeometry(0.13, 0.14, 0.08, 2, 0.018),
        ivory,
        0.445 * Math.sin(a),
        0.445 * Math.cos(a),
        0.017,
      ).rotation.z = -a;
    }
  }
  const wax = mesh(disc, new T.CylinderGeometry(3.72, 3.72, 0.089, 128), paint(0x15141b, 0.34, 0.54));
  wax.rotation.x = Math.PI / 2;
  mesh(disc, new T.CircleGeometry(3.72, 160), printed(record), 0, 0, 0.05);
  mesh(sleeve, new RoundedBoxGeometry(7.62, 7.62, 0.15, 2, 0.05), paint(0x0b29c2));
  mesh(sleeve, new T.PlaneGeometry(7.61, 7.61), printed(jacket), 0, 0, 0.081);
  function position(obj, x, y, k, rx, ry, rz, z = 0) {
    obj.position.set((x - 960) / 100, (540 - y) / 100, z);
    obj.scale.setScalar(k);
    obj.rotation.set(rx, ry, rz, "YXZ");
  }
  function draw() {
    renderer.render(scene, cam);
    return renderer.domElement;
  }
  return {
    cassette(t, transform) {
      sleeve.visible = disc.visible = false;
      tape.visible = true;
      reels[0].rotation.z = t * 3.72;
      reels[1].rotation.z = t * 5.47;
      position(tape, ...transform);
      return draw();
    },
    record(t, cover, vinyl) {
      sleeve.visible = disc.visible = true;
      tape.visible = false;
      position(sleeve, ...cover);
      position(disc, ...vinyl, -0.24);
      disc.rotation.z -= t * Math.PI * 1.11;
      return draw();
    },
  };
}
