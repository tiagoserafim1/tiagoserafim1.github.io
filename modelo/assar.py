"""Assa a luz da cena em texturas e exporta a geometria para o site.

Uso: python assar.py pasta-de-trabalho [altura do atlas = 2048] [amostras = 96]
Depois: python empacota.py pasta-de-trabalho ../3d

O atlas tem duas metades. Esquerda: visto de cima, sem emendas, o que é plano (chapa, manta e o chão das peças
sozinhas) com as teclas por cima. Direita: as peças, com o desdobramento automático do Blender.
Três luzes separadas, para a página misturar: luminária (RGB), ambiente e luzes acesas.
A tecla larga de cada peça é assada sem as vizinhas, porque a peça também aparece sozinha na página.
"""
import json
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
import foto as F  # noqa: E402
import pecas as P  # noqa: E402

SEM_LUZ = ("vidro", "agua")  # transparentes não entram na conta da luz
# trechos planos do atlas da esquerda: (x0, y0, largura, altura no mundo) -> (u0, v0, pixels por unidade), em 2048
CHAO = {"chapa": ((-18.6, -18.15, 37.2, 34.65), (4, 4, 27.8)), "manta": (P.MANTA, (4, 1392, 9.8)),
        "headset": ((P.FONE[0] - .3, P.FONE[1] - .3, P.FONE[2] + .6, P.FONE[3] + .6), (1044, 1520, 33.5)),
        **{z: (P.SOLOS[z], lugar) for z, lugar in (("banco", (1044, 4, 32)), ("irrigacao", (1044, 504, 32)), ("monitor", (1044, 1020, 32)),
                                                   ("formatura", (1571, 1520, 29.5)), ("certificados", (4, 972, 31)))}}
ZOOM = {"banco": 1.9, "monitor": 1.2, "irrigacao": 1.1, "formatura": 1.2, "headset": 1.2, "energia": .6, "teclado": .7}
# fontes de luz: canal do mapa (vermelho = telas, verde e azul = luzes) e brilho
R, G, B = "#ff0000", "#00ff00", "#0000ff"
ACESOS = {"tela_banco": (R, 5), "letreiro": (R, 5), "led_cartao": (R, 20), "tela_oled": (R, 5), "led_clima": (G, 9), "led_mic": (G, 40), "led_solo": (B, 26)}
FRESTA = (G, 5)
# pontos espalhados num triângulo: 6 nos pequenos, 120 nos grandes
GRADES = [np.array([(a + .15, b + .15, n - a - b + .15) for a in range(n + 1) for b in range(n + 1 - a)]) / (n + .45) for n in (2, 14)]


def junta():
    """Lê as malhas já com as normais finais e monta uma malha só, no mundo."""
    dg = bpy.context.evaluated_depsgraph_get()
    pecas = []
    for ob in P.PECAS:
        ev = ob.evaluated_get(dg)
        me = ev.data
        me.calc_loop_triangles()
        n, nt = len(me.loops), len(me.loop_triangles)
        co = np.empty(len(me.vertices) * 3, "f"); me.vertices.foreach_get("co", co)
        vi = np.empty(n, "i"); me.loops.foreach_get("vertex_index", vi)
        no = np.empty(n * 3, "f"); me.corner_normals.foreach_get("vector", no)
        cor = np.empty(n * 4, "f"); me.color_attributes["cor"].data.foreach_get("color", cor)
        tri = np.empty(nt * 3, "i"); me.loop_triangles.foreach_get("loops", tri)
        fl = np.zeros(n * 2, "f")
        if "fluxo" in me.uv_layers:
            me.uv_layers["fluxo"].uv.foreach_get("vector", fl)
        m = np.array(ob.matrix_world, "f")
        c = co.reshape(-1, 3)[vi][tri].reshape(-1, 3, 3)
        area = np.linalg.norm(np.cross(c[:, 1] - c[:, 0], c[:, 2] - c[:, 0]), axis=1)
        t = tri.reshape(-1, 3)[area > 1e-7].ravel()
        pecas.append(dict(co=co.reshape(-1, 3)[vi][t], no=no.reshape(-1, 3)[t], cor=cor.reshape(-1, 4)[t, :3], fl=fl.reshape(-1, 2)[t], m=m,
                          mat=ob["mat"], zona=ob["zona"], no_=ob["no"], apoio=ob["apoio"], tecla="tecla" in ob, cai="cai" in ob))
        pecas[-1]["w"], pecas[-1]["n"] = mundo(pecas[-1])
    return pecas


