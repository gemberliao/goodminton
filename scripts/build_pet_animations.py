"""Bake Goodminton's authored motion into transparent pixel atlases.

Run with python -B scripts/build_pet_animations.py. Original PNGs and SVG
portraits stay in place. This only writes animation-v2.png and playback data.
"""
import argparse
import json
from math import cos, radians, sin, tau
from pathlib import Path

from pet_animation_choreography import ACTIONS, ARTICULATIONS, CHOREOGRAPHY
from pet_animation_effects import GROUND, PET_EFFECTS
from pet_animation_pixels import Surface, extract_cells, rgba

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public/assets/pets'
METADATA = ROOT / 'src/components/pets/petAnimations.json'
CELL = 96
COLUMNS = 12
PAD_X = 16
PAD_Y = GROUND - 52

# Horizontal and vertical compression around the feet for resting poses.
REST_SHAPES = {
    'orange-cat': (.9, .75), 'shiba': (1.08, .69), 'little-chick': (.88, .72),
    'bunny': (1.06, .73), 'red-fox': (.90, .74), 'frost-penguin': (.92, .92),
    'kung-fu-panda': (1.04, .86), 'ghost-orb': (.77, .78),
    'inferno-dragon': (1.03, .74), 'thunder-spirit': (.87, .86),
    'aegis-turtle': (.96, .86), 'moonshadow-fox': (.94, .73),
    'celestial-griffin': (1.01, .77), 'azure-dragon': (.80, .82),
    'netherflame-wolf': (1.09, .69), 'forest-spirit-deer': (1.02, .76),
}

REST_BENDS = {
    'orange-cat': ((48, 38, 13, 15, -6, 10), (23, 43, 15, 12, 1, 3)),
    'shiba': ((20, 30, 19, 15, -3, 7), (48, 34, 9, 11, -2, 4)),
    'little-chick': ((35, 21, 13, 17, -2, 8), (24, 32, 11, 12, 4, 5)),
    'bunny': ((34, 21, 14, 18, 12, 13), (25, 37, 12, 11, 1, 4)),
    'red-fox': ((46, 38, 12, 13, -5, 6), (18, 34, 16, 13, -3, 7)),
    'frost-penguin': ((28, 26, 18, 14, -2, 3),),
    'kung-fu-panda': ((30, 28, 17, 14, 0, 5), (32, 44, 18, 12, -1, 2)),
    'ghost-orb': ((43, 45, 16, 9, -5, -3),),
    'inferno-dragon': ((19, 30, 17, 13, 7, 8), (43, 26, 12, 15, 1, 10)),
    'thunder-spirit': ((18, 34, 9, 12, 2, 4), (48, 35, 9, 12, -4, 5)),
    'aegis-turtle': ((20, 44, 11, 9, 5, -2),),
    'moonshadow-fox': ((49, 35, 15, 13, -6, 8), (18, 33, 14, 13, 1, 6)),
    'celestial-griffin': ((47, 25, 18, 18, -5, 13), (19, 29, 14, 14, -3, 7)),
    'azure-dragon': ((50, 36, 16, 15, -12, -6), (20, 26, 11, 17, 4, 8)),
    'netherflame-wolf': ((17, 39, 16, 10, -3, 4), (49, 38, 13, 15, -2, 6)),
    'forest-spirit-deer': ((18, 23, 16, 18, 3, 10), (40, 46, 14, 10, -3, -4)),
}

DASH_TRAILS = {
    'thunder-spirit': (rgba('#8785ef'), (6, 12)),
    'azure-dragon': (rgba('#68c8f0'), (6, 12)),
    'moonshadow-fox': (rgba('#c39bf1'), (5,)),
    'netherflame-wolf': (rgba('#a155df'), (5, 11)),
}

FACES = {
    'orange-cat': ((19, 32), (34, 32)), 'shiba': ((18, 28), (28, 28)),
    'little-chick': ((24, 30), (34, 30)), 'bunny': ((19, 36), (30, 36)),
    'red-fox': ((14, 33), (22, 33)), 'frost-penguin': ((24, 29), (34, 29)),
    'kung-fu-panda': ((22, 31), (37, 31)), 'ghost-orb': ((26, 33), (35, 33)),
    'inferno-dragon': ((43, 29),), 'thunder-spirit': ((27, 40), (37, 40)),
    'aegis-turtle': ((20, 43),), 'moonshadow-fox': ((19, 33),),
    'celestial-griffin': ((20, 29),), 'azure-dragon': ((18, 34),),
    'netherflame-wolf': ((19, 39),), 'forest-spirit-deer': ((21, 34),),
}

