"""Check the shipped Goodminton animation atlases (no third-party dependencies)."""
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from build_pet_animations import ACTIONS, CELL, CHOREOGRAPHY, SUBFRAMES, phase_for, sample
from pet_animation_pixels import Surface, extract_cells, read_png
from pet_animation_effects import MATERIAL_FX_PETS, PET_EFFECTS, fade

ASSETS = ROOT / 'public/assets/pets'


def height(rows, alpha):
    occupied = [y for y, row in enumerate(rows) if max(row[3::4]) >= alpha]
    return occupied[-1] - occupied[0] + 1


class PetAnimationTest(unittest.TestCase):
    def test_resampled_pose_tracks_stay_within_authored_ranges(self):
        for pet, actions in CHOREOGRAPHY.items():
            for name, clip in zip(ACTIONS, actions):
                with self.subTest(pet=pet, action=name):
                    count = clip.frames * SUBFRAMES
                    for points in (clip.rise, clip.lean, clip.gesture, clip.advance):
                        for i in range(count):
                            val = sample(points, phase_for(clip, name, i), name != 'jump')
                            self.assertGreaterEqual(val, min(points) - 1e-9)
                            self.assertLessEqual(val, max(points) + 1e-9)
                    if name == 'jump':
                        self.assertEqual(phase_for(clip, name, count - 1), clip.frames - 1)

    def test_effects_have_eased_endpoints_and_a_distinct_signature(self):
        self.assertEqual(set(PET_EFFECTS), set(CHOREOGRAPHY))
        self.assertAlmostEqual(fade(0), 0)
        self.assertAlmostEqual(fade(1), 0)
        self.assertAlmostEqual(fade(.5), 1)
        signatures = set()
        for name, effect in PET_EFFECTS.items():
            frames = []
            for i in (2, 8, 14, 19):
                layer = Surface(CELL, CELL)
                for foreground in (False, True):
                    effect(layer, foreground, 'jump', i, 24, CELL / 2, 61)
                frames.append(b''.join(layer.rows))
            self.assertGreater(len(set(frames)), 1, name)
            signatures.add(tuple(frames))
        self.assertEqual(len(signatures), len(PET_EFFECTS))

    def test_ssr_material_effects_include_multiple_filled_color_surfaces(self):
        self.assertEqual(len(MATERIAL_FX_PETS), 4)
        for name in MATERIAL_FX_PETS:
            with self.subTest(pet=name):
                canvases = []
                for i in range(24):
                    layer = Surface(CELL, CELL)
                    PET_EFFECTS[name](layer, False, 'run', i, 24, CELL / 2, 59)
                    canvases.append(layer)
                colors = set()
                largest = 0
                for layer in canvases:
                    pixels = [tuple(row[x:x+4]) for row in layer.rows for x in range(0,len(row),4) if row[x+3] >= 130]
                    largest = max(largest, len(pixels))
                    colors.update(pixel[:3] for pixel in pixels)
                self.assertGreaterEqual(largest, 30)
                self.assertGreaterEqual(len(colors), 4)

    def test_atlases_include_all_actions_and_sleep_keeps_character_height(self):
        source = json.loads((ASSETS / 'manifest.json').read_text(encoding='utf-8'))
        atlas = json.loads((ROOT / 'src/components/pets/petAnimations.json').read_text(encoding='utf-8'))
        self.assertEqual(set(atlas['pets']), set(CHOREOGRAPHY))
        self.assertEqual(atlas['rows'], len(ACTIONS))
        for pet, data in atlas['pets'].items():
            base = extract_cells(
                ASSETS/source['pets'][pet]['sheetPng'], source['columns'], source['rows'],
                source['cellWidth'], 4,
            )[0][0]
            base_h = height(base, 230)
            w, h, rows = read_png(ASSETS / data['sheetPng'])
            self.assertEqual((w, h), (CELL * atlas['columns'], CELL * len(ACTIONS)))
            self.assertEqual(set(data['animations']), set(ACTIONS))
            for index, name in enumerate(ACTIONS):
                with self.subTest(pet=pet, action=name):
                    clip = CHOREOGRAPHY[pet][index]
                    info = data['animations'][name]
                    self.assertEqual(info['row'], index)
                    self.assertEqual(info['frameCount'], clip.frames * SUBFRAMES)
                    self.assertEqual(info['frameDurationMs'] * info['frameCount'], clip.ms * clip.frames)
                    frames = []
                    for i in range(info['frameCount']):
                        frame = [r[4*CELL*i:4*CELL*(i+1)] for r in rows[CELL*index:CELL*(index+1)]]
                        self.assertTrue(any(any(r[3::4]) for r in frame))
                        self.assertFalse(any(frame[0][3::4]) or any(frame[-1][3::4]))
                        self.assertFalse(any(r[3] or r[-1] for r in frame))
                        if name == 'sleep':
                            self.assertGreaterEqual(height(frame, 230), base_h * .84)
                        frames.append(b''.join(frame))
                    self.assertGreaterEqual(len(set(frames)), 4)


if __name__ == '__main__':
    unittest.main()
