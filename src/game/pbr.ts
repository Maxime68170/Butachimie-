import {
  LinearSRGBColorSpace,
  MeshStandardMaterial,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';
import { mobile } from './params';
import { mats } from './materials';

type Set = { color?: Texture; normal: Texture; rough: Texture };

const loader = new TextureLoader();

function load(url: string, color: boolean): Promise<Texture> {
  return loader.loadAsync(url).then((texture) => {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.colorSpace = color ? SRGBColorSpace : NoColorSpace;
    texture.anisotropy = mobile ? 4 : 8;
    return texture;
  });
}

function prep(mat: MeshStandardMaterial, set: Set, uvScale: number, metalness: number, env: number, tint = 0xffffff, useColor = true): void {
  if (useColor && set.color) mat.map = set.color;
  mat.color.setHex(tint);
  mat.normalMap = set.normal;
  mat.roughnessMap = set.rough;
  mat.roughness = 1;
  mat.metalness = metalness;
  mat.envMapIntensity = env;
  mat.userData.uvScale = uvScale;
}

export async function loadSurfaces(): Promise<void> {
  const [asphalt, concrete, , paint, rust, galv] = await Promise.all(
    (['asphalt', 'concrete', 'grass', 'paint', 'rust', 'galv'] as const).map(async (name) => ({
      color: await load(`/textures/${name}_color.jpg`, true),
      normal: await load(`/textures/${name}_normal.jpg`, false),
      rough: await load(`/textures/${name}_rough.jpg`, false),
    })),
  );

  prep(mats.asphalt, asphalt, 0.42, 0.04, 0.22);
  prep(mats.concrete, concrete, 0.28, 0.02, 0.18);
  prep(mats.concreteDark, concrete, 0.28, 0.02, 0.16, 0xb7bdc4);
  prep(mats.gravel, concrete, 0.34, 0.03, 0.12, 0xc2b6a4);
  prep(mats.rock, concrete, 0.22, 0.04, 0.12, 0xa79d90);
  // dark asphalt everywhere on the ground (Maxime), the pads a little lighter
  prep(mats.asphaltWorn, asphalt, 0.42, 0.04, 0.2, 0xb4bac2);
  prep(mats.terrain, asphalt, 0, 0, 0.2);
  mats.terrain.color.setHex(0xffffff);
  prep(mats.steel, galv, 0.7, 0.9, 1.05, 0xe4ebf2);
  prep(mats.steelDark, galv, 0.45, 0.62, 0.55, 0x6a737c, false);
  prep(mats.stainless, galv, 1.1, 0.94, 1.2, 0xe7eef4);
  prep(mats.tank, paint, 0.4, 0.22, 0.55, 0xe8dcc8, false);
  prep(mats.tankBlue, paint, 0.38, 0.38, 0.75, 0x12307a, false);
  prep(mats.whitePaint, paint, 0.55, 0.04, 0.14, 0xe4dfd6, false);
  mats.whitePaint.roughnessMap = null;
  mats.whitePaint.roughness = 0.78;
  prep(mats.navy, paint, 0.3, 0.2, 0.35, 0x001489, false);
  for (const mat of [mats.pipeOrange, mats.pipeGreen, mats.pipeYellow, mats.pipeBlue, mats.pipeWhite]) {
    prep(mat, paint, 0.8, 0.32, 0.5, mat.color.getHex(), false);
  }
  prep(mats.rust, rust, 0.5, 0.35, 0.35);
  mats.wet.color.setHex(0x8ea3ae);
  mats.wet.envMapIntensity = 1.05;
  mats.wet.roughness = 0.12;
  mats.wet.metalness = 0.7;
  mats.wet.opacity = 0.42;
  // Roughness maps are linear. Mark them so three does not gamma-decode them.
  for (const set of [asphalt, concrete, paint, rust, galv]) {
    set.rough.colorSpace = LinearSRGBColorSpace;
    set.normal.colorSpace = NoColorSpace;
  }
}
