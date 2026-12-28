"""Tira fotos de teste das peças no Blender, para conferir antes de assar a luz.

Uso: python foto.py saida.png peca [azimute elevação distância alvo_z largura altura amostras]
"""
import sys
from math import cos, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import pecas as P  # noqa: E402


def materiais():
    """Um material por acabamento; a cor vem do atributo "cor" da malha."""
    for ob in P.PECAS:
        nome = ob["mat"]
        mt = bpy.data.materials.get(nome) or _material(nome)
        if not ob.data.materials:
            ob.data.materials.append(mt)


def _material(nome):
    _, brilho, metal = P.MATERIAIS[nome]
    mt = bpy.data.materials.new(nome)
    mt.use_nodes = True
    n = mt.node_tree.nodes["Principled BSDF"]
    a = mt.node_tree.nodes.new("ShaderNodeAttribute")
    a.attribute_name = "cor"
    mt.node_tree.links.new(a.outputs["Color"], n.inputs["Base Color"])
    n.inputs["Metallic"].default_value = metal == 1
    n.inputs["Roughness"].default_value = .22 if metal == 1 else .85 - .7 * brilho
    if nome == "vidro":
        n.inputs["Alpha"].default_value = .12
    if nome == "agua":
        n.inputs["Alpha"].default_value = .6
    if nome == "tela":
        n.inputs["Emission Color"].default_value = (*P.srgb("#1a47a0"), 1)
        n.inputs["Emission Strength"].default_value = 1.6
    return mt


def luzes(intensidade=1.0):
    s = bpy.context.scene
    s.world = bpy.data.worlds.new("ceu")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (.80, .88, 1, 1)
    s.world.node_tree.nodes["Background"].inputs[1].default_value = .55 * intensidade
    luz = bpy.data.lights.new("luminaria", "AREA")
    luz.shape, luz.size, luz.size_y, luz.energy, luz.color = "RECTANGLE", 26, 18, 34000 * intensidade, (1, .95, .87)
    ob = bpy.data.objects.new("luminaria", luz)
    ob.location = (-33, 25, 50)
    ob.rotation_euler = (Vector((0, 0, 0)) - ob.location).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(ob)
    return ob


def camera(az, el, dist, alvo=(0, 0, 0), lente=70):
    s = bpy.context.scene
    c = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    s.collection.objects.link(c)
    c.data.lens, s.camera = lente, c
    a, e, alvo = radians(az), radians(el), Vector(alvo)
    c.location = alvo + dist * Vector((sin(a) * cos(e), -cos(a) * cos(e), sin(e)))
    c.rotation_euler = (alvo - c.location).to_track_quat("-Z", "Y").to_euler()
    c.data.clip_end = 1000
    return c


def tira(saida, w, h, amostras):
    s = bpy.context.scene
    s.render.engine = "CYCLES"
    s.cycles.samples, s.cycles.use_denoising, s.cycles.max_bounces = amostras, True, 5
    s.view_settings.view_transform = "Standard"
    s.render.resolution_x, s.render.resolution_y, s.render.filepath = w, h, saida
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    saida, peca, *n = sys.argv[1:]
    az, el, dist, alvo_z, w, h, am = [float(x) for x in n] + [20, 38, 30, 4, 760, 760, 48][len(n):]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    P.zona("teste")
    P.caixa((60, 60, .4), "caixa", P.T(0, 0, -.4), ch=.05)
    getattr(P, peca)()
    materiais()
    luzes()
    camera(az, el, dist, (0, 0, alvo_z))
    tira(saida, int(w), int(h), int(am))
    tri = sum(len(f.vertices) - 2 for o in P.PECAS for f in o.data.polygons)
    print(f"{peca}: {len(P.PECAS)} objetos, {tri} triângulos")
