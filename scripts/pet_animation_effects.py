"""Per-pet pixel effects, composited into the animation frames."""
from math import cos, pi, sin
from pet_animation_pixels import rgba

GROUND = 74


def ink(color, opacity=255):
    return rgba(color, max(0, min(255, round(opacity))))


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
    for a, b in zip(points, points[1:]):
        layer.line(a, b, outer, 3)
        layer.line(a, b, core)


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
            phase = ((i + n*2) % count) / count
            layer.line((58 + phase*12, y + 8 + n*2), (52 + phase*6, y + 9 + n*2), ink('#ed704c', 120*(1-phase)))
    if front and action == 'idle' and i == 2:
        layer.dot(28, y - 1, ink('#fff0ba', 225))


def penguin(layer, front, action, i, count, _x, y):
    if front or action == 'sleep':
        return
    if action == 'run':
        for n in range(5):
            phase = ((i + n*2) % count) / count
            layer.line((50+phase*24, GROUND-2+n%2), (57+phase*24, GROUND-2+n%2), ink('#9ce8fe', 135*(1-phase)))
    if action in ('run', 'jump') and i % 2 == 0:
        cross(layer, 61+i, y+11+i%3, 1, ink('#ccf1ff', 180))


def panda(layer, front, action, i, _count, _x, _y):
    if front or (action, i) not in [('idle',3),('run',3),('run',7),('jump',8),('jump',9)]:
        return
    width = 13 if action == 'jump' else 7
    arc(layer, 43, GROUND+1, width, 3, .12, 2.75, ink('#e2c8a4', 135), dash=True)
    for n in range(3):
        layer.oval(48+4*n, GROUND-1-n%2, 1.3, 1, ink('#e8c4a6', 95-17*n))


def ghost(layer, front, action, i, count, x, y):
    if front or action == 'sleep':
        return
    phase = i / count * 2*pi
    for n in range(2):
        px = x + (-20 if n == 0 else 18) + cos(phase+n*pi)*3
        py = y + 7 - 14*n + sin(phase+n*pi)*5
        flame(layer, px, py, 2.8, cos(phase+n)*2, ink('#543d88', 125), ink('#9971d9', 174), ink('#dfc6ff', 190))
        if action in ('run','jump'):
            layer.line((px+2, py+2), (px+9, py+3), ink('#9c78dd', 105))


def inferno(layer, front, action, i, count, x, y):
    phase = i / count
    if not front:
        heat = 7 if action in ('run','jump') else 4
        if action != 'sleep':
            for n in range(3):
                height = heat + sin(phase*2*pi + n*2)*2
                flame(layer, x-21-n*2, y+12-n, height, -3-n, ink('#852b2b', 180), ink('#ff7b38', 218), ink('#fff0a8', 230))
            if action == 'jump' and i >= count-3:
                arc(layer, x, GROUND, 16+i, 4, 0, pi, ink('#ea6535', 200-i*9), dash=True)
        elif i in (1, 2, 3, 6):
            flame(layer, x+19, y+12, 3, 2, ink('#b44928', 95), ink('#fc8a43', 175), ink('#ffe39b', 160))
    elif action != 'sleep':
        for n in range(4):
            t = (phase + n*.237) % 1
            layer.line((x-18-18*t, y+11-19*t+n), (x-17-18*t, y+12-19*t+n), ink('#ffb553', 220*(1-t)))


def thunder(layer, front, action, i, count, x, y):
    if front:
        if action != 'sleep' and i % 3 != 1:
            cross(layer, x+8+(i*7)%13, y-10+i%3, 1.6, ink('#ecfdff', 215))
        return
    if action == 'sleep':
        arc(layer, x, y+11, 13, 4, 0, 2*pi, ink('#9ba9ff', 60), dash=True)
        return
    spread = 8 if action in ('run','jump') else 0
    offset = i % 4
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
            if (i+n) % 3 != 0:
                cross(layer,x+dx,y+dy, 1 if action == 'sleep' else 2,ink(color,intensity))
        return
    if action != 'sleep':
        radius = 21 + (3 if action in ('run','jump') else 0)
        points = [(x+cos(n*pi/3+phase*.12)*radius, y+sin(n*pi/3+phase*.12)*radius*.72) for n in range(6)]
        polygon_outline(layer, points, ink('#67ecdf', intensity*.8))
        if action == 'jump' and i >= count-3:
            wave = 11 + (i-count+3)*7
            arc(layer, x, GROUND, wave, 5, 0, 2*pi, ink('#86e6e7', 230-(i-count+3)*54), 2, dash=True)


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
            cross(layer,px,py,1+n%2,ink('#f6d1ff',130+65*max(0,sin(angle))))


