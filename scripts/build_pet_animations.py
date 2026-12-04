"""Bake Goodminton's authored motion into transparent pixel atlases.

Run with python -B scripts/build_pet_animations.py. Original PNGs and SVG
portraits stay in place. This writes versioned animation atlases and playback data.
"""
import argparse
import json
from math import cos, floor, radians, sin, tau
from pathlib import Path

from pet_awakened_art import paint_form
from pet_animation_choreography import ACTIONS, ARTICULATIONS, CHOREOGRAPHY
from pet_animation_effects import GROUND, MATERIAL_FX_PETS, PET_EFFECTS
from pet_animation_pixels import Surface, extract_cells, rgba

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public/assets/pets'
METADATA = ROOT / 'src/components/pets/petAnimations.json'
CELL = 96
SUBFRAMES = 2
COLUMNS = 12 * SUBFRAMES

# Rest changes posture rather than resizing the whole character. Breathing is
# a local displacement around the torso; ears, eyes and planted feet keep shape.
REST_TORSOS = {
    'orange-cat': (34, 41), 'shiba': (38, 42), 'little-chick': (31, 41),
    'bunny': (33, 45), 'red-fox': (36, 44), 'frost-penguin': (31, 41),
    'kung-fu-panda': (31, 42), 'ghost-orb': (32, 39),
    'inferno-dragon': (30, 42), 'thunder-spirit': (32, 39),
    'aegis-turtle': (36, 39), 'moonshadow-fox': (35, 42),
    'celestial-griffin': (35, 40), 'azure-dragon': (34, 41),
    'netherflame-wolf': (33, 44), 'forest-spirit-deer': (35, 42),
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


def sample(points, phase, loop):
    # Cubic in-betweens stop at direction changes and never overshoot poses.
    if len(points) == 1:
        return points[0]
    i = floor(phase)
    t = phase - i

    def at(k):
        return points[k % len(points) if loop else min(max(k, 0), len(points) - 1)]

    prev, a, b, following = (at(k) for k in (i-1, i, i+1, i+2))
    delta = b - a

    def tangent(x, y):
        return 2*x*y/(x+y) if x*y > 0 else 0

    return (a + (3*t*t - 2*t*t*t)*delta
            + t*(1-t)**2*tangent(a-prev, delta)
            - t*t*(1-t)*tangent(delta, following-b))


def phase_for(clip, action, frame):
    if action == 'jump':
        # One-shot animations arrive on the last pose, never wrap to takeoff.
        return frame * (clip.frames - 1) / (clip.frames * SUBFRAMES - 1)
    return frame / SUBFRAMES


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


def motion_art(pet_id, source, action, index, clip, facing, feature, feet, rest, awakened=False):
    logical = Surface(64, 64)
    logical.paste(0, 0, source)
    frame_count = clip.frames * SUBFRAMES
    phase = phase_for(clip, action, index)
    keyframe = min(clip.frames - 1, floor(phase + .5))
    paint_face(logical, source, pet_id, action, keyframe)
    if action == 'sleep':
        sleep_details(logical, pet_id, 0)

    loop = action != 'jump'
    if awakened:
        paint_form(logical, pet_id, action)
    rise, lean, gesture, advance = (sample(track, phase, loop) for track in (
        clip.rise, clip.lean, clip.gesture, clip.advance))
    forward = -1 if facing == 'left' else 1
    breath = 0
    if action == 'sleep':
        # A gentle nod plus a slow breath, not a full-body bob or squash.
        rise *= .35
        lean *= .72
        gesture *= .46
        breath = 1.45 * (.5 - .5*cos(tau * index / frame_count))
    theta = radians(lean * forward)
    pivot_x = CELL / 2 + advance * forward
    pivot_y = GROUND - rise
    scale_x = scale_y = 1
    if action == 'jump':
        # Anticipation and landing blend gradually instead of crossing a threshold.
        load = min(max(-rise, 0), 5) / 5
        scale_y += min(max(rise, 0), 18) * .004 - .075 * load
        scale_x += .045 * load
    elif action == 'run' and pet_id == 'frost-penguin':
        # Belly slide uses a low anchor and lean, not a crushed sprite.
        scale_y = .97 + min(rise, 0) * .012
        scale_x = 1.025
    elif action == 'run' and pet_id in ('orange-cat', 'red-fox', 'netherflame-wolf'):
        scale_x = 1 + max(0, gesture) * .006
        scale_y = .965 + rise * .009

    frame = Surface(CELL, CELL)
    effect = PET_EFFECTS.get(pet_id)
    # Sprite and effect anchor share the authored root, without moving the CSS box.
    effect_y = pivot_y - 13
    if effect:
        if action == 'sleep':
            rest_fx = Surface(CELL, CELL)
            effect(rest_fx, False, action, index, frame_count, pivot_x, effect_y)
            for row in rest_fx.rows:
                row[3::4] = bytes(round(a * .37) for a in row[3::4])
            frame.paste(0, 0, rest_fx.rows)
        else:
            effect(frame, False, action, index, frame_count, pivot_x, effect_y)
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
            sx -= gesture * fx + leg_amount * lx
            sy -= gesture * fy + leg_amount * ly
            if action == 'sleep':
                rx, ry = rest[iy][ix]
                sx -= .54 * rx
                sy -= .56 * ry
                tx, ty = REST_TORSOS[pet_id]
                radius = ((ix - tx) / 16)**2 + ((iy - ty) / 12)**2
                if radius < 1:
                    sy += breath * (1 - radius)**1.4
            px, py = round(sx), round(sy)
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
    if effect and action != 'sleep':
        accent_fx = Surface(CELL, CELL)
        effect(accent_fx, True, action, index, frame_count, pivot_x, effect_y)
        # Foreground sparkles sit around the silhouette, never on opaque face/body pixels.
        for y, row in enumerate(accent_fx.rows):
            solid = silhouette.rows[y]
            row[3::4] = bytes(a*(255-mask)//255 for a, mask in zip(row[3::4], solid[3::4]))
        frame.paste(0, 0, accent_fx.rows)
    if action == 'sleep':
        # Small fading sleep cue, kept clear of the character and clipped edges.
        t = index / frame_count
        zx = pivot_x + 27 + 4*t
        zy = pivot_y - 41 - 10*t
        color = (*rgba('#c0d0e8')[:3], round(140*sin(tau*t/2)**2))
        frame.line((zx-2, zy-2), (zx+2, zy-2), color)
        frame.line((zx+2, zy-2), (zx-2, zy+2), color)
        frame.line((zx-2, zy+2), (zx+2, zy+2), color)
    # Tail particles and glows fade at the atlas gutter rather than getting
    # cut off in a rectangle. Fully opaque body pixels never reach that gutter.
    gutter = 4
    for y, row in enumerate(frame.rows):
        for x in range(CELL):
            edge = min(x, y, CELL-1-x, CELL-1-y)
            if edge < gutter:
                a = x*4+3
                row[a] = row[a] * edge // gutter
                if not row[a]:
                    row[a-3:a] = b'\0\0\0'
    return frame.rows


def build_pet(pet_id, photo, source_manifest, awakened=False):
    source_clips = extract_cells(ASSETS / photo['sheetPng'], source_manifest['columns'], source_manifest['rows'],
                                 source_manifest['cellWidth'], 4)
    sheet = Surface(CELL * COLUMNS, CELL * len(ACTIONS))
    feature = rig_field(ARTICULATIONS[pet_id]['feature'])
    feet = rig_field(ARTICULATIONS[pet_id]['feet'])
    rest = rig_field(REST_BENDS[pet_id])
    out_animations = {}
    for row, action in enumerate(ACTIONS):
        clip = CHOREOGRAPHY[pet_id][row]
        frame_count = clip.frames * SUBFRAMES
        assert frame_count <= COLUMNS
        for frame_index in range(frame_count):
            if action in ('walk', 'run') and pet_id not in ('ghost-orb', 'thunder-spirit', 'azure-dragon', 'frost-penguin'):
                image = source_clips[row][frame_index * 6 // frame_count]
            else:
                image = source_clips[0][0]
            frame = motion_art(pet_id, image, action, frame_index, clip, photo['nativeFacing'], feature, feet, rest, awakened)
            sheet.paste(CELL * frame_index, CELL * row, frame)
        out_animations[action] = {'row': row, 'frameCount': frame_count, 'frameDurationMs': clip.ms / SUBFRAMES, 'loop': action != 'jump'}
    relative_path = str(Path(photo['sheetPng']).with_name('animation-awakened.png' if awakened else 'animation-v5.png' if pet_id in MATERIAL_FX_PETS else 'animation-v4.png').as_posix())
    sheet.save(ASSETS / relative_path)
    return {'sheetPng': relative_path, 'animations': out_animations}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pet', choices=tuple(CHOREOGRAPHY), help='Rebuild only one pet during art review')
    parser.add_argument('--awakened', action='store_true', help='Bake only awakened art; normal atlas metadata stays unchanged')
    args = parser.parse_args()
    pack = json.loads((ASSETS / 'manifest.json').read_text(encoding='utf-8'))
    assert pack['pets'].keys() == CHOREOGRAPHY.keys()
    pets = {key: photo for key, photo in pack['pets'].items() if not args.pet or args.pet == key}
    if args.awakened:
        for key, photo in pets.items():
            build_pet(key, photo, pack, awakened=True)
            print(key, 'awakened', flush=True)
        return
    data = json.loads(METADATA.read_text(encoding='utf-8')) if args.pet and METADATA.exists() else {
        'columns': COLUMNS, 'rows': len(ACTIONS), 'cellSize': CELL, 'pets': {},
    }
    for key, photo in pets.items():
        data['pets'][key] = build_pet(key, photo, pack)
        print(key, [clip.frames for clip in CHOREOGRAPHY[key]], flush=True)
    METADATA.write_text(json.dumps(data, indent=2) + '\n', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    main()
