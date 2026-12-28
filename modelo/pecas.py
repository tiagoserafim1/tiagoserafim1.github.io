"""Peças 3D do teclado gigante, modeladas por código no Blender.

Medidas: 1 unidade = 1 cm na escala da cena. Frente = -y, cima = z. A chapa por baixo das teclas fica em z = 0.
Cada função monta uma peça na origem e devolve nada: os objetos ficam em PECAS,
com a zona (seção do site) e, se a peça se mexe ou acende na página, o nome do nó.
"""
import re
from math import atan2, cos, degrees, pi, radians, sin
from pathlib import Path
from random import Random

import bmesh
import bpy
from fontTools.pens.recordingPen import RecordingPen
from fontTools.svgLib.path import parse_path
from mathutils import Matrix, Vector

AQUI = Path(__file__).parent

# nome: (cor, brilho 0 a 1, acabamento: 0 plástico, 1 metal, 2 legenda que acende por dentro no escuro)
MATERIAIS = {
    "caixa": ("#dce2e6", .45, 0), "chapa": ("#26313f", .25, 0), "difusor": ("#3a4655", .1, 0),
    "keycap": ("#e4e9ec", .35, 0), "keycap_cinza": ("#b7c3ce", .35, 0), "keycap_azul": ("#2b6cb8", .4, 0), "keycap_nome": ("#1f3454", .45, 0),
    "legenda": ("#8794a1", .1, 2), "legenda_escura": ("#2b3846", .1, 2), "legenda_clara": ("#f4f7f9", .1, 2),
    "tinta": ("#1d2733", .1, 0), "ouro": ("#e2a53c", .8, 1),
    "aco": ("#b4bac1", .65, 1), "aco_escuro": ("#6d747c", .6, 1),
    "furo": ("#0d0f12", 0, 0), "manta": ("#28659f", .35, 0),
    "corpo": ("#d3d8d8", .35, 0), "lateral": ("#243a5a", .5, 0), "painel": ("#2a2f36", .35, 0),
    "tecla": ("#434a53", .4, 0), "tecla_tinta": ("#eef2f3", .1, 0),
    "vermelho": ("#d23b2e", .5, 0), "amarelo": ("#eeb11e", .5, 0), "verde": ("#2f9a57", .5, 0),
    "azul": ("#2563c9", .5, 0), "branco": ("#eceeea", .4, 0), "laranja": ("#ee6c1c", .45, 0),
    "papel": ("#f6f5f0", .03, 0),
    "barro": ("#c8683f", .06, 0), "barro_claro": ("#d57a50", .06, 0), "terra": ("#6b4a33", .02, 0),
    "folha": ("#4d9a3f", .35, 0), "caule": ("#7fae55", .25, 0),
    "mangueira": ("#dbe8ec", .7, 0), "vidro": ("#dfeaf0", .95, 0), "agua": ("#3f9bd6", .9, 0),
    "tela": ("#0f2450", .6, 0), "vidro_preto": ("#06080b", .8, 0), "led": ("#f2f2ee", .8, 0),
    "espuma": ("#2b2f36", .02, 0), "almofada": ("#33383f", .15, 0), "arco": ("#d3d8d8", .4, 0),
    "tecido": ("#22314a", .05, 0), "borla": ("#e0a32e", .15, 0),
    "cisco": ("#1ba0d7", .1, 2), "fiap": ("#ed145b", .1, 2), "bradesco": ("#cc092f", .1, 2),
    "solo": ("#e8ecef", 0, 0),
}

PECAS = []
_zona = [None, Matrix()]
_fonte = []
azar = Random(7)


def zona(nome, matriz=None):
    """Tudo que for criado a partir daqui pertence a esta zona e nasce nesta posição."""
    _zona[:] = [nome, matriz or Matrix()]


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, e=1):
    """Matriz de posição + giro em graus (ordem x, y, z) + escala."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(radians(rz), 4, "Z")
    m = m @ Matrix.Rotation(radians(ry), 4, "Y") @ Matrix.Rotation(radians(rx), 4, "X")
    return m @ Matrix.Diagonal((*((e,) * 3 if isinstance(e, (int, float)) else e), 1))


# x local vira y, y local vira z: desenha perfis de lado
PERFIL = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def srgb(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


def cria(bm, mat, m=None, no=None, pivo=None, quina=42, cor=None, apoio=-1):
    """Transforma o bmesh em objeto, com normais pesadas pela área (o chanfro parece macio).

    `no` nomeia uma peça que se mexe. `pivo` é o ponto em que ela gira, ou a matriz em que já nasce.
    `apoio` é o número da tecla em que o desenho está impresso: ele usa a luz dela.
    """
    if m is not None:
        bm.transform(m)
        if m.determinant() < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
    if pivo is None:
        pivo = Matrix()
    elif not isinstance(pivo, Matrix):
        pivo = Matrix.Translation(pivo)
        bm.transform(pivo.inverted())
    me = bpy.data.meshes.new(no or mat)
    bm.to_mesh(me)
    bm.free()
    me.shade_smooth()
    me.set_sharp_from_angle(angle=radians(quina))
    base = srgb(MATERIAIS[mat][0])
    camada = me.color_attributes.new("cor", "FLOAT_COLOR", "CORNER")
    for i, laco in enumerate(me.loops):
        v = me.vertices[laco.vertex_index].co
        camada.data[i].color = (*(cor(v, base) if cor else base), 1)
    ob = bpy.data.objects.new(no or mat, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.matrix_world = _zona[1] @ pivo
    peso = ob.modifiers.new("peso", "WEIGHTED_NORMAL")
    peso.keep_sharp = True
    ob["mat"], ob["zona"], ob["no"], ob["apoio"] = mat, _zona[0], no or "", apoio
    PECAS.append(ob)
    return ob


def caixa(tam, mat, m=None, ch=.05, seg=2, **k):
    """Bloco com a base em z = 0, centrado em x e y."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Translation((0, 0, tam[2] / 2)) @ Matrix.Diagonal((*tam, 1)))
    if ch:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(ch, min(tam) * .45), segments=seg, profile=.5, affect="EDGES")
    return cria(bm, mat, m, **k)


