#!/usr/bin/env python3
"""Minimal SoundFont 2 sampler in numpy (no compiler / fluidsynth needed).

    sf = SF2(path)
    sf.note(bank, program, key, vel, dur_s) -> float32 stereo array (N, 2) at 44100 Hz (includes release tail)

Supports: preset/instrument zones with key+velocity ranges, global zones, root key override,
coarse/fine tune, sample loops (modes 1/3), volume envelope (delay/attack/hold/decay/sustain/release),
initial attenuation, pan.  Ignores modulators, filters, LFOs, chorus/reverb sends.
"""
import struct
import numpy as np

SR = 44100
GEN_NAMES = {0: "startAddrsOffset", 1: "endAddrsOffset", 2: "startloopAddrsOffset", 3: "endloopAddrsOffset",
             4: "startAddrsCoarseOffset", 12: "endAddrsCoarseOffset", 45: "startloopAddrsCoarseOffset",
             50: "endloopAddrsCoarseOffset", 17: "pan", 33: "delayVolEnv", 34: "attackVolEnv", 35: "holdVolEnv",
             36: "decayVolEnv", 37: "sustainVolEnv", 38: "releaseVolEnv", 41: "instrument", 43: "keyRange",
             44: "velRange", 48: "initialAttenuation", 51: "coarseTune", 52: "fineTune", 53: "sampleID",
             54: "sampleModes", 56: "scaleTuning", 58: "overridingRootKey"}
DEFAULTS = {"delayVolEnv": -12000, "attackVolEnv": -12000, "holdVolEnv": -12000, "decayVolEnv": -12000,
            "sustainVolEnv": 0, "releaseVolEnv": -12000, "initialAttenuation": 0, "pan": 0, "coarseTune": 0,
            "fineTune": 0, "sampleModes": 0, "overridingRootKey": -1, "scaleTuning": 100,
            "startAddrsOffset": 0, "endAddrsOffset": 0, "startloopAddrsOffset": 0, "endloopAddrsOffset": 0,
            "startAddrsCoarseOffset": 0, "endAddrsCoarseOffset": 0, "startloopAddrsCoarseOffset": 0,
            "endloopAddrsCoarseOffset": 0}
ADDITIVE = {"pan", "delayVolEnv", "attackVolEnv", "holdVolEnv", "decayVolEnv", "sustainVolEnv", "releaseVolEnv",
            "initialAttenuation", "coarseTune", "fineTune"}


def _chunks(buf, off, end):
    while off < end:
        cid, size = struct.unpack_from("<4sI", buf, off)
        yield cid, off + 8, size
        off += 8 + size + (size & 1)


def tc2s(tc):
    return 0.0 if tc <= -12000 else 2.0 ** (tc / 1200.0)


