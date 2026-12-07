"""Order source-owned PDF units without changing their characters or graphemes."""

def logical_units(units):
    ordered = sorted(units, key=lambda u: u['glyph']['x'], reverse=True)
    i = 0
    while i < len(ordered):
        # Paired parentheses surrounding only adjacent digits form one token.
        # Keep the original bracket identities, even for PDF mirrored brackets.
        if ordered[i]['text'] in ('(', ')'):
            end = i + 1
            while end < len(ordered) and ordered[end]['text'].isdigit():
                end += 1
            token = ordered[i:end + 1]
            if (end > i + 1 and end < len(ordered) and
                    {ordered[i]['text'], ordered[end]['text']} == {'(', ')'} and
                    len({u['glyph']['font'] for u in token}) == 1 and
                    all(abs(a['glyph']['y'] - b['glyph']['y']) < 1 and
                        abs(a['glyph']['x'] - (b['glyph']['x'] + b['glyph']['dx'])) < 2
                        for a, b in zip(token, token[1:]))):
                opening = next(u for u in (token[0], token[-1]) if u['text'] == '(')
                closing = next(u for u in (token[0], token[-1]) if u['text'] == ')')
                ordered[i:end + 1] = [opening, *sorted(token[1:-1], key=lambda u: u['glyph']['x']), closing]
                i = end + 1
                continue
        if ordered[i]['text'][0].isdigit():
            end = i + 1
            while end < len(ordered) and ordered[end]['text'][0].isdigit():
                end += 1
            ordered[i:end] = sorted(ordered[i:end], key=lambda u: u['glyph']['x'])
            i = end
        else:
            i += 1
    return ordered


def printed_space_between(a, b, spaces, baseline):
    left, right = sorted((a['x'], b['x']))
    return any(abs(s['y'] - baseline) < 4 and left < s['x'] < right for s in spaces)
