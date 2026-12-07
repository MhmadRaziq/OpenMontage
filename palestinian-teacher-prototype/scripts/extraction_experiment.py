"""Local diagnostic helpers; never imported by production extraction."""
import unicodedata as ud

# Vocalization only: keep structural combining hamza/maddah, non-Arabic marks,
# Quranic annotation signs and Arabic letters unchanged. No NFC/NFKC rewriting.
VOCALIZATION = frozenset((*range(0x064B, 0x0653), *range(0x0656, 0x065F), 0x0670))


def is_vocalization(char):
    return ud.category(char).startswith('M') and ord(char) in VOCALIZATION


def strip_tashkeel(text):
    return ''.join(c for c in text if not is_vocalization(c))


def rebuild_line(chars, semantic=False):
    """Use native line membership and logical mark adjacency, then base geometry.

    Native rawdict characters retain their identities, including encoding defects.
    Semantic mode excludes vocalization before any clustering/sorting decisions.
    """
    source = [c for c in chars if not (semantic and is_vocalization(c['text']))]
    spaces = [c for c in source if c['text'].isspace()]
    units = []
    orphans = []
    for char in source:
        if char['text'].isspace():
            continue
        if ud.category(char['text']).startswith('M'):
            if units and ud.category(units[-1]['chars'][0]['text']).startswith('L'):
                units[-1]['chars'].append(char)
            else:
                orphans.append(char['id'])
                units.append(dict(chars=[char], x=char['origin'][0]))
        else:
            units.append(dict(chars=[char], x=char['origin'][0]))
    units.sort(key=lambda unit: unit['x'], reverse=True)
    # Arabic PDF bracket glyphs are mirrored; retain their original characters.
    # Only the interior digit sequence needs LTR ordering within that RTL slot.
    i = 0
    while i < len(units):
        if units[i]['chars'][0]['text'].isdigit():
            end = i + 1
            while end < len(units) and units[end]['chars'][0]['text'].isdigit():
                end += 1
            units[i:end] = sorted(units[i:end], key=lambda unit: unit['x'])
            i = end
        else:
            i += 1
    output, mapping = [], []
    for i, unit in enumerate(units):
        if i:
            left, right = sorted((units[i - 1]['x'], unit['x']))
            between = [c for c in spaces if left < c['origin'][0] < right]
            if between:
                output.append(' ')
                mapping.append(between[0]['id'])
        for char in unit['chars']:
            output.append(char['text'])
            mapping.append(char['id'])
    return dict(text=''.join(output), sourceIds=mapping, orphanMarks=orphans)
