"""Junta geometria e luz assada no arquivo que o site carrega depois da página.

Uso: python empacota.py pasta-de-trabalho ../3d [altura final do atlas = 1024]

cena.js guarda tudo em base64: funciona até com o index.html aberto direto do disco, e o gzip do servidor
desconta quase todo o peso extra. A geometria (gzip): u32 com o tamanho do JSON, o JSON e, para cada malha, colunas de bytes já em diferenças
(posição, normal, cor, uv, fluxo, índices). Diferença entre vizinhos é quase sempre pequena, e o gzip gosta disso.
"""
import base64
import gzip
import io
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image

def octaedro(n):
    n = n / np.abs(n).sum(1, keepdims=True)
    xy = n[:, :2]
    dobra = (1 - np.abs(xy[:, ::-1])) * np.where(xy >= 0, 1, -1)
    return np.round(np.where(n[:, 2:] >= 0, xy, dobra) * 127).astype("i1")


def colunas(a):
    """Diferença com a linha anterior, em zigue-zague, um plano para cada byte."""
    a = a.astype("i4")
    bits = 8 * a_bytes(a)
    d = np.diff(a, axis=0, prepend=np.zeros((1, a.shape[1]), "i4"))
    d = ((d + (1 << (bits - 1))) % (1 << bits)) - (1 << (bits - 1))
    z = ((d << 1) ^ (d >> 31)) & ((1 << bits) - 1)
    return b"".join((z[:, c] >> (8 * b) & 255).astype("u1").tobytes() for c in range(a.shape[1]) for b in range(bits // 8))


def a_bytes(a):
    return colunas.largura


def grava(partes, a, largura):
    colunas.largura = largura
    partes.append(colunas(a))


def indices(idx):
    """Distância até o próximo vértice novo: 0 quer dizer "vértice novo"."""
    alto, saida = 0, np.empty(len(idx), "u2")
    for i, v in enumerate(idx.tolist()):
        saida[i] = alto - v
        alto += v == alto
    return (saida & 255).astype("u1").tobytes() + (saida >> 8).astype("u1").tobytes()


def main(pasta, destino, alt=1024):
    pasta, destino, alt = Path(pasta), Path(destino), int(alt)
    destino.mkdir(parents=True, exist_ok=True)
    info = json.loads((pasta / "geometria.json").read_text())
    mapas = {n: np.load(pasta / f"{n}.npy") for n in ("luz", "ambiente", "leds")}
    teto, arquivos = {}, {}
    # debaixo do headset a manta usa um remendo mais fino; o mapa grosso recebe a mesma luz para a emenda não aparecer
    (hx, hy, hw, hh), (hu, hv, hp) = info["chao"]["headset"]
    (mx, my, _, _), (mu, mv, mp) = info["chao"]["manta"]
    esc = mapas["luz"].shape[0] / 2048
    xs, ys = np.arange(hx, hx + hw, .5 / (mp * esc)), np.arange(hy, hy + hh, .5 / (mp * esc))
    para = np.ix_(((mv + (ys - my) * mp) * esc).astype(int), ((mu + (xs - mx) * mp) * esc).astype(int))
    de = np.ix_(((hv + (ys - hy) * hp) * esc).astype(int), ((hu + (xs - hx) * hp) * esc).astype(int))
    for a in mapas.values():
        a[para] = a[de]
    for n, a in mapas.items():
        k = a.shape[0] // alt
        a = np.maximum(a, 0).reshape(alt, k, a.shape[1] // k, k, 3).mean((1, 3))
        teto[n] = round(float(np.percentile(a, 99.8 if n == "leds" else 99.95)), 3)
        im = Image.fromarray((np.sqrt(np.clip(a / teto[n], 0, 1)) * 255 + .5).astype("u1"))  # linha 0 = v 0, como o WebGL lê
        f = io.BytesIO()
        im.save(f, "WEBP", quality=86, method=6)
        arquivos[n] = f.getvalue()

    # o chão de cada peça sozinha: a página desconta a luz que haveria ali sem a peça, e sobra só a sombra
    solos = {}
    for z in info["livre"]:
        (x, y, w, h), (u, v, px) = info["chao"][z]
        solos[z] = [round(q, 1) for q in (x, x + w, y, y + h)]
        i, j = (slice(int((q + .5 * px) * esc), int((q + (t - .5) * px) * esc)) for q, t in ((v, h), (u, w)))
        Y, X = np.meshgrid(*(np.linspace(-t / 2 + .5, t / 2 - .5, a) for t, a in zip((h, w), mapas["luz"][i, j].shape)), indexing="ij")
        livre = sum(c * t for c, t in zip(info["livre"][z], (1, X, Y, X * X, X * Y, Y * Y)))
        n = int(px * esc)
        sobra = np.median((mapas["luz"][i, j].mean(2) / livre)[-n:, :n])  # no canto de onde vem a luz a peça não faz sombra
        assert abs(sobra - 1) < .05, (z, sobra)

    dados, pos, partes, malhas, tris = (pasta / "geometria.bin").read_bytes(), 0, [], [], 0
    for m in info["malhas"]:
        v = np.frombuffer(dados, "<f4", m["v"] * 15, pos).reshape(-1, 15); pos += v.nbytes
        idx = np.frombuffer(dados, "<u4", m["i"], pos); pos += idx.nbytes
        assert m["v"] < 65536, m
        p, n, cor, brilho, metal, uv, fl = v[:, :3], v[:, 3:6], v[:, 6:9], v[:, 9], v[:, 10], v[:, 11:13], v[:, 13:15]
        passo = max(.001, float(np.abs(p).max()) / 32700)
        s = np.where(cor <= .0031308, cor * 12.92, 1.055 * np.clip(cor, 0, 1) ** (1 / 2.4) - .055)
        acab = np.round(brilho * 99) + metal * 100  # acabamento num byte: 0 a 99 plástico, 100 a 199 metal, 200 a 255 legenda que acende
        tem_fluxo = bool(np.ptp(fl, axis=0).any()) and bool(m["no"])
        inicio = sum(map(len, partes))
        grava(partes, np.round(p / passo), 2)
        grava(partes, octaedro(n), 1)
        grava(partes, np.concatenate([np.round(np.clip(s, 0, 1) * 255), acab[:, None]], 1), 1)
        grava(partes, np.round(np.clip(uv, 0, 1) * 65535), 2)
        if tem_fluxo:
            grava(partes, np.round(fl * 1000), 2)
        partes.append(indices(idx))
        malhas.append(dict(z=m["zona"], n=m["no"], m=m["m"], v=m["v"], i=m["i"], p=round(passo, 7), f=int(tem_fluxo), o=inicio))
        tris += m["i"] // 3
    cab = json.dumps(dict(malhas=malhas, teto=teto, livre=info["livre"], solos=solos), separators=(",", ":")).encode()
    cab += b" " * (-len(cab) % 4)
    bruto = struct.pack("<I", len(cab)) + cab + b"".join(partes)
    arquivos["malhas"] = gzip.compress(bruto, 9, mtime=0)
    js = "/* Gerado por modelo/empacota.py */\nwindow.CENA_DADOS={" + ",".join(f'{n}:"{base64.b64encode(b).decode()}"' for n, b in arquivos.items()) + "};\n"
    (destino / "cena.js").write_text(js)
    print(f"{len(malhas)} malhas, {sum(m['v'] for m in malhas)} vértices, {tris} triângulos, {len(bruto) / 1e6:.2f} MB antes do gzip")
    print(", ".join(f"{n} {len(b) / 1024:.0f} KB" for n, b in arquivos.items()), f"| cena.js com gzip: {len(gzip.compress(js.encode())) / 1024:.0f} KB")
    print("teto", teto)


if __name__ == "__main__":
    main(*sys.argv[1:])
