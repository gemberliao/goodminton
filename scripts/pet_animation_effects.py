"""Per-pet pixel effects, composited into the animation frames."""
from math import cos, pi, sin, tau
from functools import partial
from pet_animation_pixels import rgba

GROUND = 74


def ink(color, opacity=255):
    return rgba(color, max(0, min(255, round(opacity))))


def fade(t):
    # Eased endpoints keep particles from popping in or winking out.
    return sin(pi * max(0, min(1, t)))**1.55


def twinkle(layer, x, y, size, color, intensity):
    if intensity < 7:
        return
    layer.oval(x, y, size+1.4, size+1.4, ink(color, intensity*.16))
    if size >= 1.35 and intensity > 62:
        cross(layer, x, y, size, ink(color, intensity*.62))
    layer.dot(x, y, ink('#f6f8ff', intensity))


def common_petal(layer, front, action, i, count, x, y, *, style, color, side):
    # A small species-specific accent, below the volume of a rare pet.
    t = i / count
    if front or action not in ('jump', 'run'):
        return
    for n in range(2):
        life = (t + n*.42) % 1 if action == 'run' else (t - .61 - n*.09) / .28
        glow = fade(life)
        if glow <= .03:
            continue
        x0 = x + side*(16+9*life+n*3)
        y0 = min(GROUND-1, y + 16 + n*2) - life*(8 if style == 'feather' else 4)
        alpha = 88 * glow
        if style == 'dust':
            layer.oval(x0, y0, 1+life, .65, ink(color, alpha))
        elif style == 'feather':
            leaf(layer, x0, y0, .9+life*1.6, 2, ink(color, alpha), ink('#fff6d8', alpha))
        else:
            twinkle(layer, x0, y0, 1.6 if style == 'star' else 1.1, color, alpha)



def arc(layer, x, y, rx, ry, start, span, color, width=1, dash=False):
    steps = max(7, round((rx + ry) * abs(span) / 6))
    last = (x + cos(start) * rx, y + sin(start) * ry)
    for i in range(1, steps + 1):
        angle = start + span * i / steps
        point = (x + cos(angle) * rx, y + sin(angle) * ry)
        if not dash or i % 6 < 4:
            layer.line(last, point, color, width)
        last = point


def cross(layer, x, y, radius, color):
    layer.line((x - radius, y), (x + radius, y), color)
    layer.line((x, y - radius), (x, y + radius), color)


def polygon_outline(layer, points, color, width=1):
    for a, b in zip(points, points[1:] + points[:1]):
        layer.line(a, b, color, width)


def lightning(layer, points, outer, core):
    # Taper at the tips; a narrow charged core sits above a softer halo.
    last = len(points) - 2
    for j, (a, b) in enumerate(zip(points, points[1:])):
        taper = .55 + .45*sin(pi*(j + .5)/(last + 1))
        layer.line(a, b, (*outer[:3], round(outer[3] * taper * .72)), 2)
        layer.line(a, b, (*core[:3], round(core[3] * taper)))


def flame(layer, x, y, size, bend, dark, bright, hot):
    layer.poly([(x - size*.45, y+1), (x-size*.60, y-size*.42), (x-size*.18, y-size*.74),
                (x+bend, y-size*1.52), (x+size*.43, y-size*.59), (x+size*.60, y-size*.15), (x+size*.4, y+2)], dark)
    layer.poly([(x-size*.28, y+1), (x-size*.18, y-size*.48), (x+bend*.36, y-size*.91),
                (x+size*.30, y-size*.29), (x+size*.32, y+1)], bright)
    layer.poly([(x-size*.13, y+1), (x+bend*.18, y-size*.53), (x+size*.15, y+1)], hot)


def leaf(layer, x, y, phase, size, color, vein):
    dx, dy = cos(phase)*size, sin(phase)*size
    layer.poly([(x-dx, y-dy), (x+dy*.63-dx*.22, y-dx*.64-dy*.22),
                (x+dx, y+dy), (x-dy*.66+dx*.23, y+dx*.66+dy*.23)], color)
    layer.line((x-dx*.72, y-dy*.72), (x+dx*.68, y+dy*.68), vein)


