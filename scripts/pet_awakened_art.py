"""Pixel equipment for awakened companions; drawn before rigging so it moves with the pet."""
from pet_animation_pixels import rgba

# focus: face anchor; shape and palette are assigned per pet, not per rarity.
FORMS = {
    'orange-cat': ((25,32), 'scarf', '#681e38', '#d94b47', '#ffe59f'),
    'shiba': ((22,28), 'helm', '#4a294a', '#df8354', '#ffe7a6'),
    'little-chick': ((28,30), 'crest', '#714233', '#ed9a26', '#fff5ad'),
    'bunny': ((24,36), 'visor', '#482e5e', '#ae6ad1', '#fdd5ff'),
    'red-fox': ((20,33), 'scarf', '#363044', '#da644a', '#ffc682'),
    'frost-penguin': ((29,29), 'helm', '#203e69', '#599fcf', '#d8fbff'),
    'kung-fu-panda': ((29,31), 'crest', '#463041', '#de8058', '#ffdb91'),
    'ghost-orb': ((30,33), 'halo', '#412e6e', '#9974db', '#f3e3ff'),
    'inferno-dragon': ((43,29), 'horns', '#561e37', '#df6137', '#ffdc78'),
    'thunder-spirit': ((32,40), 'visor', '#3e3877', '#8d85ef', '#d9fcff'),
    'aegis-turtle': ((20,43), 'guard', '#184d58', '#29b6a0', '#c1fff0'),
    'moonshadow-fox': ((19,33), 'halo', '#54336f', '#ba87e6', '#ffe5ff'),
    'celestial-griffin': ((20,29), 'crest', '#694632', '#d9a94f', '#fff5be'),
    'azure-dragon': ((18,34), 'horns', '#23466c', '#67bfe6', '#d3fcff'),
    'netherflame-wolf': ((19,39), 'guard', '#3a224f', '#ac57d9', '#ffc09f'),
    'forest-spirit-deer': ((21,34), 'halo', '#345e37', '#7ac569', '#ecf5a9'),
}


def paint_form(canvas, pet_id, action):
    (x,y), shape, shadow, middle, sheen = FORMS[pet_id]
    colors=tuple(map(rgba,(shadow,middle,sheen)))

    def plane(coords, tint, ox=x, oy=y):
        canvas.poly([(ox+u,oy+v) for u,v in coords], colors[tint])

    if shape == 'scarf':
        plane([(-9,5),(5,5),(10,9),(7,13),(-8,10)],0)
        plane([(-9,5),(5,5),(10,8),(6,10),(-8,8)],1)
        plane([(3,7),(8,7),(17,11),(12,14),(8,11)],1)
        plane([(-5,6),(-1,6),(0,9),(-3,10)],2)
    elif shape == 'helm':
        plane([(-10,1),(-10,-7),(-6,-13),(3,-15),(10,-9),(12,-2),(5,-4),(-6,-4)],0)
        plane([(-8,-3),(-8,-8),(-4,-12),(5,-13),(9,-8),(7,-5),(-6,-5)],1)
        plane([(-5,-10),(1,-12),(5,-11),(2,-9),(-4,-8)],2)
    elif shape == 'crest':
        plane([(-9,-4),(-11,-11),(-5,-9),(-1,-16),(4,-10),(11,-12),(8,-4)],0)
        plane([(-7,-5),(-7,-9),(-3,-8),(-1,-13),(3,-8),(8,-9),(6,-5)],1)
        plane([(-3,-7),(0,-11),(3,-7),(0,-5)],2)
    elif shape == 'visor':
        plane([(-11,-3),(-7,-7),(7,-7),(11,-4),(9,2),(5,3),(-7,3),(-10,0)],0)
        plane([(-8,-4),(8,-4),(7,0),(-7,0)],1)
        plane([(-7,-3),(1,-3),(-3,-1),(-7,-1)],2)
    elif shape == 'horns':
        for sign in (-1,1):
            plane([(sign*u,v) for u,v in [(4,-4),(4,-9),(8,-14),(9,-19),(13,-14),(11,-8),(8,-4)]],0)
            plane([(sign*u,v) for u,v in [(5,-6),(6,-10),(9,-16),(11,-13),(8,-8)]],1)
            plane([(sign*u,v) for u,v in [(7,-11),(9,-16),(10,-14),(8,-10)]],2)
        plane([(-4,-6),(0,-10),(4,-6),(0,-3)],2)
    elif shape == 'guard':
        side = 36 if pet_id=='aegis-turtle' else x+13
        h = y-3
        for off in (-5,4,13):
            plane([(-5,-2),(-2,-8),(4,-6),(5,0),(0,5),(-4,3)],0,side+off,h)
            plane([(-3,-2),(-1,-6),(3,-4),(3,0),(0,3)],1,side+off,h)
            plane([(-2,-3),(-1,-6),(1,-4),(0,-2)],2,side+off,h)
    else:  # A floating crown of solid facets, rather than a flat recolor.
        for dx,dy in [(-8,-11),(0,-15),(8,-11)]:
            plane([(0,-4),(4,0),(0,4),(-4,0)],0,x+dx,y+dy)
            plane([(0,-3),(3,0),(0,3),(-3,0)],1,x+dx,y+dy)
            plane([(0,-3),(0,2),(-2,0)],2,x+dx,y+dy)

    # Four expanded silhouettes for the first showcase batch.
    if pet_id=='orange-cat':
        plane([(3,8),(10,6),(13,10),(9,14),(4,12)],0)
        plane([(6,8),(9,8),(11,10),(8,12),(5,10)],2)
    elif pet_id=='frost-penguin':
        plane([(-11,4),(-5,5),(3,5),(12,2),(11,12),(4,15),(-6,14)],0)
        plane([(-9,6),(-4,7),(4,7),(9,5),(8,11),(3,13),(-5,12)],1)
        plane([(-2,7),(2,7),(4,9),(1,12),(-2,10)],2)
    elif pet_id=='aegis-turtle':
        plane([(-8,5),(-5,-1),(0,-3),(4,1),(3,6),(-2,9),(-7,8)],1)
        plane([(-2,1),(1,2),(1,5),(-2,7),(-4,5)],2)
    elif pet_id=='azure-dragon':
        for ox,oy in [(30,35),(38,32),(46,36),(51,43)]:
            plane([(-4,2),(0,-5),(5,-2),(1,5)],0,ox,oy)
            plane([(-2,1),(0,-4),(3,-2),(0,3)],1,ox,oy)
            plane([(0,-4),(1,-2),(-1,1)],2,ox,oy)

    if action=='jump':
        # One-shot pose adds small material flakes, leaving faces untouched.
        for ox,oy in ((x-12,y-9),(x+12,y-12),(x+17,y-4)):
            plane([(-2,0),(0,-3),(2,0),(0,2)],2,ox,oy)