BLINK_FRAME = {
    'orange-cat': 3, 'shiba': 4, 'little-chick': 4, 'bunny': 2,
    'red-fox': 4, 'frost-penguin': 3, 'kung-fu-panda': 5, 'ghost-orb': 4,
    'inferno-dragon': 6, 'thunder-spirit': 4, 'aegis-turtle': 6,
    'moonshadow-fox': 5, 'celestial-griffin': 7, 'azure-dragon': 7,
    'netherflame-wolf': 4, 'forest-spirit-deer': 6,
}


def sample(points, frame):
    return points[frame] if len(points) > 1 else points[0]


def rig_field(parts):
    """Smooth overlapping local influences avoid visible seams at the joints."""
    field = []
    for y in range(64):
        row = []
        for x in range(64):
            dx = dy = 0
            for cx, cy, rx, ry, gain_x, gain_y in parts:
                radius = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
                if radius < 1:
                    weight = (1 - radius) ** 1.5
                    dx += gain_x * weight
                    dy += gain_y * weight
            row.append((dx, dy))
        field.append(row)
    return field


def paint_face(layer, source, pet_id, action, index):
    # Recolour the eye pixels in their own local neighborhood. Masking to the
    # darkest pixels avoids painting eyelids on the surrounding feathers.
    if action == 'sleep' or (action == 'idle' and index == BLINK_FRAME[pet_id]):
        for eye_x, eye_y in FACES[pet_id]:
            for x in range(eye_x - 2, eye_x + 3):
                for y in range(eye_y - 2, eye_y + 3):
                    pixel = source[y][4*x:4*x + 4]
                    rim = source[y - 3][4*x:4*x + 4]
                    if pixel[3] and rim[3] and sum(pixel[:3]) + 70 < sum(rim[:3]):
                        if y != eye_y + 1:
                            layer.dot(x, y, rim)
                        elif abs(x - eye_x) <= 1:
                            layer.dot(x, y, pixel)
    if pet_id == 'shiba' and action == 'idle' and index in (1, 2, 4):
        layer.oval(23, 37, 2.0, 1.4 if index == 2 else 1, rgba('#b5545c'))
        layer.dot(23, 37, rgba('#ec8588'))
    if pet_id == 'bunny' and action == 'idle' and index in (1, 3, 4):
        layer.dot(18, 38 + index % 2, rgba('#e596ad'))


def sleep_details(layer, pet_id, index):
    # These occluding details sit on the source art before the pose is applied.
    if pet_id == 'orange-cat':
        layer.line((43, 48), (37, 52), rgba('#a35f38'), 4)
        layer.line((37, 51), (28, 51 + index % 2), rgba('#dc984b'), 4)
        layer.line((28, 51), (22, 48), rgba('#f6bd72'), 3)
    elif pet_id == 'red-fox':
        layer.line((48, 38), (44, 50), rgba('#9d4c40'), 7)
        layer.line((44, 49), (31, 51), rgba('#d97b5b'), 6)
        layer.line((32, 51), (23, 47), rgba('#f1d7b7'), 4)
    elif pet_id == 'moonshadow-fox':
        for n in range(3):
            layer.line((48 + n*2, 36 + n), (44 + n, 49 + n), rgba('#aa8da9'), 3)
            layer.line((44 + n, 49 + n), (29 + n*2, 52 + n%2), rgba('#f4ddeb'), 3)
    elif pet_id == 'aegis-turtle':
        layer.poly([(14, 40), (22, 35), (31, 39), (32, 51), (22, 53), (14, 49)], rgba('#3a4367'))
        layer.line((15, 40), (24, 36), rgba('#687597'), 2)
        layer.line((16, 49), (23, 52), rgba('#506185'), 2)