def mundo(p):
    return p["co"] @ p["m"][:3, :3].T + p["m"][:3, 3], p["no"] @ np.linalg.inv(p["m"][:3, :3])


def sem_sombra(p):
    """Metal liso vive de reflexo, a faixa de luz brilha sozinha e o extrato aparece e some: usam a luz de um ponto livre."""
    return p["no_"] == "extrato" or p["no_"].startswith("luz_") or p["zona"] == "nome" and p["mat"] == "ouro"


def quadro(trecho, z, mat, **k):
    """Retângulo deitado que recebe a luz de um trecho plano do atlas."""
    x, y, w, h = CHAO[trecho][0]
    co = np.array([[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y, z], [x + w, y + h, z], [x, y + h, z]], "f")
    no = np.tile(np.float32([0, 0, 1]), (6, 1))
    return dict(co=co, no=no, w=co, n=no, cor=np.tile(np.float32(P.srgb(P.MATERIAIS[mat][0])), (6, 1)), fl=np.zeros((6, 2), "f"), m=np.eye(4, dtype="f"),
                mat=mat, zona=trecho, no_="", apoio=-1, tecla=False, uv=uv_chao(co, trecho), ve=np.ones(2, bool), **k)


def marca_visiveis(pecas):
    """Triângulos que nenhuma câmera do site vê (por trás ou por baixo) fazem sombra, mas não vão para a página."""
    def arvore(lista):
        w = np.concatenate([p["w"] for p in lista if p["mat"] not in SEM_LUZ]).reshape(-1, 3)
        return BVHTree.FromPolygons([Vector(v) for v in w], np.arange(len(w)).reshape(-1, 3).tolist())
    # quem aparece sozinho na página não pode contar com as vizinhas para esconder nada
    tudo, so = arvore(pecas), {z: arvore([p for p in pecas if p["zona"] == z]) for z in (*P.SOLOS, "headset")}
    raios = [Vector((np.sin(a) * np.cos(e), -np.cos(a) * np.cos(e), np.sin(e))) for e, n in ((.14, 9), (.55, 9), (.95, 7), (1.35, 3)) for a in np.linspace(-1.45, 1.45, n)]
    total = 0
    for p in pecas:
        t = p["w"].reshape(-1, 3, 3)
        ve = p["ve"] = np.ones(len(t), bool)
        # peças que se mexem ficam inteiras: o que está escondido agora pode aparecer
        if p["mat"] in SEM_LUZ or p["mat"] == "manta" or p["apoio"] >= 0 or p["no_"].startswith(("folha", "plugue", "tecla", "extrato", "tela", "luz", "skill", "cert", "nome", "enter", "formatura")):
            continue
        arv = so.get(p["zona"], tudo)
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        area = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) / 2
        for i in range(len(t)):
            nv = Vector(n[i])
            frente = [r for r in raios if r.dot(nv) > .02]
            # num triângulo grande, uma tira pode aparecer mesmo com o meio e as pontas escondidos
            ve[i] = any(arv.ray_cast(Vector(q) + nv * 2e-3, r)[0] is None for q in GRADES[int(area[i] > .15)] @ t[i] for r in frente)
        total += (~ve).sum()
    print(f"fora da vista: {total}", flush=True)


def uv_chao(co, trecho):
    (x0, y0, w, h), (u0, v0, px) = CHAO[trecho]
    x, y = np.clip(co[:, 0] - x0, 0, w), np.clip(co[:, 1] - y0, 0, h)
    return np.stack([(u0 + x * px) / 4096, (v0 + y * px) / 2048], 1)