def red_fox(layer, front, action, i, count, _x, y):
    if not front and action in ('run', 'jump'):
        for n in range(3):
            phase = (i / count + n*.22) % 1
            layer.line((58 + phase*12, y + 8 + n*2), (52 + phase*6, y + 9 + n*2), ink('#ed704c', 128*fade(phase)))
    if front and action == 'idle':
        twinkle(layer, 28, y-1, 1.25, '#fff0ba', 130*fade((i/count-.2)*2.3))


def penguin(layer, front, action, i, count, _x, y):
    if front or action == 'sleep':
        return
    if action == 'run':
        for n in range(5):
            phase = (i / count + n*.22) % 1
            layer.line((50+phase*24, GROUND-2+n%2), (57+phase*24, GROUND-2+n%2), ink('#9ce8fe', 150*fade(phase)))
    if action in ('run', 'jump'):
        for n in range(3):
            t = (i/count+n*.32) % 1
            twinkle(layer, 57+22*t, y+14-9*t+n*3, 1.25+t, '#a5ecff', 130*fade(t))


def panda(layer, front, action, i, count, x, _y):
    if front or action not in ('run','jump'):
        return
    t = ((2*i/count) % 1) if action == 'run' else (i/count-.70)/.30
    alpha = 155*fade(t)
    if alpha < 8:
        return
    arc(layer, x, GROUND, 7+10*t, 2.5+1.5*t, .12, 2.75, ink('#e2c8a4', alpha), dash=True)
    for n in range(3):
        layer.oval(x-3+(n-1)*(5+8*t), GROUND-1-n%2-t*5, 1.2, .8, ink('#f7dcb2', alpha*.62))


def ghost(layer, front, action, i, count, x, y):
    if action == 'sleep':
        return
    t = i/count
    for n, side in enumerate((-1, 1)):
        phase = tau*(t+n*.5)
        px = x + side*(19+2.8*cos(phase))
        py = y + 2 - 8*n + 4.5*sin(phase)
        intensity = 112+32*cos(phase)
        if front:
            life = (t+n*.5)%1
            twinkle(layer, x+side*(22+7*life), y+7-16*life, 1.32, '#d4b9ff', 105*fade(life))
            continue
        layer.oval(px, py-2, 5, 4, ink('#a988ee', intensity*.17))
        flame(layer, px, py, 2.7+.45*cos(phase), -side*1.4*sin(phase),
              ink('#4c397e', intensity), ink('#a189e9', 168), ink('#ecdcff', 202))
        if action in ('run','jump'):
            for k in range(3):
                layer.dot(px+side*(3+2*k), py+2+k, ink('#ab90eb', intensity*(.60-.14*k)))


def inferno(layer, front, action, i, count, x, y):
    phase = i / count
    if not front:
        heat = 7 if action in ('run','jump') else 4
        if action != 'sleep':
            for n in range(3):
                height = heat + sin(phase*2*pi + n*2)*2
                flame(layer, x-21-n*2, y+12-n, height, -3-n, ink('#852b2b', 180), ink('#ff7b38', 218), ink('#fff0a8', 230))
            land = (phase-.63)/.36
            if action == 'jump' and fade(land):
                arc(layer, x, GROUND, 13+13*land, 4, 0, pi, ink('#ea6535', 154*fade(land)), dash=True)
        else:
            glow = fade((phase-.23)*1.8)
            if glow > .05:
                flame(layer, x+20, y+12, 2.5+glow, 1,
                      ink('#b44928', 65*glow), ink('#fc8a43', 140*glow), ink('#ffe39b', 128*glow))
    elif action != 'sleep':
        for n in range(4):
            t = (phase + n*.237) % 1
            layer.line((x-18-18*t, y+11-19*t+n), (x-17-18*t, y+12-19*t+n), ink('#ffb553', 185*fade(t)))