def arredonda(w, h, r, n=5):
    """Contorno de um retângulo com cantos redondos, no plano xy."""
    r = min(r, w / 2, h / 2)
    return [(sx * (w / 2 - r) + r * cos(a), sy * (h / 2 - r) + r * sin(a))
            for q, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1)))
            for a in (pi / 2 * (q + i / n) for i in range(n + 1))]


def prisma(pontos, alt, mat, m=None, ch=.05, seg=2, **k):
    """Contorno fechado extrudado em z, com as bordas de cima e de baixo chanfradas."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for x, y in pontos]
    f = bm.faces.new(vs)
    topo = [v for v in bmesh.ops.extrude_face_region(bm, geom=[f])["geom"] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, alt), verts=topo)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if ch:
        bordas = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=bordas, offset=min(ch, alt * .45), segments=seg, profile=.5, affect="EDGES")
    return cria(bm, mat, m, **k)


def moldura(fora, dentro, alt, mat, m=None, ch=.04, **k):
    """Anel entre dois contornos com o mesmo número de pontos."""
    bm = bmesh.new()
    n = len(fora)
    aneis = [[bm.verts.new((x, y, z)) for x, y in c] for c, z in
             ((fora, 0), (fora, alt - ch), ([(a + (c - a) * .12, b + (d - b) * .12) for (a, b), (c, d) in zip(fora, dentro)], alt),
              ([(c + (a - c) * .12, d + (b - d) * .12) for (a, b), (c, d) in zip(fora, dentro)], alt), (dentro, alt - ch), (dentro, 0))]
    for a, b in zip(aneis, aneis[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return cria(bm, mat, m, **k)


def torno(perfil, mat, m=None, n=32, quina=42, fecha=True, **k):
    """Gira um perfil [(raio, z), ...] em torno de z."""
    bm = bmesh.new()
    aneis = []
    for r, z in perfil:
        aneis.append([bm.verts.new((0, 0, z))] if r < 1e-6 else
                     [bm.verts.new((r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z)) for i in range(n)])
    for a, b in zip(aneis, aneis[1:]):
        for i in range(n):
            j = (i + 1) % n
            vs = [a[i % len(a)], a[j % len(a)], b[j % len(b)], b[i % len(b)]]
            vs = [v for q, v in enumerate(vs) if v not in vs[:q]]
            if len(vs) > 2:
                bm.faces.new(vs)
    if fecha:
        for anel, inverte in ((aneis[0], True), (aneis[-1], False)):
            if len(anel) > 2:
                bm.faces.new(anel[::-1] if inverte else anel)
    return cria(bm, mat, m, quina=quina, **k)


def cilindro(r, h, mat, m=None, n=24, ch=.04, **k):
    ch = min(ch, r * .5, h * .45)
    c = ch * .3
    return torno([(r - ch, 0), (r - c, c), (r, ch), (r, h - ch), (r - c, h - c), (r - ch, h)], mat, m, n, **k)


def curva(pontos, n=8):
    """Passa uma curva suave (Catmull-Rom) pelos pontos."""
    p = [Vector(q) for q in pontos]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    saida = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for j in range(n):
            t = j / n
            saida.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return [*saida, p[-2]]


def macio(perfil, n=4):
    """Perfil do torno sem quinas: a silhueta sai redonda de perto."""
    return [(max(0, p.x), p.z) for p in curva([(r, 0, z) for r, z in perfil], n)]


def tubo(pontos, r, mat, m=None, n=7, suave=8, secao=None, tampa=True, **k):
    """Fio ou mangueira. `secao` troca o círculo por outro contorno (x = lado, y = cima)."""
    eixo = curva(pontos, suave) if suave else [Vector(q) for q in pontos]
    corte = secao or [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n)) for i in range(n)]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("fluxo")
    tang = [(eixo[min(i + 1, len(eixo) - 1)] - eixo[max(i - 1, 0)]).normalized() for i in range(len(eixo))]
    cima = Vector((0, 0, 1)) if abs(tang[0].z) < .9 else Vector((0, 1, 0))
    aneis, dist, total = [], [0], 0
    for i, (p, t) in enumerate(zip(eixo, tang)):
        cima = (cima - t * cima.dot(t)).normalized()
        lado = t.cross(cima)
        aneis.append([bm.verts.new(p + lado * x + cima * y) for x, y in corte])
        if i:
            total += (p - eixo[i - 1]).length
            dist.append(total)
    q = len(corte)
    for i, (a, b) in enumerate(zip(aneis, aneis[1:])):
        for j in range(q):
            f = bm.faces.new((a[j], b[j], b[(j + 1) % q], a[(j + 1) % q]))
            for laco, v in zip(f.loops, (dist[i], dist[i + 1], dist[i + 1], dist[i])):
                laco[uv].uv = (v / total, 0)
    if tampa:
        bm.faces.new(aneis[0])
        bm.faces.new(aneis[-1][::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return cria(bm, mat, m, **k)


def achata(contornos, alt=0, ch=0, engrossa=0, detalhe=1, curva=None):
    """Desenho plano (letras ou contornos fechados) transformado em malha, com os furos no lugar."""
    c = curva or bpy.data.curves.new("d", "CURVE")
    if not curva:
        c.dimensions = "2D"
        for pontos in contornos:
            s = c.splines.new("POLY")
            s.points.add(len(pontos) - 1)
            s.points.foreach_set("co", [v for x, y in pontos for v in (x, y, 0, 1)])
            s.use_cyclic_u = True
    c.extrude, c.bevel_depth, c.offset, c.resolution_u = max(0, alt / 2 - ch), ch, engrossa, detalhe
    c.bevel_resolution = 1
    c.fill_mode = "FRONT" if alt < .02 else "BOTH"
    ob = bpy.data.objects.new("d", c)
    me = ob.to_mesh()
    bm = bmesh.new()
    bm.from_mesh(me)
    ob.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return bm


def imprime(bm, mat, m=None, em=(0, 0), sobre=None, alt=0, **k):
    """Leva o desenho até `em`. Em cima de uma tecla (`sobre`), ele acompanha a curva do topo."""
    for v in bm.verts:
        v.co.x, v.co.y = v.co.x + em[0], v.co.y + em[1]
        v.co.z += alt / 2 + (sobre(v.co.x, v.co.y) + .012 if sobre else 0)
    return cria(bm, mat, m, quina=50, apoio=sobre.peca if sobre else -1, **k)


def texto(s, tam, mat, m=None, alt=.012, ch=0, engrossa=0, ancora="CENTER", detalhe=1, em=(0, 0), sobre=None, **k):
    """Letra gravada, com a mesma fonte dos títulos do site. `tam` é a altura das maiúsculas."""
    if not _fonte:
        _fonte.append(bpy.data.fonts.load(str(AQUI / "serigrafia.ttf")))
    c = bpy.data.curves.new("t", "FONT")
    c.font, c.body, c.size, c.align_x, c.align_y = _fonte[0], s, tam / .7, ancora, "CENTER"
    return imprime(achata(None, alt, ch, engrossa, detalhe, c), mat, m, em, sobre, alt, **k)


def marca(nome, larg, mat, m=None, em=(0, 0), sobre=None, **k):
    """Logo de uma instituição, lida do SVG da pasta marcas."""
    svg = (AQUI / f"marcas/{nome}.svg").read_text()
    caneta = RecordingPen()
    parse_path(re.search(r' d="([^"]+)"', svg)[1], caneta)
    contornos, p = [], None
    for passo, q in caneta.value:
        if passo == "moveTo":
            contornos.append([q[0]])
        elif passo == "lineTo":
            contornos[-1].append(q[0])
        elif passo == "curveTo":
            a, b, c = q
            for i in range(1, 6):
                t, u = i / 5, 1 - i / 5
                contornos[-1].append(tuple(u ** 3 * p[j] + 3 * u * u * t * a[j] + 3 * u * t * t * b[j] + t ** 3 * c[j] for j in (0, 1)))
        elif passo == "qCurveTo":
            raise ValueError("curva quadrática não prevista em " + nome)
        p = q[-1] if q else p
    x0, y0, w, h = map(float, re.search(r'viewBox="([^"]+)"', svg)[1].split())
    e = larg / w
    limpos = []
    for c in contornos:
        c = [((x - x0 - w / 2) * e, (y0 + h / 2 - y) * e) for x, y in c]
        c = [v for i, v in enumerate(c) if (Vector(v) - Vector(c[i - 1])).length > 1e-4]
        if len(c) > 2:
            limpos.append(c)
    return imprime(achata(limpos), mat, m, em, sobre, **k)


def folha_plana(w, h, mat, m=None, no=None, div=(1, 1), **k):
    """Retângulo no plano xy com uv de 0 a 1: telas, papel, etiquetas."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("fluxo")
    nx, ny = div
    g = [[bm.verts.new((w * (i / nx - .5), h * (j / ny - .5), 0)) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
            for laco, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                laco[uv].uv = (a / nx, b / ny)
    return cria(bm, mat, m, no=no, **k)


# ---------------------------------------------------------------- teclas

U = 4.25  # espaço de uma tecla comum, contando o vão
VAO = .6
ALT = 1.4  # altura das teclas
ESP = 1.7  # da manta até a chapa
CAMPO = (-17, 14.9, 34, 7.4 * U)  # canto de trás à esquerda, largura e profundidade do bloco de teclas


def vaga(c, l, w=1, d=1):
    """Centro de uma tecla: coluna e linha (de trás para a frente), largura e profundidade, em teclas."""
    return CAMPO[0] + (c + w / 2) * U, CAMPO[1] - (l + d / 2) * U


def bloco(w, d):
    x, y = (w * U - VAO) / 2, (d * U - VAO) / 2
    return [(-x, -y), (x, -y), (x, y), (-x, y)]


def cantos(pol, r, folga=0, n=5):
    """Contorno de um polígono de ângulos retos, encolhido de `folga` e com os cantos redondos."""
    p, saida = [Vector(q) for q in pol], []
    for a, b, c in zip([p[-1], *p[:-1]], p, [*p[1:], p[0]]):
        d1, d2 = (b - a).normalized(), (c - b).normalized()
        v = b + (Vector((-d1.y, d1.x)) + Vector((-d2.y, d2.x))) * folga
        centro = v + (d2 - d1) * r
        saida += [centro - d2 * (r * cos(t)) + d1 * (r * sin(t)) for t in (pi / 2 * i / n for i in range(n + 1))]
    return saida


def tecla(pol, mat, m=None, concha=.12, h=ALT, **k):
    """Tecla de teclado sobre o contorno `pol`: lados inclinados, borda macia e topo um pouco fundo.

    Devolve a altura do topo em cada ponto, para o que for impresso acompanhar.
    """
    bm = bmesh.new()
    aneis = [[bm.verts.new((*q, z)) for q in cantos(pol, r, f)]
             for f, z, r in ((0, 0, .3), (.02, .3, .32), (.2, h * .68, .5), (.28, h - .16, .6), (.34, h - .05, .66), (.46, h, .66))]
    x, y = max(q[0] for q in pol) - .46, max(q[1] for q in pol) - .46
    funda = len(pol) == 4 and concha

    def topo(a, b):
        return h - concha * (1 - min(1, max(abs(a) / x, abs(b) / y)) ** 2) if funda else h
    if funda:
        for t in (.8, .5, .2):
            aneis.append([bm.verts.new((v.co.x * t, v.co.y * t, topo(v.co.x * t, v.co.y * t))) for v in aneis[5]])
    for a, b in zip(aneis, aneis[1:]):
        for i in range(len(a)):
            bm.faces.new((a[i], a[(i + 1) % len(a)], b[(i + 1) % len(a)], b[i]))
    bm.faces.new(aneis[-1])
    cria(bm, mat, m, **k)["tecla"] = True
    topo.peca = len(PECAS) - 1
    return topo


def fresta(pol, m, no):
    """Faixa de luz em volta do pé da tecla, inclinada para fora: ilumina o chão e as vizinhas."""
    bm = bmesh.new()
    fora, dentro = ([bm.verts.new((*q, z)) for q in cantos(pol, r, f, 4)] for r, f, z in ((.32, -.27, .02), (.1, -.05, .3)))
    for i in range(len(fora)):
        j = (i + 1) % len(fora)
        bm.faces.new((fora[i], fora[j], dentro[j], dentro[i]))
    cria(bm, "difusor", m, no="luz_" + no)


# tecla larga em que cada peça fica de pé: coluna, linha, largura e profundidade
BASES = {"banco": (1, 0, 2, 2), "irrigacao": (5, 0, 3, 2), "monitor": (5, 2, 3, 2), "formatura": (0, 2, 2, 2)}
# chão que acompanha cada peça quando ela aparece sozinha na página (x, y, largura, profundidade): cabe a sombra dela
SOLOS = {"banco": (-16, 2.5, 19, 15.5), "irrigacao": (1, 1.5, 23, 16), "monitor": (1, -6.5, 22, 15.5), "formatura": (-20.2, -5.2, 16, 15), "certificados": (-20.5, -9.8, 33, 11)}


def base(nome):
    pol = bloco(*BASES[nome][2:])
    topo = tecla(pol, "keycap", concha=0)
    fresta(pol, None, nome)
    if nome == "formatura":
        texto("FIEB 2026", 1.0, "legenda_escura", em=(0, -2.72), sobre=topo, detalhe=3)


# ---------------------------------------------------------------- caixa eletrônico (sistema bancário)

def caixa_eletronico():
    caixa((4.9, 4.6, .5), "painel", T(0, -.05), ch=.06)
    # perfil visto de lado: gabinete, bancada das teclas, painel da tela e letreiro
    perfil = [(-2.2, .5), (-2.2, 2.75), (-3.35, 3.05), (-3.4, 3.2), (-1.4, 4.15), (-.72, 6.95), (-1.45, 7.2), (-1.45, 8.5), (2.1, 8.5), (2.1, .5)]
    prisma(perfil, 4.5, "corpo", T(-2.25) @ PERFIL, ch=.04)
    aba = [(-2.38, .42), (-2.38, 2.62), (-3.55, 2.95), (-3.66, 3.2), (-3.5, 3.38), (-1.62, 4.28), (-.98, 6.85), (-1.62, 7.05), (-1.72, 7.3), (-1.72, 8.55),
           (-1.55, 8.75), (2.1, 8.75), (2.28, 8.57), (2.28, .6), (2.1, .42)]
    for x in (-2.6, 2.22):
        prisma(aba, .38, "lateral", T(x) @ PERFIL, ch=.09, seg=3)
    # painel da tela
    dy, dz = .68, 2.8
    ang = 90 - degrees(atan2(dy, dz))
    P = T(0, -1.06, 5.55, rx=ang)
    moldura(arredonda(3.62, 2.42, .2), arredonda(3.16, 1.98, .1), .2, "painel", P @ T(-.2, .02))
    folha_plana(3.2, 2.02, "tela", P @ T(-.2, .02, .06), no="tela_banco")
    for i in range(4):
        caixa((.2, .3, .12), "aco", P @ T(-2.1, .77 - i * .5), ch=.04)
    # leitor do cartão, com o cartão pela metade
    caixa((.42, 1.5, .16), "painel", P @ T(1.95, .1), ch=.06)
    caixa((.09, 1.05, .2), "furo", P @ T(1.95, .16), ch=0)
    caixa((.05, .92, .75), "azul", P @ T(1.95, .16, .02), ch=.015, seg=1)
    caixa((.052, .92, .1), "amarelo", P @ T(1.95, .16, .5), ch=0)
    cilindro(.07, .06, "led", P @ T(1.95, -.88), 12, .02, no="led_cartao")
    # teclado: 1 a 9, 0 e as três teclas coloridas dos caixas daqui
    ang = degrees(atan2(.95, 2))
    D = T(0, -2.4, 3.675, rx=ang)
    caixa((2.55, 1.86, .06), "aco", D @ T(-.78, -.02), ch=.03)
    grade = ["1", "2", "3", "x", "4", "5", "6", "<", "7", "8", "9", "o", "", "0", "", ""]
    for i, s in enumerate(grade):
        cx, cy = -1.74 + (i % 4) * .64, .66 - (i // 4) * .45
        cor = {"x": "vermelho", "<": "amarelo", "o": "verde"}.get(s, "tecla")
        nome = {"x": "cancela", "<": "corrige", "o": "entra"}.get(s, s)
        K = D @ T(cx, cy, .06)
        centro = _aplica(K, (0, 0, 0))
        caixa((.52, .36, .15), cor, K, ch=.05, no=f"tecla_{nome}" if nome else None, pivo=centro if nome else None)
        if s:
            texto({"x": "X", "o": "O"}.get(s, s), .2, "tecla_tinta" if s != "<" else "tinta", K @ T(0, 0, .15), no=f"tecla_{nome}", pivo=centro)
    # saída do extrato: o papel nasce aqui, escorre pela bancada e cai
    caixa((1.72, .34, .14), "painel", D @ T(1.27, .72), ch=.05)
    caixa((1.4, .07, .16), "furo", D @ T(1.27, .72), ch=0)
    n = (0, -sin(radians(ang)), cos(radians(ang)))
    p = [_aplica(D, (1.27, .72, .1)), _aplica(D, (1.27, .5, .3)), _aplica(D, (1.27, .1, .22)), _aplica(D, (1.27, -.5, .1)),
         _aplica(D, (1.27, -.95, .1)), (1.27, -3.74, 2.98), (1.27, -3.8, 2.3), (1.27, -3.66, 1.5), (1.27, -3.72, .75)]
    papel(p, 1.24)
    # porta do gabinete, saída do dinheiro e fechadura
    caixa((3.7, .05, 1.75), "corpo", T(0, -2.2, .72), ch=.02)
    caixa((2.6, .16, .42), "painel", T(-.2, -2.24, 1.7), ch=.05)
    caixa((2.2, .2, .1), "furo", T(-.2, -2.26, 1.86), ch=0)
    cilindro(.13, .1, "aco", T(1.5, -2.2, 1.15, rx=90), 14, .03)
    # letreiro
    caixa((3.9, .1, .92), "lateral", T(0, -1.46, 7.4), ch=.04)
    texto("BANCO", .5, "papel", T(0, -1.51, 7.86, rx=90), alt=.05, no="letreiro")
    for i in range(6):
        caixa((.06, .9, .09), "furo", T(2.6, .3, 1.2 + i * .24), ch=0)


def _aplica(m, p):
    return m @ Vector(p)


def papel(pontos, larg):
    """Tira de papel ao longo de um caminho. O uv corre no comprimento, para o extrato deslizar."""
    eixo = curva(pontos, 5)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("fluxo")
    dist, total, linhas = [0], 0, []
    for i, q in enumerate(eixo):
        if i:
            total += (q - eixo[i - 1]).length
            dist.append(total)
        linhas.append([bm.verts.new((q.x + larg * s / 2, q.y, q.z)) for s in (-1, 1)])
    for i, (a, b) in enumerate(zip(linhas, linhas[1:])):
        f = bm.faces.new((b[0], b[1], a[1], a[0]))
        for laco, v in zip(f.loops, ((0, dist[i + 1]), (1, dist[i + 1]), (1, dist[i]), (0, dist[i]))):
            laco[uv].uv = (v[0], v[1] / total)
    cria(bm, "papel", None, no="extrato", quina=180)


# ---------------------------------------------------------------- irrigação

def uma_folha(i, base, comp, larg, elev, arco):
    """Folha com o cabinho na origem, crescendo para +x. A página a faz murchar girando pelo eixo y."""
    n, m, cabo = 13, 6, .36
    bm = bmesh.new()
    x = z = 0
    linhas, passo = [], comp / n
    for k in range(n + 1):
        t = k / n
        fi = radians(elev - arco * t ** 1.5)
        if k:
            x, z = x + passo * cos(fi), z + passo * sin(fi)
        u = max(0, (t - cabo) / (1 - cabo))
        w = max(.05, larg / 2 * (sin(pi * u ** .72) ** .85 if 0 < u < 1 else 0))
        linha = []
        for j in range(m + 1):
            s = j / m * 2 - 1
            sobe = .34 * abs(s) ** 1.4 * w + .05 * sin(9 * t + 3 * s) * abs(s) * (u > 0)
            linha.append(bm.verts.new((x - sin(fi) * sobe, s * w, z + cos(fi) * sobe)))
        linhas.append(linha)
    for a, b in zip(linhas, linhas[1:]):
        for j in range(m):
            bm.faces.new((a[j], b[j], b[j + 1], a[j + 1]))
    verde = .86 + .3 * azar.random()

    def cor(v, c):
        clara = max(0, 1 - abs(v.y) / .07)
        return [(q * verde) * (1 - clara) + r * clara for q, r in zip(c, srgb("#a9cf77"))]
    cria(bm, "folha", None, no=f"folha_{i}", pivo=base, quina=180, cor=cor)
    # cabinho com volume, junto da folha
    pts, x, z = [], 0, 0
    for k in range(6):
        fi = radians(elev - arco * (k / n) ** 1.5)
        pts.append((x, 0, z - .02))
        x, z = x + passo * cos(fi), z + passo * sin(fi)
    tubo(pts, .075, "caule", None, 6, 0, no=f"folha_{i}", pivo=base)


def vaso(m):
    torno([(1.95, 0), (2.55, .06), (2.75, .5), (2.72, .56), (2.6, .55), (2.42, .3), (0, .3)], "barro", m, 44)
    torno([(1.62, .3), (1.68, .36), (2.12, 2.62), (2.1, 2.68), (2.42, 2.68), (2.5, 2.76), (2.5, 3.3), (2.43, 3.38), (2.24, 3.38), (2.17, 3.3), (2.05, 2.5)],
          "barro", m, 48, fecha=False)
    torno([(2.507, 2.86), (2.515, 2.9), (2.515, 3.12), (2.507, 3.16)], "barro_claro", m, 48, fecha=False)
    # terra com relevo e pedrinhas
    bm = bmesh.new()
    aneis = [[bm.verts.new((0, 0, 3.02))]]
    for k in range(1, 8):
        r = 2.14 * k / 7
        aneis.append([bm.verts.new((r * cos(2 * pi * i / 30), r * sin(2 * pi * i / 30),
                                    3.02 - .1 * (k / 7) ** 2 + (.07 * (azar.random() - .5) if k < 7 else 0))) for i in range(30)])
    for a, b in zip(aneis, aneis[1:]):
        for i in range(30):
            vs = [a[i % len(a)], b[i], b[(i + 1) % 30]] + ([a[(i + 1) % 30]] if len(a) > 1 else [])
            bm.faces.new(vs)
    cria(bm, "terra", m, no="terra", quina=30)
    for _ in range(16):
        r, a = 1.95 * azar.random() ** .5, 2 * pi * azar.random()
        t = .05 + .07 * azar.random()
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=t)
        cria(bm, "terra", m @ T(r * cos(a), r * sin(a), 3.0, e=(1, .8, .7)), no="terra", quina=20, cor=lambda v, c: [q * 1.5 for q in c])


def planta(m):
    c = _aplica(m, (0, .1, 2.95))
    for i, (az, comp, larg, elev, arco) in enumerate((
            (262, 4.3, 1.6, 76, 66), (326, 4.7, 1.7, 70, 62), (12, 4.5, 1.6, 68, 58), (66, 4.8, 1.7, 72, 58),
            (118, 4.7, 1.6, 74, 60), (164, 4.6, 1.7, 70, 60), (206, 3.6, 1.2, 84, 58),
            (288, 5.3, 1.5, 84, 48), (40, 5.7, 1.55, 86, 42), (148, 5.6, 1.5, 85, 44))):
        uma_folha(i, T(c.x + .16 * cos(radians(az)), c.y + .16 * sin(radians(az)), c.z, rz=az), comp, larg, elev, arco)


def irrigacao():
    """Vaso, reservatório com a bomba dentro, mangueira e o medidor espetado na terra."""
    V, R = T(2.6, 0), T(-3.45, .35)
    vaso(V)
    planta(V)
    S = V @ T(.95, -1.3, 3.85, rx=80, rz=10)
    prisma(arredonda(1.05, 1.75, .42), .34, "branco", S @ T(0, .35), ch=.09, seg=3)
    gota = [(0, .5)] + [(.3 * sin(a), -.06 - .3 * cos(a)) for a in (radians(g) for g in range(110, -111, -20))]
    prisma(gota, .03, "azul", S @ T(0, .1, .33), ch=0)
    cilindro(.13, .06, "led", S @ T(0, .92, .33), 14, .02, no="led_solo")
    for x in (-.24, .24):
        caixa((.12, .7, .1), "aco", S @ T(x, -.8, .12), ch=.03, seg=1)
    prisma(arredonda(3.3, 3.0, .5), .14, "vidro", R, ch=.05, no="vidro")
    moldura(arredonda(3.3, 3.0, .5), arredonda(3.08, 2.78, .42), 3.5, "vidro", R @ T(0, 0, .04), no="vidro")
    prisma(arredonda(3.06, 2.76, .41), 2.7, "agua", R @ T(0, 0, .16), ch=.02, seg=1, no="agua", pivo=_aplica(R, (0, 0, .16)))
    for i in range(5):
        caixa((.5 if i % 2 else .8, .01, .05), "branco", R @ T(1.1 - (0 if i % 2 else .15), -1.505, .6 + i * .55), ch=0)
    cilindro(.62, 1.05, "painel", R @ T(-.35, .1, .2), 24, .1)
    cilindro(.3, .3, "azul", R @ T(-.35, .1, 1.25), 18, .05)
    for i in range(6):
        caixa((.07, .06, .6), "furo", R @ T(-.35 + .6 * cos(i * pi / 3 + .3), .1 + .6 * sin(i * pi / 3 + .3), .4, rz=degrees(i * pi / 3 + .3)), ch=0)
    h, bico = _aplica(R, (-.35, .1, 1.5)), _aplica(V, (-1.25, -.72, 4.0))
    tubo([h, h + Vector((0, .05, 1.6)), h + Vector((.35, .1, 3.5)), h + Vector((1.9, .05, 4.95)), bico + Vector((-1.25, 0, 1.35)), bico + Vector((-.12, 0, .6)), bico],
         .17, "mangueira", None, 10, 8, no="mangueira")
    torno([(.17, .55), (.24, .5), (.24, .05), (.16, 0), (.1, 0), (.1, .3)], "azul", T(*bico) @ T(0, 0, -.12), 14, fecha=False)
    tubo([bico, bico - Vector((0, 0, 1.0))], .07, "agua", None, 7, 0, no="jato", pivo=bico)


# ---------------------------------------------------------------- monitor de temperatura e umidade

def monitor():
    """Aparelho de mesa: mostrador, entrada de ar para o sensor e uma luz de aviso."""
    G = T(0, .1, 0, rx=-9)
    for x in (-3.2, 3.2):
        caixa((1.4, 2.3, .3), "painel", T(x, .1), ch=.08)
    prisma(arredonda(9.8, 4.5, 1.15, 10), 2.5, "corpo", G @ T(0, 1.25, 2.4, rx=90), ch=.4, seg=4)
    F = G @ T(0, -1.25, 2.4, rx=90)
    prisma(arredonda(6.1, 3.35, .5, 8), .1, "vidro_preto", F @ T(-1.35, 0), ch=.04)
    folha_plana(5.2, 2.6, "tela", F @ T(-1.35, 0, .11), no="tela_oled")
    torno([(.72, 0), (.72, .1), (.62, .16), (.56, .16)], "aco", F @ T(3.3, .92), 28, fecha=False)
    torno([(.56, .08), (.5, .2), (.32, .3), (0, .34)], "led", F @ T(3.3, .92), 24, fecha=False, no="led_clima")
    for i in range(4):
        prisma(arredonda(1.7, .17, .08), .02, "furo", F @ T(3.3, -.35 - i * .4, -.005), ch=0)


# ---------------------------------------------------------------- formatura (FIEB)

def formatura():
    """Capelo pousado na tecla. O nó gira e sobe, para o chapéu cair no lugar."""
    k = dict(no="formatura", pivo=(0, .75, 0))
    C = T(0, .75, 0, rz=24)
    # sem sombra na tecla: durante a queda, a marca do contato ficaria à mostra
    torno([(1.62, 0), (1.7, .1), (1.62, .95), (1.5, 1.12), (0, 1.12)], "tecido", C, 40, **k)["cai"] = True
    B = C @ T(0, 0, 1.1, rx=4)
    caixa((4.9, 4.9, .17), "tecido", B, ch=.05, **k)
    cilindro(.2, .1, "borla", B @ T(0, 0, .17), 16, .04, **k)
    ponta = (2.2, -2.62)
    tubo([_aplica(B, p) for p in ((0, 0, .24), (.9, -1.0, .24), (1.95, -2.2, .23), (2.2, -2.56, .08), (*ponta, -.35))], .055, "borla", None, 6, 5, **k)
    P = B @ T(*ponta, -1.12)
    torno([(.2, 0), (.24, .06), (.17, .5), (.1, .62), (.13, .68), (.13, .76), (.07, .82), (0, .84)], "borla", P, 14, **k)


# ---------------------------------------------------------------- headset (vendas)

def headset():
    """Fone para ouvir, microfone para explicar."""
    G = T(0, 0, .15, rx=-13)
    arco = [(3.05 * cos(radians(a)), 3.05 * sin(radians(a)), 1.3) for a in range(-8, 189, 14)]
    faixa = [(-.09, -.42), (.09, -.42), (.12, -.34), (.12, .34), (.09, .42), (-.09, .42), (-.12, .34), (-.12, -.34)]
    tubo(arco, .4, "arco", G, suave=3, secao=[(x, y) for x, y in faixa])
    tubo([(x * .955, y * .955, z) for x, y, z in arco[4:-4]], .4, "almofada", G, suave=3, secao=[(x * 1.7, y * .86) for x, y in faixa])
    for s in (-1, 1):
        C = G @ T(s * 3.05, -.55, 1.3)
        caixa((.2, 1.5, .5), "aco", C @ T(s * .06, .15, -.25), ch=.07)
        Q = C @ T(0, -.5, 0, ry=90 * s)
        torno(macio([(1.12, -.55), (1.26, -.42), (1.3, -.1), (1.26, .22), (1.05, .42), (.6, .5), (0, .52)], 3), "arco", Q, 56, fecha=False)
        torno([(.55, .515), (.5, .56), (0, .57)], "lateral", Q, 28, fecha=False)
        torno(macio([(.62, -.9), (.72, -1.05), (1.0, -1.1), (1.24, -.98), (1.33, -.75), (1.24, -.52), (1.05, -.46)], 3), "almofada", Q, 56, fecha=False, quina=180)
        torno([(.7, -.82), (0, -.82)], "espuma", Q, 24, fecha=False)
    # haste do microfone sai do fone esquerdo
    m = [_aplica(G, p) for p in ((-3.45, -1.05, 1.3), (-3.75, -1.7, 1.25), (-3.55, -3.0, 1.15), (-2.6, -4.05, 1.1), (-1.35, -4.45, 1.1))]
    cilindro(.42, .3, "lateral", G @ T(-3.5, -1.05, 1.3, ry=-90), 20, .05)
    tubo(m, .1, "aco_escuro", None, 8, 8)
    fim = m[-1]
    torno([(.4 * sin(pi * i / 14), -.62 * cos(pi * i / 14)) for i in range(15)], "espuma", T(*fim, ry=90, rz=-6), 28, quina=180, no="microfone")
    cilindro(.08, .05, "led", G @ T(-2.95, -4.05, 1.2), 10, .01, no="led_mic")
    # cabo até a entrada de áudio, no lado do teclado
    J = LUGARES["headset"].inverted() @ AUDIO
    cilindro(.17, 1.45, "ouro", J @ T(-1.2, 0, 0, ry=90), 12, .06)
    torno([(.3, 0), (.36, .06), (.36, 1.1), (.2, 1.5), (.13, 1.55)], "lateral", J @ T(.18, 0, 0, ry=90), 16)
    tubo([_aplica(J, p) for p in ((1.65, 0, 0), (2.4, .02, -.3), (3.2, .3, -.96), (4.1, .9, -.98))] + [_aplica(G, p) for p in ((3.9, .6, .3), (3.55, -.35, .75), (3.2, -.95, 1.0))], .12, "lateral", None, 8, 7)


# ---------------------------------------------------------------- cabo do teclado

def plugue(cabo, no=None):
    """Plugue de lado para a porta (ponta para -x), com o cabo seguindo os pontos dados."""
    k = dict(no=no, pivo=(0, 0, 0)) if no else {}
    c = moldura(arredonda(1.56, .5, .05), arredonda(1.42, .36, .03), 1.5, "aco", T(0, 0, .45, rx=90, rz=90), ch=.02, **k)
    caixa((1.3, 1.36, .16), "branco", T(.85, 0, .29), ch=.02, seg=1, **k)
    prisma(arredonda(1.95, .92, .3), 2.4, "lateral", T(1.5, 0, .47, rx=90, rz=90), ch=.12, seg=3, **k)
    for i in range(5):
        cilindro(.34 - i * .025, .13, "lateral", T(3.88 + i * .19, 0, .47, ry=90), 16, .03, **k)
    tubo([(3.9, 0, .47), (4.6, 0, .45), *cabo], .19, "lateral", None, 9, 8, **k)
    return c


def energia():
    """Cabo que liga o teclado na abertura."""
    zona("energia", LUGARES["energia"] @ T(-1.3))  # o metal entra na borda
    plugue([(6, -.2, .1), (9, .9, -.95), (15, -.4, -.96), (24, 1.2, -.96), (38, .4, -.96)], no="plugue")


# ---------------------------------------------------------------- o teclado

# certificado: nome do nó, logo de quem emitiu e largura dela na tecla
CERTIFICADOS = (("ccna", "cisco", 2.3), ("cyberops", "cisco", 2.3), ("hardware", "cisco", 2.3), ("essentials", "cisco", 2.3), ("java", "fiap", 2.6), ("python", "fundacao-bradesco", 2.0))
SKILLS = (("java", "{ }"), ("python", ">>>"), ("mysql", "SQL"), ("hardware", "PC"), ("sistemas", "C:\\"), ("ingles", "EN"))
SOLTAS = (("Esc", 0, 0, 1), ("Tab", 0, 1, 1), ("F5", 3, 0, 1), ("F12", 4, 0, 1), (";", 3, 1, 1), ("/", 4, 1, 1),
          ("Ctrl", 0, 6.4, 1.25), ("Alt", 1.25, 6.4, 1.25), ("", 2.5, 6.4, 3.5), ("Alt Gr", 6, 6.4, 1), ("Ctrl", 7, 6.4, 1))


def sobre(nome, dy=0, e=1):
    return T(*vaga(*BASES[nome]), ALT) @ T(0, dy, e=e)


LUGARES = {
    "banco": sobre("banco", .62, 1.04), "irrigacao": sobre("irrigacao", 0, .98), "monitor": sobre("monitor"), "formatura": sobre("formatura"),
    "headset": T(-25.6, -13.2, -ESP, rz=22), "energia": T(-18.4, -4.2, -1.05, rz=180),
}
AUDIO = T(-18.4, -11.6, -.6, rz=180)  # entrada do headset, no lado esquerdo
# linhas em que a chapa muda de dono (sempre num vão, para nenhuma tecla ficar dividida)
CORTES_X, CORTES_Y = (-8.5, 0, 4.25, 8.5, 12.75), (6.4, -2.1, -6.35, -12.3)


def zona_de(x, y):
    """A quem pertence cada pedaço do teclado: a luz de uma peça clareia também o que está em volta dela."""
    if y > 6.4:
        return "banco" if x < 0 else "irrigacao"
    if y > -2.1:
        return "formatura" if x < -8.5 else "habilidades" if x < 4.25 else "monitor"
    if y > -6.35:
        return "certificados" if x < 8.5 else "contato"
    return "nome" if x < (12.75 if y > -12.3 else 8.5) else "contato"


def corpo_do_teclado():
    x, y, w, h = CAMPO
    cx, cy = x + w / 2, y - h / 2
    moldura(arredonda(w + 2.8, h + 2.8, 2.6, 8), arredonda(w + .3, h + .3, .5, 8), ESP + .5, "caixa", T(cx, cy, -ESP), ch=.26)
    cilindro(.4, .22, "aco", AUDIO @ T(-.04, 0, 0, ry=90), 18, .04)
    caixa((.04, 1.62, .56), "furo", LUGARES["energia"] @ T(-.02, 0, .17), ch=0)
    xs, ys = (x - .2, *CORTES_X, x + w + .2), (y - h - .2, *sorted(CORTES_Y), y + .2)
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(ys, ys[1:]):
            folha_plana(b - a, d - c, "chapa", T((a + b) / 2, (c + d) / 2))


def teclas_soltas():
    for s, c, l, w in SOLTAS:
        K = T(*vaga(c, l, w))
        topo = tecla(bloco(w, 1), "keycap_cinza" if len(s) > 1 else "keycap", K)
        if s:
            texto(s, .5, "legenda_escura" if len(s) > 1 else "legenda", K, em=(-(w * U - VAO) / 2 + .78, .62), ancora="LEFT", sobre=topo)


def habilidades():
    for i, (nome, s) in enumerate(SKILLS):
        K = T(*vaga(2 + i % 3, 2 + i // 3))
        topo = tecla(bloco(1, 1), "keycap_azul", K, no="skill_" + nome)
        texto(s, .92, "legenda_clara", K, sobre=topo, detalhe=2, no="skill_" + nome)


def certificados():
    for i, (nome, logo, larg) in enumerate(CERTIFICADOS):
        K = T(*vaga(i, 4))
        topo = tecla(bloco(1, 1), "keycap", K, no="cert_" + nome)
        marca(logo, larg, logo.split("-")[-1], K, sobre=topo, no="cert_" + nome)
        fresta(bloco(1, 1), K, "cert_" + nome)


def nome():
    for i, s in enumerate("TIAGO"):
        K = T(*vaga(i * 1.4, 5, 1.4, 1.4))
        tecla(bloco(1.4, 1.4), "keycap_nome", K, concha=.16, no=f"nome_{i}")
        texto(s, 3.3, "ouro", K @ T(0, 0, ALT - .2), alt=.4, ch=.13, engrossa=.05, detalhe=4, no=f"nome_{i}")
        fresta(bloco(1.4, 1.4), K, f"nome_{i}")


def contato():
    """O Enter dos teclados daqui, com a parte de baixo mais estreita."""
    x, y, _, _ = CAMPO
    f = VAO / 2
    x0, x1, x2, y0, y1, y2 = x + 6 * U + f, x + 7 * U + f, x + 8 * U - f, y - 6.4 * U + f, y - 5 * U + f, y - 4 * U - f
    pol = [(x1, y0), (x2, y0), (x2, y2), (x0, y2), (x0, y1), (x1, y1)]
    topo = tecla(pol, "laranja", no="enter")
    texto("Contato", 1.12, "legenda_clara", detalhe=3, em=((x0 + x2) / 2, (y1 + y2) / 2 - .02), sobre=topo, no="enter")
    seta = [(-1.15, 0), (-.3, -.68), (-.3, -.2), (1.05, -.2), (1.05, 1.15), (.63, 1.15), (.63, .22), (-.3, .22), (-.3, .68)]
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((a, b, 0)) for a, b in seta])
    imprime(bm, "legenda_clara", None, ((x1 + x2) / 2, y0 + 1.95), topo, no="enter")
    fresta(pol, None, "contato")


# recortes da manta: a luz assada muda de resolução nestas linhas
MANTA = (-52, -40, 100, 66)
FONE = (-33.6, -21.2, 15, 15)


def manta():
    zona("manta")
    (a, b, w, h), (c, d, v, u) = MANTA, FONE
    xs, ys = (-270, a, c, c + v, a + w, 270), (-240, b, d, d + u, b + h, 240)
    bm = bmesh.new()
    for i in range(5):
        for j in range(5):
            bm.faces.new([bm.verts.new((x, y, -ESP - .001)) for x, y in ((xs[i], ys[j]), (xs[i + 1], ys[j]), (xs[i + 1], ys[j + 1]), (xs[i], ys[j + 1]))])
    cria(bm, "manta")


def monta():
    """Monta a bancada inteira nos lugares definitivos."""
    manta()
    zona("teclado"); corpo_do_teclado(); teclas_soltas()
    for f in (habilidades, certificados, nome, contato):
        zona(f.__name__); f()
    for f in (caixa_eletronico, irrigacao, monitor, formatura):
        z = "banco" if f is caixa_eletronico else f.__name__
        zona(z, T(*vaga(*BASES[z]))); base(z)
        zona(z, LUGARES[z]); f()
    for f in (headset, energia):
        zona(f.__name__, LUGARES[f.__name__]); f()