def malha(co, nome, peca=None):
    """Malha de triângulos. Com `peca`, vértices iguais da mesma peça são unidos (o desdobramento precisa das arestas)."""
    n, vi = len(co) // 3, np.arange(len(co))
    if peca is not None:
        chaves = np.concatenate([np.round(co, 4), peca[:, None]], 1)
        _, um, vi = np.unique(chaves, axis=0, return_index=True, return_inverse=True)
        co, vi = co[um], vi.ravel()
    me = bpy.data.meshes.new(nome)
    me.vertices.add(len(co)); me.vertices.foreach_set("co", co.ravel().astype("f"))
    me.loops.add(n * 3); me.loops.foreach_set("vertex_index", vi)
    me.polygons.add(n); me.polygons.foreach_set("loop_start", np.arange(n) * 3)
    me.update()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def desdobra(ob, zoom_face):
    """uv automático das peças em [0, 1]², com as peças vistas de perto recebendo mais pixels."""
    def le():
        a = np.empty(len(ob.data.loops) * 2, "f")
        ob.data.uv_layers.active.uv.foreach_get("vector", a)
        return a.reshape(-1, 2)

    def edita(*passos):
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        for passo in passos:
            passo()
        bpy.ops.object.mode_set(mode="OBJECT")

    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    edita(lambda: bpy.ops.uv.smart_project(angle_limit=np.radians(60), island_margin=0, area_weight=.4, correct_aspect=False, scale_to_bounds=False))
    ob.data.uv_layers.active.uv.foreach_set("vector", (le() * np.repeat(zoom_face, 3)[:, None]).ravel())
    edita(lambda: bpy.ops.uv.select_all(action="SELECT"),
          lambda: bpy.ops.uv.pack_islands(shape_method="AABB", rotate=True, rotate_method="CARDINAL", scale=True, margin_method="ADD", margin=2 / 2048))
    return le()


def material(nome, img, cor=None, emite=None):
    mt = bpy.data.materials.new(nome); mt.use_nodes = True
    nt = mt.node_tree; nt.nodes.clear()
    sai, alvo = nt.nodes.new("ShaderNodeOutputMaterial"), nt.nodes.new("ShaderNodeTexImage")
    alvo.image = img; nt.nodes.active = alvo
    if emite:
        s = nt.nodes.new("ShaderNodeEmission"); s.inputs[0].default_value = (*P.srgb(emite[0]), 1); s.inputs[1].default_value = 0
    else:
        s, at = nt.nodes.new("ShaderNodeBsdfDiffuse"), nt.nodes.new("ShaderNodeAttribute")
        at.attribute_name = "cor"; nt.links.new(at.outputs[0], s.inputs[0])
    nt.links.new(s.outputs[0], sai.inputs[0])
    return mt, s


def preenche(a, m):
    """Espalha a cor das ilhas pelos vazios do atlas (pirâmide), para não vazar preto nas bordas."""
    if min(a.shape[:2]) < 2 or m.all():
        return a
    f = lambda x: x[0::2, 0::2] + x[1::2, 0::2] + x[0::2, 1::2] + x[1::2, 1::2]
    peso, soma = f(m.astype("f")), f(a * m[:, :, None])
    menor = preenche(soma / np.maximum(peso, 1)[:, :, None], peso > 0)
    return np.where(m[:, :, None], a, menor.repeat(2, 0).repeat(2, 1))


def limpa(a, pasta):
    """Passa o denoiser do Cycles (OIDN) numa textura, pelo compositor."""
    s, (h, w) = bpy.context.scene, a.shape[:2]
    im = bpy.data.images.new("suja", w, h, float_buffer=True, alpha=False)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(np.concatenate([a, np.ones((h, w, 1), "f")], 2).ravel())
    im.update()
    g = bpy.data.node_groups.new("limpa", "CompositorNodeTree")
    g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    i, d, o = g.nodes.new("CompositorNodeImage"), g.nodes.new("CompositorNodeDenoise"), g.nodes.new("NodeGroupOutput")
    i.image = im
    g.links.new(i.outputs[0], d.inputs[0]); g.links.new(d.outputs[0], o.inputs[0])
    s.compositing_node_group, s.render.use_compositing = g, True
    s.render.compositor_device = s.render.compositor_denoise_device = "CPU"
    s.render.resolution_x, s.render.resolution_y, s.render.filepath = w, h, str(pasta / "limpa.exr")
    s.render.image_settings.file_format, s.render.image_settings.color_depth = "OPEN_EXR", "32"
    s.view_settings.view_transform = "Raw"
    bpy.ops.render.render(write_still=True)
    volta = bpy.data.images.load(str(pasta / "limpa.exr"), check_existing=False)
    volta.colorspace_settings.name = "Non-Color"
    b = np.empty(w * h * 4, "f"); volta.pixels.foreach_get(b)
    bpy.data.images.remove(im); bpy.data.images.remove(volta)
    return b.reshape(h, w, 4)[:, :, :3]