def thunder(layer, front, action, i, count, x, y):
    if front:
        if action != 'sleep':
            t = i/count
            for n in range(2):
                w = (t+n*.51) % 1
                twinkle(layer, x+(-1)**n*(16+6*w), y-7-6*w, 1.7, '#b6d9ff', 192*fade(w))
        return
    if action == 'sleep':
        arc(layer, x, y+11, 13, 4, 0, 2*pi, ink('#9ba9ff', 60), dash=True)
        return
    spread = 8 if action in ('run','jump') else 0
    offset = 2.2 + 1.45*sin(tau*i/count)
    for side in (-1, 1):
        points = [(x+side*16, y+3), (x+side*(22+offset), y-4), (x+side*20, y-7),
                  (x+side*(27+spread*.5), y-11-offset)]
        lightning(layer, points, ink('#6752bc', 144), ink('#8feaff', 230))
        if spread:
            lightning(layer, [points[1], (x+side*(25+spread),y+1), (x+side*(30+spread),y-1)],
                      ink('#5354b1', 105), ink('#c0caff', 182))
    if action == 'jump':
        arc(layer, x, GROUND, 21, 4, offset*.44, 3.2, ink('#a4b9ff', 110), dash=True)


def aegis(layer, front, action, i, count, x, y):
    phase = i / count * 2*pi
    intensity = 56 + 92*(sin(phase)*.5+.5)
    if front:
        for n, (dx,dy,color) in enumerate(((4,-13,'#ffbc7c'),(11,-10,'#89d7ff'),(-1,-10,'#c8aaff'))):
            glow = fade((i/count+n*.31)%1)
            twinkle(layer, x+dx, y+dy, 1 if action == 'sleep' else 1.65, color, intensity*glow)
        return
    if action != 'sleep':
        radius = 21 + (3 if action in ('run','jump') else 0)
        points = [(x+cos(n*pi/3+phase*.12)*radius, y+sin(n*pi/3+phase*.12)*radius*.72) for n in range(6)]
        polygon_outline(layer, points, ink('#67ecdf', intensity*.8))
        impact = (i/count-.64)/.36
        if action == 'jump' and fade(impact):
            arc(layer, x, GROUND, 11+18*impact, 4+2*impact, 0, tau,
                ink('#86e6e7', 176*fade(impact)), 1, dash=True)


def moon(layer, front, action, i, count, x, y):
    phase = i / count * 2*pi
    if not front:
        arc(layer,x,y+1,24 if action!='sleep' else 19,13,phase*.25+.7,3.65,ink('#946fd5',104),2)
        arc(layer,x+5,y-3,22,15,phase*.25+.62,2.87,ink('#e6c7ff',165),1)
        if action=='jump':
            arc(layer,x+7,y-2,30,21,-1.7,3.4,ink('#b680e9',155),2,dash=True)
    else:
        for n in range(5 if action != 'sleep' else 2):
            angle = phase + n*1.39
            px, py = x+cos(angle)*(21+n), y+sin(angle)*13+n%3
            twinkle(layer, px, py, 1.15 + .50*(n % 2), '#e3b3ff', 142*fade((i/count+n*.19)%1))


# SSR materials are small hand-shaped, shaded sprites, not paths or outline rings.
# Each surface uses dark edges, a mid-tone plane, and a separate light-facing facet.
MATERIAL_FX_PETS = frozenset(('celestial-griffin', 'azure-dragon', 'netherflame-wolf', 'forest-spirit-deer'))


def material_stamp(layer, x, y, size, angle, faces, alpha):
    if alpha < 7:
        return
    co, si = cos(angle), sin(angle)
    for color, points in faces:
        layer.poly([(x+size*(u*co-v*si), y+size*(u*si+v*co)) for u,v in points], ink(color, alpha))