def griffin(layer, front, action, i, count, x, y):
    phase = i / count * 2*pi
    flight = action in ('run','jump')
    if not front:
        radius = 28 if flight else 24
        arc(layer,x,y+4,radius,15,phase*.26,2*pi,ink('#dbac68',83 if action=='sleep' else 134),3)
        arc(layer,x,y+4,radius,15,phase*.26+1.1,3.7,ink('#fff1b4',198),1,dash=True)
        if flight:
            arc(layer,x+2,y-5,34,22,-1.8,.65+phase*.27,ink('#fff5db',165),2)
            arc(layer,x-1,GROUND,25,6,.12,2*pi,ink('#ffc771',118),1,dash=True)
    else:
        for n in range(8 if flight else 5):
            fall=(i/count+n*.137)%1
            px=x+(n%2*2-1)*(16+fall*(17 if flight else 9))
            py=y-15+fall*39
            alpha=(1-fall)*225
            if n%2 == 0:
                leaf(layer,px,py,phase*.35+n,2.6,ink('#fff0b1',alpha),ink('#ffffef',alpha))
            else:
                cross(layer,px,py,1+n%3,ink('#ffdd85',alpha))


def azure(layer, front, action, i, count, x, y):
    phase = i / count * 2*pi
    swift = action in ('run', 'jump')
    if not front:
        for band in range(3 if swift else 2):
            points = [(x-34+s*4,y+(band-1)*6+sin(s*.43-phase)*(10+band*2)) for s in range(18)]
            lightning(layer,points,ink('#3b89be',90+band*23),ink('#92ddf0',155+band*17))
        if swift:
            arc(layer,x-2,y+2,36,24,phase*.22-1.8,3.1,ink('#b4f8ff',170),2,dash=True)
        for n in range(3):
            px,py=x+(-1)**n*(15+n*4)+cos(phase+n)*6,y+18+n%2*4
            arc(layer,px,py,5+n*2,2.5,0,1.8*pi,ink('#6cb3e6',90+n*11),dash=True)
    else:
        for n in range(6 if swift else 4):
            angle=phase+n*pi/3
            px,py=x+cos(angle)*30,y+sin(angle)*22
            layer.line((px,py),(px+2,py-1),ink('#c2f5ff',150+n*11))


def wolf(layer, front, action, i, count, x, y):
    phase = i / count
    swift = action in ('run','jump')
    if not front:
        arc(layer,x+3,GROUND,27 if swift else 20,6,.18,2.9,ink('#633397',155),4)
        for n in range(7 if swift else 4):
            seed=(phase+n*.163)%1
            size=(6 if swift else 4)+(1-seed)*6
            bend=4+seed*5
            px=min(93-max(size*.60,bend),x+4+n*(4 if swift else 3)+seed*(11 if swift else 5))
            flame(layer,px,y+10-n%3*4,size,bend,ink('#2e174a',202),ink('#8944c1',206),ink('#da90ff',224))
        if swift:
            arc(layer,x+10,y+3,33,21,-1.6,2.7,ink('#ac5bee',155),2,dash=True)
    else:
        for n in range(6 if swift else 3):
            seed=(phase+n*.178)%1
            px,y0=x+14+seed*26,y+10-seed*23+n%3*4
            layer.line((px,y0),(min(93,px+3+4*seed),y0-2),ink('#df9bff',215*(1-seed)),1)


def deer(layer, front, action, i, count, x, y):
    phase=i/count*2*pi
    fast=action in ('run','jump')
    if not front:
        arc(layer,x,GROUND,25 if fast else 19,6,phase*.33,2*pi,ink('#70af68',122),2,dash=True)
        if fast:
            arc(layer,x+7,y+4,32,19,-.5+phase*.22,3.6,ink('#99e8a0',142),2)
        for side in (-1,1):
            for n in range(3):
                px=x+side*(10+n*6)
                layer.line((x+side*6,GROUND+1),(px,GROUND-2-n*1.2),ink('#315f4e',135+n*29))
    else:
        for n in range(8 if fast else 4):
            angle=phase*.7+n*.73
            px,py=x+cos(angle)*(24+n*.7),y+sin(angle)*(17+n*.4)
            if n%3:
                leaf(layer,px,py,angle+n,3 if fast else 2.6,ink('#6bd288',182),ink('#d8f7ac',211))
            else:
                cross(layer,px,py,1.7,ink('#dbffa9',210))


PET_EFFECTS = {
    'red-fox':red_fox, 'frost-penguin':penguin, 'kung-fu-panda':panda, 'ghost-orb':ghost,
    'inferno-dragon':inferno, 'thunder-spirit':thunder, 'aegis-turtle':aegis, 'moonshadow-fox':moon,
    'celestial-griffin':griffin, 'azure-dragon':azure, 'netherflame-wolf':wolf, 'forest-spirit-deer':deer,
}