def luz_livre(trecho, z):
    """Luz da luminária num chão sem nada em cima: curva de 2º grau em volta do centro do trecho. A página desconta isto."""
    (x, y, w, h), ob = CHAO[trecho][0], bpy.data.objects["luminaria"]
    X, Y = (a.ravel() for a in np.meshgrid(np.linspace(-w / 2, w / 2, 15), np.linspace(-h / 2, h / 2, 15)))
    chao = np.stack([X + x + w / 2, Y + y + h / 2, np.full(X.shape, z)], 1)
    m, a = np.array(ob.matrix_world), np.linspace(-.45, .45, 10)
    lamp = np.array([m[:3, :3] @ (i * ob.data.size, j * ob.data.size_y, 0) + m[:3, 3] for i in a for j in a])
    d = lamp[None] - chao[:, None]
    r2 = (d ** 2).sum(2)
    luz = ob.data.energy / np.pi ** 2 * (d[:, :, 2] * (d @ m[:3, 2]) / r2 ** 2).mean(1)
    termos = np.stack([X * 0 + 1, X, Y, X * X, X * Y, Y * Y], 1)
    conta = np.linalg.lstsq(termos, luz, rcond=None)[0]
    assert np.abs(termos @ conta / luz - 1).max() < .02, trecho
    return [round(float(c), 8) for c in conta]


def guarda(grupos, chave, fixa, p, pos, nor, k):
    _, brilho, metal = P.MATERIAIS[p["mat"]]
    k = np.repeat(p["ve"], 3) & k
    if not k.any():
        return
    pos, nor, n = pos[k], nor[k], k.sum()
    nor = nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
    g = grupos.setdefault(chave, dict(partes=[], fixa=fixa, m=p["m"]))
    g["partes"].append(np.concatenate([pos, nor, p["cor"][k], np.full((n, 1), brilho), np.full((n, 1), metal), p["uv"][k], p["fl"][k]], 1).astype("f"))


