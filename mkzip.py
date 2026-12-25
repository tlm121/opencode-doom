import os, sys, struct, zlib
from zopfli import gzip as zg

FILES = [
    ("tui.tsx", 0o100644),
    ("install.sh", 0o100755),
    ("install.ps1", 0o100644),
    ("README.md", 0o100644),
]

def build_zip(out_path, entries, iterations=15):
    out = bytearray()
    cd = bytearray()
    dosdate = ((2026 - 1980) << 9) | (12 << 5) | 25
    for name, data, mode in entries:
        comp = zg.compress(data, numiterations=iterations)[10:-8]
        crc = zlib.crc32(data) & 0xffffffff
        nb = name.encode()
        off = len(out)
        out += struct.pack("<IHHHHHIIIHH", 0x04034b50, 20, 0x0800, 8, 0, dosdate, crc, len(comp), len(data), len(nb), 0) + nb + comp
        cd += struct.pack("<IHHHHHHIIIHHHHHII", 0x02014b50, (3 << 8) | 20, 20, 0x0800, 8, 0, dosdate, crc, len(comp), len(data), len(nb), 0, 0, 0, 0, mode << 16, off) + nb
    cd_off = len(out)
    out += cd
    out += struct.pack("<IHHHHIIH", 0x06054b50, 0, 0, len(entries), len(entries), len(cd), cd_off, 0)
    with open(out_path, "wb") as f:
        f.write(out)
    return len(out)

if __name__ == "__main__":
    root = os.path.dirname(os.path.abspath(__file__))
    dist = sys.argv[1] if len(sys.argv) > 1 else os.path.join(root, "dist")
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, "opencode-doom.zip")
    entries = []
    for name, mode in FILES:
        data = open(os.path.join(dist, name), "rb").read()
        entries.append((name, data, mode))
        print(f"{name:14s} raw={len(data):6d}")
    size = build_zip(out, entries)
    print(f"ZIP {out} {size} bytes (limit 10240, margin {10240 - size}); extracted {sum(len(e[1]) for e in entries)} bytes")
