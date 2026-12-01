"""Recolor the CC0 worker atlas into the Butachimie uniform. Head, beard and skin stay."""
import json
import struct
import subprocess

import numpy as np

GLB = "public/models/worker.glb"
SRC_PPM = "/tmp/worker-src.ppm"
OUT_PPM = "/tmp/worker-albedo.ppm"
ROUGH_PPM = "/tmp/worker-rough.ppm"


def read_glb(path):
    data = open(path, "rb").read()
    off = 12
    js = buf = None
    while off < len(data):
        clen, ctype = struct.unpack_from("<I4s", data, off)
        off += 8
        chunk = data[off : off + clen]
        off += clen
        if ctype == b"JSON":
            js = json.loads(chunk)
        else:
            buf = chunk
    return js, buf


def accessor(js, buf, index):
    acc = js["accessors"][index]
    bv = js["bufferViews"][acc["bufferView"]]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    dtype = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[acc["componentType"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    stride = bv.get("byteStride", ncomp * np.dtype(dtype).itemsize)
    count = acc["count"]
    raw = buf[start : start + stride * count]
    if stride == ncomp * np.dtype(dtype).itemsize:
        arr = np.frombuffer(raw, dtype=dtype, count=count * ncomp).reshape(count, ncomp).copy()
    else:
        arr = np.lib.stride_tricks.as_strided(
            np.frombuffer(raw, dtype=np.uint8),
            shape=(count, ncomp * np.dtype(dtype).itemsize),
            strides=(stride, 1),
        )
        arr = np.frombuffer(np.ascontiguousarray(arr).tobytes(), dtype=dtype).reshape(count, ncomp)
    return arr


def region_of(name, y, nz, ax):
    if name in ("Head", "head_end", "headfront", "neck"):
        return 0
    if name in ("LeftHand", "RightHand"):
        return 1
    if name in ("LeftFoot", "RightFoot", "LeftToeBase", "RightToeBase"):
        return 2
    if name in ("LeftShoulder", "RightShoulder") or (name in ("LeftArm", "RightArm") and y > 1.42):
        return 3
    if name in ("LeftArm", "RightArm") and 1.22 < y < 1.34:
        return 4
    if name in ("LeftUpLeg", "RightUpLeg") and 0.72 < y < 0.98 and nz > 0.25 and abs(ax) > 0.05:
        return 5
    return 6


TINT = {
    1: np.array([150, 154, 160], np.float32),
    2: np.array([48, 36, 28], np.float32),
    3: np.array([214, 168, 48], np.float32),
    4: np.array([198, 206, 214], np.float32),
    5: np.array([214, 176, 52], np.float32),
    6: np.array([28, 74, 176], np.float32),
}
ROUGH = {0: 150, 1: 170, 2: 120, 3: 150, 4: 90, 5: 145, 6: 175}


def main():
    js, buf = read_glb(GLB)
    prim = js["meshes"][0]["primitives"][0]
    attr = prim["attributes"]
    pos = accessor(js, buf, attr["POSITION"]).astype(np.float32)
    uv = accessor(js, buf, attr["TEXCOORD_0"]).astype(np.float32)
    joints = accessor(js, buf, attr["JOINTS_0"]).astype(np.int32)
    weights = accessor(js, buf, attr["WEIGHTS_0"]).astype(np.float32)
    idx = accessor(js, buf, prim["indices"]).reshape(-1).astype(np.int32)
    names = [js["nodes"][j]["name"] for j in js["skins"][0]["joints"]]

    subprocess.check_call(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", "/tmp/chars/camper.jpg", "-f", "rawvideo", "-pix_fmt", "rgb24", SRC_PPM.replace(".ppm", ".rgb")]
    )
    src = np.fromfile(SRC_PPM.replace(".ppm", ".rgb"), dtype=np.uint8).reshape(1024, 1024, 3)
    h = w = 1024
    tint = np.zeros((h, w, 3), np.float32)
    rough = np.full((h, w), 160, np.uint8)
    mask = np.zeros((h, w), np.uint8)
    # Face normals so cargo pockets only land on the front of the thigh.
    face_n = np.zeros((len(pos), 3), np.float32)
    tris = idx.reshape(-1, 3)
    nrm = np.cross(pos[tris[:, 1]] - pos[tris[:, 0]], pos[tris[:, 2]] - pos[tris[:, 0]])
    for k in range(3):
        np.add.at(face_n, tris[:, k], nrm)
    face_n /= np.linalg.norm(face_n, axis=1, keepdims=True) + 1e-8
    dom = np.argmax(weights, axis=1)
    for v in range(len(pos)):
        bone = names[int(joints[v, dom[v]])]
        reg = region_of(bone, float(pos[v, 1]), float(face_n[v, 2]), float(pos[v, 0]))
        x = int(np.clip(uv[v, 0], 0, 1) * (w - 1))
        y = int(np.clip(1 - uv[v, 1], 0, 1) * (h - 1))
        mask[y, x] = reg + 1
        rough[y, x] = ROUGH[reg]
        if reg in TINT:
            tint[y, x] = TINT[reg]
    known = mask > 0
    for _ in range(8):
        grow = known.copy()
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            grow |= np.roll(np.roll(known, dy, 0), dx, 1)
        fill = grow & ~known
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            src_m = np.roll(np.roll(mask, -dy, 0), -dx, 1)
            src_t = np.roll(np.roll(tint, -dy, 0), -dx, 1)
            src_r = np.roll(np.roll(rough, -dy, 0), -dx, 1)
            take = fill & (src_m > 0)
            mask[take] = src_m[take]
            tint[take] = src_t[take]
            rough[take] = src_r[take]
            fill &= ~take
        known = mask > 0
    lum = src.astype(np.float32)
    l = (0.2 * lum[:, :, 0] + 0.65 * lum[:, :, 1] + 0.15 * lum[:, :, 2]) / 255
    shade = np.clip(0.42 + l * 0.95, 0, 1.35)[:, :, None]
    cloth = mask > 1
    out = src.astype(np.float32)
    out[cloth] = np.clip(tint[cloth] * shade[cloth], 0, 255)
    # keep head/skin (mask == 1) and untouched islands
    rgb = out.astype(np.uint8)
    rgb.tofile("/tmp/worker-albedo.rgb")
    rough.tofile("/tmp/worker-rough.rgb")
    subprocess.check_call(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "1024x1024", "-i", "/tmp/worker-albedo.rgb", "-q:v", "3", "public/models/worker-albedo.jpg"]
    )
    subprocess.check_call(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "gray", "-s", "1024x1024", "-i", "/tmp/worker-rough.rgb", "-q:v", "5", "public/models/worker-rough.jpg"]
    )
    print("painted", int(cloth.sum()), "cloth texels")


if __name__ == "__main__":
    main()