def motion_art(pet_id, source, action, index, clip, facing, feature, feet, rest):
    logical = Surface(64, 64)
    logical.paste(0, 0, source)
    paint_face(logical, source, pet_id, action, index)
    if action == 'sleep':
        sleep_details(logical, pet_id, index)

    rise = clip.rise[index]
    gesture = sample(clip.gesture, index)
    forward = -1 if facing == 'left' else 1
    theta = radians(sample(clip.lean, index) * forward)
    pivot_x = PAD_X + 32 + sample(clip.advance, index) * forward
    pivot_y = GROUND - rise
    scale_x = scale_y = 1
    if action == 'sleep':
        scale_x, scale_y = REST_SHAPES[pet_id]
        scale_y += sin(tau * index / clip.frames) * .036
    elif action == 'jump':
        # Anticipation, extension, and landing use different proportions.
        scale_y = .86 if rise < -1 else 1 + min(max(rise, 0), 18) * .008
        scale_x = 1.06 if rise < -1 else .98
    elif action == 'run' and pet_id == 'frost-penguin':
        scale_y = max(.59, .86 + rise * .04)
        scale_x = 1.08
    elif action == 'run' and pet_id in ('orange-cat', 'red-fox', 'netherflame-wolf'):
        scale_x = 1 + max(0, gesture) * .009
        scale_y = .90 + max(rise, 0) * .018

    frame = Surface(CELL, CELL)
    effect = PET_EFFECTS.get(pet_id)
    # Sprite and effect anchor share the authored root, without moving the CSS box.
    effect_y = pivot_y - 13
    if effect:
        effect(frame, False, action, index, clip.frames, pivot_x, effect_y)
    co, si = cos(theta), sin(theta)
    leg_amount = gesture if action in ('walk', 'run', 'jump') else 0
    if action == 'run' and pet_id == 'frost-penguin':
        leg_amount *= .27
    silhouette = Surface(CELL, CELL)
    for y in range(1, CELL-1):
        for x in range(1, CELL-1):
            dx, dy = x - pivot_x, y - pivot_y
            sx = (dx * co + dy * si) / scale_x + 32
            sy = (-dx * si + dy * co) / scale_y + 52
            # The final look-up uses inverse nearest-neighbor sampling.
            # Clamping the influence grid allows extremities to move out of its
            # original envelope without wrapping into the opposing side.
            ix = max(0, min(63, round(sx)))
            iy = max(0, min(63, round(sy)))
            fx, fy = feature[iy][ix]
            lx, ly = feet[iy][ix]
            px = round(sx - gesture * fx - leg_amount * lx)
            py = round(sy - gesture * fy - leg_amount * ly)
            if action == 'sleep':
                rx, ry = rest[iy][ix]
                px -= round(rx)
                py -= round(ry)
            if 0 <= px < 64 and 0 <= py < 64:
                color = logical.rows[py][4*px:4*px+4]
                if color[3]:
                    silhouette.dot(x, y, color)
    if action == 'run' and pet_id in DASH_TRAILS:
        tint, offsets = DASH_TRAILS[pet_id]
        for distance in reversed(offsets):
            for y, row in enumerate(silhouette.rows):
                for x in range(1, CELL-1):
                    alpha = row[x*4+3] * (16 - distance) // 29
                    if alpha and 0 < x-distance*forward < CELL-1:
                        frame.dot(x-distance*forward, y+distance//6, (*tint[:3], alpha))
    frame.paste(0, 0, silhouette.rows)
    if effect:
        effect(frame, True, action, index, clip.frames, pivot_x, effect_y)
    return frame.rows


def build_pet(pet_id, photo, source_manifest):
    source_clips = extract_cells(ASSETS / photo['sheetPng'], source_manifest['columns'], source_manifest['rows'],
                                 source_manifest['cellWidth'], 4)
    sheet = Surface(CELL * COLUMNS, CELL * len(ACTIONS))
    feature = rig_field(ARTICULATIONS[pet_id]['feature'])
    feet = rig_field(ARTICULATIONS[pet_id]['feet'])
    rest = rig_field(REST_BENDS[pet_id])
    out_animations = {}
    for row, action in enumerate(ACTIONS):
        clip = CHOREOGRAPHY[pet_id][row]
        assert clip.frames <= COLUMNS
        for frame_index in range(clip.frames):
            if action in ('walk', 'run') and pet_id not in ('ghost-orb', 'thunder-spirit', 'azure-dragon', 'frost-penguin'):
                image = source_clips[row][frame_index * 6 // clip.frames]
            else:
                image = source_clips[0][0]
            frame = motion_art(pet_id, image, action, frame_index, clip, photo['nativeFacing'], feature, feet, rest)
            sheet.paste(CELL * frame_index, CELL * row, frame)
        out_animations[action] = {'row': row, 'frameCount': clip.frames, 'frameDurationMs': clip.ms, 'loop': action != 'jump'}
    relative_path = str(Path(photo['sheetPng']).with_name('animation-v2.png').as_posix())
    sheet.save(ASSETS / relative_path)
    return {'sheetPng': relative_path, 'animations': out_animations}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pet', choices=tuple(CHOREOGRAPHY), help='Rebuild only one pet during art review')
    args = parser.parse_args()
    pack = json.loads((ASSETS / 'manifest.json').read_text(encoding='utf-8'))
    assert pack['pets'].keys() == CHOREOGRAPHY.keys()
    pets = {key: photo for key, photo in pack['pets'].items() if not args.pet or args.pet == key}
    data = json.loads(METADATA.read_text(encoding='utf-8')) if args.pet and METADATA.exists() else {
        'columns': COLUMNS, 'rows': len(ACTIONS), 'cellSize': CELL, 'pets': {},
    }
    for key, photo in pets.items():
        data['pets'][key] = build_pet(key, photo, pack)
        print(key, [clip.frames for clip in CHOREOGRAPHY[key]], flush=True)
    METADATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
