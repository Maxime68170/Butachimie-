import { BufferGeometry, CylinderGeometry, Euler, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Furniture of the control room, built once as merged geometries and then
 * instanced. Every model faces +z in its own frame (the sitter looks toward +z).
 */

type Part = { geo: BufferGeometry };

function place(geo: BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Part {
  const m = new Matrix4().compose(
    new Vector3(x, y, z),
    new Quaternion().setFromEuler(new Euler(rx, ry, rz)),
    new Vector3(1, 1, 1),
  );
  geo.applyMatrix4(m);
  return { geo };
}

function rbox(w: number, h: number, d: number, r = 0.01): BufferGeometry {
  return new RoundedBoxGeometry(w, h, d, 2, r);
}

function cyl(rTop: number, rBottom: number, h: number, seg = 10): BufferGeometry {
  return new CylinderGeometry(rTop, rBottom, h, seg);
}

function merge(parts: Part[]): BufferGeometry {
  const geos = parts.map((p) => {
    const flat = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    for (const name of Object.keys(flat.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') flat.deleteAttribute(name);
    }
    flat.clearGroups();
    return flat;
  });
  const merged = mergeGeometries(geos, false);
  if (!merged) throw new Error('fusion de géométries impossible');
  for (const g of geos) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

export type ChairGeos = { fabric: BufferGeometry; plastic: BufferGeometry; metal: BufferGeometry };

/** Swivel office chair: five-star base with casters, gas lift, seat, tilted back, headrest and arms. */
export function chairGeometries(): ChairGeos {
  const metal: Part[] = [];
  const plastic: Part[] = [];
  const fabric: Part[] = [];
  metal.push(place(cyl(0.05, 0.06, 0.05), 0, 0.14, 0));
  metal.push(place(cyl(0.03, 0.03, 0.27), 0, 0.28, 0));
  plastic.push(place(cyl(0.048, 0.048, 0.2, 12), 0, 0.3, 0));
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    metal.push(place(rbox(0.34, 0.035, 0.055, 0.012), c * 0.17, 0.11, s * 0.17, 0, -a, -0.1));
    plastic.push(place(cyl(0.012, 0.012, 0.06, 6), c * 0.33, 0.085, s * 0.33));
    plastic.push(place(new SphereGeometry(0.03, 8, 6), c * 0.33, 0.03, s * 0.33));
  }
  plastic.push(place(rbox(0.26, 0.06, 0.24, 0.02), 0, 0.43, -0.02));
  fabric.push(place(rbox(0.5, 0.09, 0.5, 0.035), 0, 0.46, 0.02));
  fabric.push(place(rbox(0.44, 0.52, 0.07, 0.03), 0, 0.84, -0.26, -0.1));
  fabric.push(place(rbox(0.26, 0.13, 0.06, 0.025), 0, 1.22, -0.3, -0.12));
  plastic.push(place(rbox(0.05, 0.3, 0.04, 0.012), 0, 0.64, -0.2, -0.2));
  plastic.push(place(rbox(0.04, 0.2, 0.035, 0.01), 0, 1.07, -0.28, -0.1));
  for (const side of [-1, 1]) {
    plastic.push(place(rbox(0.03, 0.2, 0.04, 0.01), side * 0.265, 0.6, -0.04));
    plastic.push(place(rbox(0.07, 0.035, 0.3, 0.015), side * 0.265, 0.71, 0.02));
  }
  return { fabric: merge(fabric), plastic: merge(plastic), metal: merge(metal) };
}

/** Keyboard, mouse, phone and radio on one geometry. */
export function deskItemGeometries(): { dark: BufferGeometry; light: BufferGeometry } {
  const dark: Part[] = [
    place(rbox(0.44, 0.02, 0.14, 0.006), -0.05, 0.773, -0.2),
    place(rbox(0.06, 0.025, 0.1, 0.01), 0.3, 0.775, -0.2),
    place(rbox(0.2, 0.05, 0.18, 0.012), 0.85, 0.79, -0.05, 0, 0.3),
    place(rbox(0.06, 0.13, 0.04, 0.008), -0.88, 0.84, 0.05),
  ];
  const light: Part[] = [
    place(rbox(0.21, 0.012, 0.3, 0.003), -0.72, 0.768, -0.22, 0, 0.35),
    place(cyl(0.04, 0.034, 0.09, 12), 0.68, 0.81, -0.28),
  ];
  return { dark: merge(dark), light: merge(light) };
}

export type MonitorGeos = { body: BufferGeometry };

/** Monitor: bezel, neck and foot. The screen plane is added separately, 0.0165 m in front of the bezel. */
export function monitorGeometry(): MonitorGeos {
  const parts: Part[] = [
    place(rbox(0.6, 0.36, 0.03, 0.008), 0, 0, 0),
    place(rbox(0.05, 0.2, 0.03, 0.006), 0, -0.26, -0.03),
    place(rbox(0.28, 0.016, 0.2, 0.006), 0, -0.375, -0.02),
  ];
  return { body: merge(parts) };
}

export type PotGeos = { pot: BufferGeometry; leaves: BufferGeometry };

export function plantGeometries(): PotGeos {
  const pot: Part[] = [place(cyl(0.26, 0.2, 0.5, 14), 0, 0.25, 0), place(cyl(0.24, 0.24, 0.03, 14), 0, 0.5, 0)];
  const leaves: Part[] = [];
  const spots: Array<[number, number, number, number]> = [
    [0, 0.95, 0, 0.3],
    [0.16, 0.78, 0.1, 0.2],
    [-0.15, 0.82, -0.08, 0.22],
    [0.05, 1.2, -0.04, 0.2],
    [-0.1, 1.05, 0.14, 0.18],
  ];
  for (const [x, y, z, r] of spots) leaves.push(place(new SphereGeometry(r, 10, 8), x, y, z));
  return { pot: merge(pot), leaves: merge(leaves) };
}