def main(pasta, alt=2048, amostras=96):
    alt, amostras, pasta = int(alt), int(amostras), Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P.monta()
    pecas = junta()
    marca_visiveis(pecas)
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    print("peças", len(pecas), "triângulos", sum(len(p["w"]) for p in pecas) // 3, f"{time.time() - t0:.0f}s", flush=True)

    # de onde cada peça tira a luz
    blocos = []
    for p in pecas:
        w = p["w"]
        p["uv"] = np.zeros((len(w), 2), "f")
        if p["mat"] in SEM_LUZ or p["apoio"] >= 0:
            continue
        if sem_sombra(p):
            p["uv"][:] = uv_chao(np.array([[-36, 12]]), "manta")
        elif p["mat"] == "chapa" or p["tecla"]:  # a tecla afina para cima: vista de cima, aparece inteira
            p["uv"] = uv_chao(w, p["zona"] if p["zona"] in P.SOLOS else "chapa")
        elif p["mat"] == "manta":
            c, (x, y, l, h) = w.reshape(-1, 3, 3).mean(1), P.FONE
            fone = np.repeat((c[:, 0] > x) & (c[:, 0] < x + l) & (c[:, 1] > y) & (c[:, 1] < y + h), 3)
            p["uv"] = np.where(fone[:, None], uv_chao(w, "headset"), uv_chao(w, "manta"))
        elif p["ve"].any():
            k = np.repeat(p["ve"], 3)
            if p["mat"] == "caixa":  # o topo da moldura também é visto de cima; aberto, seria um anel vazio no meio do atlas
                topo = np.repeat((p["n"].reshape(-1, 3, 3)[:, :, 2] > .35).all(1), 3)
                p["uv"][topo] = uv_chao(w[topo], "chapa")
                k &= ~topo
            blocos.append((p, k))
    ob = malha(np.concatenate([p["w"][k] for p, k in blocos]), "pecas", np.repeat(np.arange(len(blocos)), [k.sum() for _, k in blocos]))
    uvp = desdobra(ob, np.concatenate([np.full(k.sum() // 3, ZOOM.get(p["zona"], 1) * (.45 if p["mat"] == "mangueira" else 1), "f") for p, k in blocos]))
    bpy.data.objects.remove(ob)
    a, b, c = uvp.reshape(-1, 3, 2).transpose(1, 0, 2)
    usado = np.abs((b - a)[:, 0] * (c - a)[:, 1] - (b - a)[:, 1] * (c - a)[:, 0]).sum() / 2
    i = 0
    for p, k in blocos:
        p["uv"][k] = uvp[i:i + k.sum()] * (.5, 1) + (.5, 0); i += k.sum()
    # o que está impresso usa a luz do topo da tecla: a conta que leva (x, y) ao uv sai dos triângulos deitados dela
    for p in pecas:
        if p["apoio"] >= 0:
            t = pecas[p["apoio"]]
            k = np.repeat((t["n"].reshape(-1, 3, 3)[:, :, 2] > .97).all(1) & t["ve"], 3)
            conta, *_ = np.linalg.lstsq(np.c_[t["w"][k, :2], np.ones(k.sum())], t["uv"][k], rcond=None)
            erro = np.abs(np.c_[t["w"][k, :2], np.ones(k.sum())] @ conta - t["uv"][k]).max()
            assert erro < 2 / 2048, (t["zona"], t["no_"], erro)
            p["uv"] = np.c_[p["w"][:, :2], np.ones(len(p["w"]))] @ conta
    print(f"atlas das peças: {usado:.0%} usado, {time.time() - t0:.0f}s", flush=True)

    larg = alt * 2
    imgs = {}
    for nome in ("luz", "ambiente", "leds"):
        im = bpy.data.images.new(nome, larg, alt, float_buffer=True, alpha=False)
        im.colorspace_settings.name = "Non-Color"; imgs[nome] = im
    acesos = {**ACESOS, **{p["no_"]: FRESTA for p in pecas if p["no_"].startswith("luz_")}}
    mats = {no: material(no or "difuso", imgs["luz"], emite=acesos.get(no)) for no in ("", *acesos)}

    def cena(nome, lista, recebe):
        """Junta as peças numa malha só, no mundo. Quem não está em `recebe` só faz sombra e clareia as outras."""
        # as normais suaves do modelo entram na conta, senão as curvas saem facetadas
        co, nor, cor = (np.concatenate([p[k] for p in lista]) for k in ("w", "n", "cor"))
        ob = malha(co, nome)
        ob.data.polygons.foreach_set("use_smooth", np.ones(len(co) // 3, bool))
        ob.data.normals_split_custom_set((nor / np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)).tolist())
        uv = np.concatenate([p["uv"] * np.repeat(p["ve"], 3)[:, None] * recebe(p) for p in lista])
        ob.data.uv_layers.new(name="luz").uv.foreach_set("vector", uv.ravel().astype("f"))
        ca = ob.data.color_attributes.new("cor", "FLOAT_COLOR", "CORNER")
        ca.data.foreach_set("color", np.concatenate([cor, np.ones((len(cor), 1))], 1).ravel().astype("f"))
        usa = [no for no in mats if no in {p["no_"] for p in lista} or not no]
        for no in usa:
            ob.data.materials.append(mats[no][0])
        ob.data.polygons.foreach_set("material_index", np.concatenate([np.full(len(p["w"]) // 3, usa.index(p["no_"]) if p["no_"] in usa else 0, "i") for p in lista]))
        ob.data.update()
        return ob

    # impressos e extrato não fazem sombra
    solidas = [p for p in pecas if p["mat"] not in (*SEM_LUZ, "manta") and p["apoio"] < 0 and p["no_"] != "extrato"]
    sozinha = lambda p: p["tecla"] and p["zona"] in P.SOLOS
    chaos = {z: quadro(z, .01, "solo") for z in P.SOLOS}
    lisos = [quadro("manta", -P.ESP, "manta"), quadro("headset", .001 - P.ESP, "manta")]
    cenas = [(cena("tudo", solidas + lisos, lambda p: not sozinha(p) and not sem_sombra(p)), None)]
    for z in P.SOLOS:
        dela = [p for p in solidas if p["zona"] == z]
        cenas.append((cena(z, [chaos[z], *(p for p in dela if sozinha(p))], lambda p: True), cena("sombra-" + z, [p for p in dela if not sozinha(p) and not p["cai"]], lambda p: False)))
    bpy.ops.mesh.primitive_plane_add(size=300, location=(0, 0, -.02))  # sem ele, o céu entraria por baixo do chão das peças sozinhas
    fundo = bpy.context.object
    fundo.data.materials.append(mats[""][0])
    fundo.data.color_attributes.new("cor", "FLOAT_COLOR", "CORNER").data.foreach_set("color", [*P.srgb(P.MATERIAIS["solo"][0]), 1] * 4)

    s = bpy.context.scene
    s.render.engine = "CYCLES"; s.cycles.samples = amostras; s.cycles.max_bounces = 4; s.cycles.use_denoising = False
    s.render.bake.margin = 3; s.render.bake.margin_type = "EXTEND"
    s.render.bake.use_pass_direct = s.render.bake.use_pass_indirect = True; s.render.bake.use_pass_color = False
    F.luzes()
    lum, ceu = bpy.data.lights["luminaria"], s.world.node_tree.nodes["Background"]
    ceu.inputs[0].default_value = (1, 1, 1, 1); lum.color = (1, 1, 1); energia = lum.energy
    bpy.context.view_layer.update()
    livre = {z: luz_livre(z, 0 if z in P.SOLOS else -P.ESP) for z in (*P.SOLOS, "headset")}
    luzes = {}
    for nome, l, c, e in (("luz", energia, 0, 0), ("ambiente", 0, 1, 0), ("leds", 0, 0, 1)):
        lum.energy, ceu.inputs[1].default_value = l, c
        for no, (mt, luz) in mats.items():
            mt.node_tree.nodes.active.image = imgs[nome]
            if no in acesos:
                luz.inputs[1].default_value = acesos[no][1] * e
        t = time.time()
        for i, (recebe, sombra) in enumerate(cenas):
            for ob in [*(o for par in cenas for o in par if o), fundo]:
                ob.hide_render = ob not in (recebe, sombra) and not (i and ob is fundo)
            bpy.ops.object.select_all(action="DESELECT")
            bpy.context.view_layer.objects.active = recebe; recebe.select_set(True)
            bpy.ops.object.bake(type="DIFFUSE", use_clear=not i)
        print(nome, f"{time.time() - t:.0f}s", flush=True)
        a = np.empty(larg * alt * 4, "f"); imgs[nome].pixels.foreach_get(a)
        luzes[nome] = a.reshape(alt, larg, 4)[:, :, :3]
        np.save(pasta / f"bruto-{nome}.npy", luzes[nome])
    for ob in list(bpy.data.objects):
        if ob.type == "MESH":
            bpy.data.objects.remove(ob)

    # geometria: agrupa por zona (peças fixas) ou por nó (peças que se mexem)
    grupos = {}
    for p in pecas:
        w, n = p["w"], p["n"]
        if p["zona"] == "teclado":  # some em volta da peça que fica sozinha
            z = np.array([P.zona_de(x, y) for x, y, _ in w.reshape(-1, 3, 3).mean(1)])
            for nome in np.unique(z):
                guarda(grupos, (str(nome), "fundo"), True, p, w, n, np.repeat(z == nome, 3))
            continue
        fixa = not p["no_"] or np.allclose(p["m"], np.array(P.LUGARES.get(p["zona"], Matrix())))
        guarda(grupos, (p["zona"], p["no_"]), fixa, p, *((w, n) if fixa else (p["co"], p["no"])), True)
    for z, q in {**chaos, "headset": quadro("headset", .002 - P.ESP, "solo")}.items():
        guarda(grupos, (z, "solo"), True, q, q["w"], q["n"], True)
    lista, dados = [], []
    for (zona, no), g in grupos.items():
        a = np.concatenate(g["partes"])
        _, um, idx = np.unique(np.round(a, 5), axis=0, return_index=True, return_inverse=True)
        ordem = np.argsort(um)
        v, idx = a[um[ordem]], np.argsort(ordem)[idx.ravel()]
        lista.append(dict(zona=zona, no=no, fixa=bool(g["fixa"]), m=None if g["fixa"] else np.round(g["m"].T.ravel(), 5).tolist(), v=len(v), i=len(idx)))
        dados += [v.astype("<f4").tobytes(), idx.ravel().astype("<u4").tobytes()]
    (pasta / "geometria.bin").write_bytes(b"".join(dados))
    (pasta / "geometria.json").write_text(json.dumps(dict(malhas=lista, livre=livre, chao=CHAO)))
    print("grupos", len(lista), "vértices", sum(m["v"] for m in lista), "triângulos", sum(m["i"] for m in lista) // 3, f"total {time.time() - t0:.0f}s")

    s.camera = F.camera(0, 45, 50)
    tem = sum(a.sum(2) for a in luzes.values()) > 0
    for nome, a in luzes.items():
        np.save(pasta / f"{nome}.npy", limpa(preenche(a, tem), pasta))
    print("limpeza", f"{time.time() - t0:.0f}s", flush=True)


if __name__ == "__main__":
    main(*sys.argv[1:])