GOLD_FEATHER = (
    ('#824629', ((-1.2,.3),(-.43,-.42),(.36,-.51),(1.25,-.16),(.84,.24),(.42,.44),(-.17,.48),(-.47,.20))),
    ('#e8a940', ((-.94,.22),(-.34,-.3),(.40,-.38),(1.08,-.16),(.39,.33),(-.22,.31))),
    ('#ffdb73', ((-.52,.05),(-.31,-.28),(.41,-.37),(1.07,-.16),(.38,.12),(-.2,.19))),
    ('#fff1ae', ((-.38,-.11),(-.07,-.24),(.64,-.25),(.82,-.19),(.12,-.08))),
    ('#a4652f', ((-.20,.18),(.03,.13),(-.02,.41),(-.19,.39))),
    ('#ffe49b', ((-.96,.23),(-.12,.12),(.54,-.12),(.37,.02),(-.46,.25))),
)
ICE_CRYSTAL = (
    ('#345480', ((-.52,.62),(-.54,-.16),(-.06,-1.15),(.49,-.51),(.55,.35),(.13,.78))),
    ('#63b9e2', ((-.42,.52),(-.42,-.17),(-.09,-1.00),(.02,.53))),
    ('#b9f2ff', ((-.09,-1.00),(.38,-.48),(.43,.29),(.02,.53))),
    ('#4697c2', ((.02,.53),(.43,.29),(.11,.66),(-.40,.54))),
    ('#f2ffff', ((-.09,-.88),(.31,-.48),(.22,-.11),(.13,-.47))),
)
WATER_DROP = (
    ('#236eaa', ((-.55,.22),(-.07,-.78),(.50,-.02),(.57,.36),(.26,.63),(-.23,.62))),
    ('#56c8ec', ((-.39,.19),(-.07,-.60),(.38,.00),(.42,.30),(.16,.47),(-.22,.48))),
    ('#d9fcff', ((-.30,.12),(-.12,-.35),(-.08,-.07),(-.16,.24))),
)
BASALT = (
    ('#1d1433', ((-.89,-.24),(-.18,-.72),(.67,-.42),(.91,.12),(.48,.60),(-.42,.66),(-.86,.35))),
    ('#654078', ((-.79,-.22),(-.13,-.56),(.49,-.37),(.69,.07),(.29,.23),(-.49,.16))),
    ('#402348', ((-.48,.16),(.36,.18),(.69,.06),(.42,.51),(-.34,.53))),
    ('#934d94', ((-.74,-.18),(-.15,-.55),(-.22,-.31),(-.53,-.13))),
    ('#e967bc', ((-.49,-.25),(-.22,-.10),(-.02,-.17),(.22,.14),(.41,.09),(.32,.31),(.08,.23),(-.08,.02),(-.33,.08))),
    ('#ffbb8e', ((-.24,-.10),(-.04,-.12),(.07,.01),(-.03,.00),(-.21,.04))),
)
LIVING_LEAF = (
    ('#1a573d', ((-.92,.62),(-.54,-.04),(.10,-.49),(1.06,-.40),(.63,.22),(.11,.55),(-.59,.5))),
    ('#74bd57', ((-.75,.48),(-.43,-.05),(.17,-.39),(.92,-.35),(.41,.07),(-.08,.19))),
    ('#b3e279', ((-.41,.01),(.15,-.32),(.87,-.33),(.35,-.10),(-.10,.09))),
    ('#3f8d4b', ((-.71,.44),(-.01,.12),(.51,.01),(.22,.33),(-.54,.48))),
    ('#d6ed98', ((-.82,.52),(-.11,.15),(.74,-.26),(.22,.06),(-.55,.47))),
)
AMBER_SEED = (
    ('#966a2a', ((-.44,.03),(.04,-.61),(.51,-.25),(.53,.27),(.14,.61),(-.33,.50))),
    ('#eec760', ((-.29,.06),(.05,-.44),(.35,-.20),(.37,.20),(.05,.43),(-.22,.35))),
    ('#fff3a2', ((-.20,.03),(.04,-.28),(.18,-.17),(-.01,.09))),
)


