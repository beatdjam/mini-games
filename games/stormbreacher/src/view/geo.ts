// A parts builder: chamfered boxes and cylinders with vertex colours, merged into one solid and one glowing geometry.
import * as THREE from 'three';

export const NOISE_GLSL = `
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float f3(vec3 p){return n3(p)*.55+n3(p*2.1+5.)*.3+n3(p*4.4+9.)*.15;}`;

type Vec3 = [number, number, number];
export type ColorValue = THREE.Color | string | number;

export interface ShapeOptions {
  taper?: [number, number, number?];
  rx?: number;
  ry?: number;
  rz?: number;
  glow?: number;
  c?: number;
  seg?: number;
  det?: number;
}

export interface BuildGeometries {
  solid: THREE.BufferGeometry | null;
  glow: THREE.BufferGeometry | null;
}

function chamfer(w: number, h: number, d: number, c: number): THREE.BufferGeometry {
  const inset = Math.min(c, w * 0.45, h * 0.45, d * 0.45);
  const vertex = (axis: number, sx: number, sy: number, sz: number): Vec3 => {
    if (axis === 0) return [(sx * w) / 2, sy * (h / 2 - inset), sz * (d / 2 - inset)];
    if (axis === 1) return [sx * (w / 2 - inset), (sy * h) / 2, sz * (d / 2 - inset)];
    return [sx * (w / 2 - inset), sy * (h / 2 - inset), (sz * d) / 2];
  };
  const out: number[] = [];
  const triangle = (a: Vec3, b: Vec3, e: Vec3): void => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [e[0] - a[0], e[1] - a[1], e[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const side = n[0] * (a[0] + b[0] + e[0]) + n[1] * (a[1] + b[1] + e[1]) + n[2] * (a[2] + b[2] + e[2]);
    if (side >= 0) out.push(...a, ...b, ...e);
    else out.push(...a, ...e, ...b);
  };
  const quad = (a: Vec3, b: Vec3, e: Vec3, f: Vec3): void => {
    triangle(a, b, e);
    triangle(a, e, f);
  };
  for (const s of [-1, 1]) {
    quad(vertex(0, s, -1, -1), vertex(0, s, 1, -1), vertex(0, s, 1, 1), vertex(0, s, -1, 1));
    quad(vertex(1, -1, s, -1), vertex(1, 1, s, -1), vertex(1, 1, s, 1), vertex(1, -1, s, 1));
    quad(vertex(2, -1, -1, s), vertex(2, 1, -1, s), vertex(2, 1, 1, s), vertex(2, -1, 1, s));
    for (const t of [-1, 1]) {
      quad(vertex(0, s, t, -1), vertex(0, s, t, 1), vertex(1, s, t, 1), vertex(1, s, t, -1));
      quad(vertex(0, s, -1, t), vertex(0, s, 1, t), vertex(2, s, 1, t), vertex(2, s, -1, t));
      quad(vertex(1, -1, s, t), vertex(1, 1, s, t), vertex(2, 1, s, t), vertex(2, -1, s, t));
      for (const u of [-1, 1]) triangle(vertex(0, s, t, u), vertex(1, s, t, u), vertex(2, s, t, u));
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  return geometry;
}

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const position = new THREE.Vector3();
const scale = new THREE.Vector3(1, 1, 1);

interface Soup {
  p: number[];
  c: number[];
}

export class Build {
  private solidSoup: Soup = { p: [], c: [] };
  private glowSoup: Soup = { p: [], c: [] };
  private offset: Vec3 = [0, 0, 0];

  at(x: number, y: number, z: number): this {
    this.offset = [x, y, z];
    return this;
  }

  add(geometry: THREE.BufferGeometry, color: ColorValue, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    const shape = geometry.index ? geometry.toNonIndexed() : geometry;
    if (o.taper) {
      // narrows towards +y: [scale x, scale z, optional z skew]
      shape.computeBoundingBox();
      const box = shape.boundingBox;
      const positions = shape.getAttribute('position');
      if (!box) return this;
      for (let i = 0; i < positions.count; i++) {
        const t = (positions.getY(i) - box.min.y) / (box.max.y - box.min.y);
        positions.setX(i, positions.getX(i) * (1 + (o.taper[0] - 1) * t));
        positions.setZ(i, positions.getZ(i) * (1 + (o.taper[1] - 1) * t) + (o.taper[2] || 0) * t);
      }
    }
    euler.set(o.rx || 0, o.ry || 0, o.rz || 0);
    quaternion.setFromEuler(euler);
    position.set(x + this.offset[0], y + this.offset[1], z + this.offset[2]);
    matrix.compose(position, quaternion, scale);
    shape.applyMatrix4(matrix);
    const vertexColor = new THREE.Color(color).convertSRGBToLinear();
    const glowScale = o.glow || 1;
    const target = o.glow ? this.glowSoup : this.solidSoup;
    const positions = shape.getAttribute('position').array;
    for (let i = 0; i < positions.length; i++) target.p.push(positions[i]);
    for (let i = 0; i < positions.length / 3; i++) {
      target.c.push(vertexColor.r * glowScale, vertexColor.g * glowScale, vertexColor.b * glowScale);
    }
    return this;
  }

  box(w: number, h: number, d: number, color: ColorValue, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    return this.add(chamfer(w, h, d, o.c ?? Math.min(w, h, d) * 0.14), color, x, y, z, o);
  }

  cyl(
    r1: number,
    r2: number,
    h: number,
    color: ColorValue,
    x: number,
    y: number,
    z: number,
    o: ShapeOptions = {},
  ): this {
    return this.add(new THREE.CylinderGeometry(r1, r2, h, o.seg || 10), color, x, y, z, o);
  }

  ball(r: number, color: ColorValue, x: number, y: number, z: number, o: ShapeOptions = {}): this {
    return this.add(new THREE.IcosahedronGeometry(r, o.det ?? 1), color, x, y, z, o);
  }

  // a straight pipe between two points
  pipe(from: Vec3, to: Vec3, r: number, color: ColorValue, seg = 7): this {
    const line = new THREE.LineCurve3(new THREE.Vector3(...from), new THREE.Vector3(...to));
    return this.add(new THREE.TubeGeometry(line, 1, r, seg), color, 0, 0, 0);
  }

  mirror(fn: (side: number) => void): this {
    fn(-1);
    fn(1);
    return this;
  }

  private static geometry(soup: Soup): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(soup.p, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(soup.c, 3));
    geometry.computeVertexNormals();
    return geometry;
  }

  geos(): BuildGeometries {
    return {
      solid: this.solidSoup.p.length ? Build.geometry(this.solidSoup) : null,
      glow: this.glowSoup.p.length ? Build.geometry(this.glowSoup) : null,
    };
  }

  mesh(mat: THREE.Material, glowMat: THREE.Material, shadow = true): THREE.Group {
    const group = new THREE.Group();
    const geometries = this.geos();
    if (geometries.solid) {
      const solidMesh = new THREE.Mesh(geometries.solid, mat);
      solidMesh.castShadow = shadow;
      solidMesh.receiveShadow = true;
      group.add(solidMesh);
    }
    if (geometries.glow) group.add(new THREE.Mesh(geometries.glow, glowMat));
    return group;
  }
}

// Parts written for a model that faces +z (as Muse makes them), turned to the game's -z. Its left, +x, goes to -x.
export function facingNorth(b: Build, mat: THREE.Material, glow: THREE.Material, size = 1): THREE.Group {
  const group = b.mesh(mat, glow);
  group.rotation.y = Math.PI;
  group.scale.setScalar(size);
  return group;
}

export interface SteelOptions {
  rough?: number;
  metal?: number;
  env?: number;
  scale?: number;
  chip?: number;
}

export type SteelMaterial = THREE.MeshStandardMaterial & { userData: { flash: { value: number } } };

// Painted steel: chipped, streaked by rain and dirty near the ground. `flash` whitens it on a hit.
export function steel(o: SteelOptions = {}): SteelMaterial {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: o.rough ?? 0.5,
    metalness: o.metal ?? 0.55,
    envMapIntensity: o.env ?? 1,
  }) as SteelMaterial;
  material.userData.flash = { value: 0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.uFlash = material.userData.flash;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP=position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOP;uniform float uFlash;' + NOISE_GLSL)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float gr=f3(vOP*${(o.scale ?? 1.6).toFixed(2)}+2.); float st=n3(vec3(vOP.x*5.,vOP.y*.7,vOP.z*5.));
        float chip=smoothstep(.87,.9,n3(vOP*15.)*.72+n3(vOP*3.1+7.)*.36);
        diffuseColor.rgb*=mix(.55,1.18,gr)*mix(.8,1.05,st);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.17,.1,.06),smoothstep(.62,.85,gr)*.5);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.35,.36),chip*${(o.chip ?? 0.6).toFixed(2)});`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+(gr-.5)*.5-chip*.15,.12,1.);',
      )
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.85,.7)*uFlash;',
      );
  };
  return material;
}