class SF2:
    def __init__(self, path):
        buf = open(path, "rb").read()
        assert buf[:4] == b"RIFF" and buf[8:12] == b"sfbk"
        pd = {}
        for cid, o, s in _chunks(buf, 12, len(buf)):
            if cid != b"LIST":
                continue
            kind = buf[o:o + 4]
            for sid, so, ss in _chunks(buf, o + 4, o + s):
                if kind == b"sdta" and sid == b"smpl":
                    self.smpl = np.frombuffer(buf, "<i2", ss // 2, so).astype(np.float32) / 32768.0
                elif kind == b"pdta":
                    pd[sid] = (so, ss)

        def recs(name, fmt):
            so, ss = pd[name]
            n = struct.calcsize(fmt)
            return [struct.unpack_from(fmt, buf, so + i * n) for i in range(ss // n)]

        phdr = recs(b"phdr", "<20sHHHIII")
        pbag = recs(b"pbag", "<HH")
        pgen = recs(b"pgen", "<HH")
        inst = recs(b"inst", "<20sH")
        ibag = recs(b"ibag", "<HH")
        igen = recs(b"igen", "<HH")
        self.shdr = recs(b"shdr", "<20sIIIIIBbHH")

        def gens(genlist, a, b):
            d = {}
            for oper, amt in genlist[a:b]:
                name = GEN_NAMES.get(oper)
                if name is None:
                    continue
                if name in ("keyRange", "velRange"):
                    d[name] = (amt & 0xFF, amt >> 8)
                elif name in ("instrument", "sampleID", "sampleModes"):
                    d[name] = amt
                else:
                    d[name] = amt - 65536 if amt >= 32768 else amt
            return d

        def zones(bags, genlist, a, b, term):
            zs, glob = [], {}
            for i in range(a, b):
                g = gens(genlist, bags[i][0], bags[i + 1][0])
                if term in g:
                    zs.append(g)
                elif i == a:
                    glob = g
            return glob, zs

        self.inst = []
        for i in range(len(inst) - 1):
            self.inst.append(zones(ibag, igen, inst[i][1], inst[i + 1][1], "sampleID"))
        self.presets = {}
        for i in range(len(phdr) - 1):
            name, prog, bank, bag = phdr[i][0], phdr[i][1], phdr[i][2], phdr[i][3]
            self.presets[(bank, prog)] = (name.split(b"\0")[0].decode("latin1"),
                                          zones(pbag, pgen, bag, phdr[i + 1][3], "instrument"))

    def name(self, bank, prog):
        return self.presets[(bank, prog)][0]

    def _regions(self, bank, prog, key, vel):
        _, (pglob, pzones) = self.presets[(bank, prog)]
        inr = lambda g, k, v: g.get("keyRange", (0, 127))[0] <= k <= g.get("keyRange", (0, 127))[1] and \
            g.get("velRange", (0, 127))[0] <= v <= g.get("velRange", (0, 127))[1]
        for pz in pzones:
            pg = {**pglob, **pz}
            if not inr(pg, key, vel):
                continue
            iglob, izones = self.inst[pz["instrument"]]
            for iz in izones:
                g = {**DEFAULTS, **iglob, **iz}
                if not inr(g, key, vel):
                    continue
                for k, v in pg.items():          # preset generators are offsets
                    if k in ADDITIVE:
                        g[k] = g[k] + v
                yield g

    def note(self, bank, prog, key, vel=100, dur=0.5, gain=1.0):
        out = None
        for g in self._regions(bank, prog, key, vel):
            _, start, end, ls, le, rate, orig, corr, _, _ = self.shdr[g["sampleID"]]
            start += g["startAddrsOffset"] + 32768 * g["startAddrsCoarseOffset"]
            end += g["endAddrsOffset"] + 32768 * g["endAddrsCoarseOffset"]
            ls += g["startloopAddrsOffset"] + 32768 * g["startloopAddrsCoarseOffset"]
            le += g["endloopAddrsOffset"] + 32768 * g["endloopAddrsCoarseOffset"]
            root = g["overridingRootKey"] if g["overridingRootKey"] >= 0 else orig
            cents = (key - root) * g["scaleTuning"] + g["coarseTune"] * 100 + g["fineTune"] + corr
            step = 2.0 ** (cents / 1200.0) * rate / SR
            rel = min(tc2s(g["releaseVolEnv"]), 3.0)
            n = int((dur + rel) * SR)
            pos = np.arange(n, dtype=np.float64) * step
            loop = g["sampleModes"] in (1, 3) and le - ls > 4
            if loop:
                L0, L = ls - start, le - ls
                over = pos >= L0 + L
                pos[over] = L0 + np.mod(pos[over] - L0, L)
            else:
                pos = pos[pos < end - start - 1]
                n = len(pos)
                if n == 0:
                    continue
            i0 = pos.astype(np.int64)
            fr = (pos - i0).astype(np.float32)
            s = self.smpl[start + i0] * (1 - fr) + self.smpl[start + i0 + 1] * fr
            # volume envelope
            t = np.arange(n) / SR
            d, a, h = tc2s(g["delayVolEnv"]), tc2s(g["attackVolEnv"]), tc2s(g["holdVolEnv"])
            dc = tc2s(g["decayVolEnv"])
            sus = 10 ** (-max(0, min(1440, g["sustainVolEnv"])) / 200.0)
            env = np.ones(n, np.float32)
            env[t < d] = 0
            m = (t >= d) & (t < d + a)
            env[m] = (t[m] - d) / max(a, 1e-4)
            m = t >= d + a + h
            if dc > 0:
                td = t[m] - d - a - h
                env[m] = sus + (1 - sus) * np.exp(-td * 5.0 / dc)   # exponential towards sustain (in dB-ish)
            else:
                env[m] = sus
            m = t >= dur
            if m.any():
                lvl = env[m][0]
                env[m] = lvl * np.exp(-(t[m] - dur) * 5.0 / max(rel, 0.02))
            att = 10 ** (-(g["initialAttenuation"] * 0.4) / 200.0)      # 0.4: common SF2 attenuation scaling
            s = s * env * att * (vel / 127.0) ** 2 * gain
            pan = max(-500, min(500, g["pan"])) / 500.0
            st = np.stack([s * np.sqrt((1 - pan) / 2), s * np.sqrt((1 + pan) / 2)], 1)
            if out is None or len(st) > len(out):
                st, out = (out, st) if out is not None else (None, st)
            if st is not None:
                out[:len(st)] += st
        return out if out is not None else np.zeros((1, 2), np.float32)


if __name__ == "__main__":
    import sys
    sf = SF2(sys.argv[1])
    for (b, p), (nm, _) in sorted(sf.presets.items()):
        if b == 0:
            print(p, nm)