def material_count(action, normal, active):
    return 1 if action == 'sleep' else active if action in ('run','jump') else normal


def griffin(layer, front, action, i, count, x, y):
    t = i/count
    for n in range(material_count(action, 3, 5)):
        if (n % 3 == 2) != front:
            continue
        u = (t+n*.217) % 1
        side = (-1)**n
        px = x + side*(15 + 16*u + 2*sin(u*tau))
        py = y - 19 + 34*u + 3*cos(n+t*tau)
        material_stamp(layer, px, py, 4.1+2.0*fade(u), side*(.10+1.55*u), GOLD_FEATHER, 225*fade(u))
        if action == 'jump' and n % 2 == 0:
            twinkle(layer, px-side*6, py-2, 1.3, '#ffd86e', 85*fade(u))


def azure(layer, front, action, i, count, x, y):
    t = i/count
    for n in range(material_count(action, 3, 6)):
        if (n % 3 == 2) != front:
            continue
        u = (t+n*.173) % 1
        sign = -1 if n%2 else 1
        px = x + sign*(17+12*u)
        py = y + 13 - 24*u + 5*cos(n*1.4+u*tau)
        kind = WATER_DROP if n in (1,3,5) else ICE_CRYSTAL
        material_stamp(layer, px, py, (4.8 if kind is ICE_CRYSTAL else 3.1)+2*fade(u),
                       sign*(-.36+1.15*u), kind, 236*fade(u))
        if n%2 and action in ('run','jump'):
            material_stamp(layer, px+sign*4, py+8, 2.1, sign*.55, WATER_DROP, 132*fade(u))


def wolf(layer, front, action, i, count, x, y):
    t = i/count
    size = 5.3 if action in ('run','jump') else 4.3
    for n in range(material_count(action, 3, 5)):
        if (n % 3 == 2) != front:
            continue
        u = (t+n*.205)%1
        px = x + (11+18*u+2*(n%3)) * (-1 if n == 4 else 1)
        py = y + 13 - 25*u + 3*(n%3)
        visible = fade(u)
        material_stamp(layer, px, py, size*(.7+.43*visible), n*.70+2*u, BASALT, 248*visible)
        if n%2 and visible > .24:
            layer.oval(px+5, py-2, 1.15, .75, ink('#fc9a81', 144*visible))


def deer(layer, front, action, i, count, x, y):
    t = i/count
    for n in range(material_count(action, 4, 6)):
        if (n % 3 == 2) != front:
            continue
        u = (t+n*.179)%1
        side = (-1)**n
        px = x + side*(16+13*u+2*cos(tau*u))
        py = y + 14 - 27*u + 4*cos(n+u*tau)
        kind = AMBER_SEED if n%3 == 2 else LIVING_LEAF
        material_stamp(layer, px, py, (3.1 if kind is AMBER_SEED else 4.7)+1.2*fade(u),
                       side*(-.4+2*u), kind, 230*fade(u))
        if action == 'jump' and n%3==0:
            burst=(t-.65)/.35
            if 0 < burst < 1:
                material_stamp(layer,x+side*(13+11*burst),GROUND-2-8*burst,3+burst,side*burst,
                               LIVING_LEAF,148*fade(burst))


PET_EFFECTS = {
    'orange-cat': partial(common_petal, style='dust', color='#efc090', side=1),
    'shiba': partial(common_petal, style='glint', color='#ffeab4', side=-1),
    'little-chick': partial(common_petal, style='feather', color='#ffce69', side=1),
    'bunny': partial(common_petal, style='star', color='#efb5df', side=1),
    'red-fox':red_fox, 'frost-penguin':penguin, 'kung-fu-panda':panda, 'ghost-orb':ghost,
    'inferno-dragon':inferno, 'thunder-spirit':thunder, 'aegis-turtle':aegis, 'moonshadow-fox':moon,
    'celestial-griffin':griffin, 'azure-dragon':azure, 'netherflame-wolf':wolf, 'forest-spirit-deer':deer,
}
