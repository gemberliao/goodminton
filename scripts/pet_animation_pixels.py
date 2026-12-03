"""RGBA PNG I/O and pixel drawing for the Goodminton animation source files."""
from math import ceil, floor
from pathlib import Path
import struct
import zlib


def read_png(path):
    data = Path(path).read_bytes()
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    offset, pieces = 8, []
    while offset < len(data):
        size, tag = struct.unpack_from('>I4s', data, offset)
        payload = data[offset + 8:offset + 8 + size]
        if tag == b'IHDR':
            width, height, depth, mode, compression, filtering, interlace = struct.unpack('>2I5B', payload)
            assert (depth, mode, compression, filtering, interlace) == (8, 6, 0, 0, 0)
        elif tag == b'IDAT':
            pieces.append(payload)
        offset += size + 12
    stream = zlib.decompress(b''.join(pieces))
    stride = 4 * width
    rows, above = [], bytearray(stride)
    for pos in range(0, len(stream), stride + 1):
        kind = stream[pos]
        row = bytearray(stream[pos + 1:pos + 1 + stride])
        if kind == 1:
            for i in range(4, stride):
                row[i] = (row[i] + row[i - 4]) & 255
        elif kind == 2:
            row = bytearray((a + b) & 255 for a, b in zip(row, above))
        elif kind in (3, 4):
            for i in range(stride):
                left, top, corner = (row[i - 4] if i >= 4 else 0), above[i], (above[i - 4] if i >= 4 else 0)
                if kind == 3:
                    value = (left + top) // 2
                else:
                    prediction = left + top - corner
                    a, b, c = abs(prediction - left), abs(prediction - top), abs(prediction - corner)
                    value = left if a <= b and a <= c else top if b <= c else corner
                row[i] = (row[i] + value) & 255
        else:
            assert kind == 0
        rows.append(row)
        above = row
    assert len(rows) == height
    return width, height, rows


def write_png(path, width, height, raw_rows):
    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))

    raw = b''.join(b'\0' + row for row in raw_rows)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>2I5B', width, height, 8, 6, 0, 0, 0))
    Path(path).write_bytes(png + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))


def rgba(hex_color, opacity=255):
    return (*bytes.fromhex(hex_color.removeprefix('#')), opacity)


class Surface:
    def __init__(self, width, height):
        self.width, self.height = width, height
        self.rows = [bytearray(width * 4) for _ in range(height)]

    def dot(self, x, y, color):
        x, y = round(x), round(y)
        if not (0 <= x < self.width and 0 <= y < self.height):
            return
        offset = x * 4
        row = self.rows[y]
        alpha = color[3]
        if alpha == 0:
            return
        if alpha == 255 or not row[offset + 3]:
            row[offset:offset + 4] = bytes(color)
            return
        old = row[offset + 3] * (255 - alpha) / 255
        total = alpha + old
        row[offset:offset + 4] = bytes(
            [round((new * alpha + row[offset + i] * old) / total) for i, new in enumerate(color[:3])]
            + [round(total)])

    def line(self, a, b, color, width=1):
        x, y = a
        dx, dy = b[0] - x, b[1] - y
        steps = max(1, ceil(max(abs(dx), abs(dy))))
        for i in range(steps + 1):
            px, py = x + dx * i / steps, y + dy * i / steps
            if width > 1:
                self.oval(px, py, width / 2, width / 2, color)
            else:
                self.dot(px, py, color)

    def oval(self, x, y, rx, ry, color):
        for py in range(floor(y - ry), ceil(y + ry) + 1):
            for px in range(floor(x - rx), ceil(x + rx) + 1):
                if ((px - x) / rx) ** 2 + ((py - y) / ry) ** 2 <= 1:
                    self.dot(px, py, color)

    def poly(self, points, color):
        for y in range(floor(min(p[1] for p in points)), ceil(max(p[1] for p in points)) + 1):
            hits = []
            for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
                if min(y1, y2) <= y < max(y1, y2):
                    hits.append(x1 + (x2 - x1) * (y - y1) / (y2 - y1))
            hits.sort()
            for left, right in zip(hits[::2], hits[1::2]):
                for x in range(ceil(left), floor(right) + 1):
                    self.dot(x, y, color)

    def paste(self, x, y, frame, scale=1):
        for py, row in enumerate(frame):
            for px in range(len(row) // 4):
                color = row[px * 4:px * 4 + 4]
                if color[3]:
                    for dy in range(scale):
                        for dx in range(scale):
                            self.dot(x + px * scale + dx, y + py * scale + dy, color)

    def save(self, path):
        write_png(path, self.width, self.height, self.rows)


def extract_cells(path, columns, rows, logical_size, pixel_scale):
    width, height, sheet = read_png(path)
    cell = logical_size * pixel_scale
    assert (width, height) == (columns * cell, rows * cell)
    return [
        [
            [bytearray().join(sheet[row * cell + (y * pixel_scale + pixel_scale // 2)][
                4 * (column * cell + x * pixel_scale + pixel_scale // 2):
                4 * (column * cell + x * pixel_scale + pixel_scale // 2 + 1)
            ] for x in range(logical_size)) for y in range(logical_size)]
            for column in range(columns)
        ]
        for row in range(rows)
    ]
