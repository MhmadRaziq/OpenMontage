"""Experimental geometry-only layout; consumes recovered, source-owned clusters.

No page, book, word, or absolute-coordinate rules. Not imported by production.
"""
import collections
import re
import statistics
import unicodedata as ud


def bounds(items):
    return [min(x['bbox'][0] for x in items), min(x['bbox'][1] for x in items),
            max(x['bbox'][2] for x in items), max(x['bbox'][3] for x in items)]


def strong_rtl(text):
    return sum(ud.bidirectional(c) in ('R', 'AL') for c in text) > sum(ud.bidirectional(c) == 'L' for c in text)


def combine(members, text_order=None, kind='word', direction='rtl'):
    members = list(text_order or members)
    return dict(text=''.join(u['text'] for u in members),
                sourceIndices=[i for u in members for i in u['sourceIndices']],
                glyphIds=[i for u in members for i in u['glyphIds']],
                bbox=bounds(members), x=min(u['x'] for u in members),
                y=statistics.median(u['y'] for u in members),
                size=statistics.median(u['size'] for u in members), font=members[0]['font'],
                kind=kind, direction=direction, members=members)


def atomic_runs(visual, rtl):
    """Form mixed-direction atoms before word/run reordering."""
    visual = sorted(visual, key=lambda u: u['x'], reverse=rtl)
    result = []
    i = 0
    while i < len(visual):
        u = visual[i]
        if rtl and i == 0 and u['text'].isdigit():
            end = i
            while end < len(visual) and visual[end]['text'].isdigit():
                end += 1
            if end < len(visual) and visual[end]['text'] in ('-', 'ـ'):
                members = visual[i:end+1]
                result.append(combine(members, sorted(members[:-1], key=lambda t:t['x'])+[members[-1]], 'ordinal'))
                i = end + 1
                continue
        if u['text'] in ('(', ')'):
            end = i + 1
            while end < len(visual) and end-i < 24 and visual[end]['text'] not in ('(', ')'):
                end += 1
            if end < len(visual) and {u['text'], visual[end]['text']} == {'(', ')'}:
                middle = visual[i+1:end]
                letters = sum(any(c.isalpha() for c in t['text']) for t in middle)
                has_number = any(t['text'].isdigit() for t in middle)
                if has_number and letters <= 2:
                    members = visual[i:end+1]
                    opening = next(t for t in (members[0],members[-1]) if t['text']=='(')
                    closing = next(t for t in (members[0],members[-1]) if t['text']==')')
                    # If the existing source already has a valid numeric/unit token,
                    # retain its order, not the flat paragraph's order.
                    original = sorted(members, key=lambda t:min(t['sourceIndices']))
                    source_text = ''.join(t['text'] for t in original)
                    valid = re.fullmatch(r'\(\d+[^\W\d_]{0,2}\)', source_text)
                    ordered = original if valid else [opening,*sorted(middle,key=lambda t:t['x']),closing]
                    result.append(combine(members, ordered, 'numeric-parenthesized', 'ltr'))
                    i = end + 1
                    continue
        def ltr_member(item):
            return all(ud.bidirectional(c) in ('L','EN','AN') or c in '×÷=+./²³⁰¹⁻⁺' for c in item['text'])
        if ltr_member(u) and u['text'] != '.':
            end = i + 1
            while end < len(visual) and ltr_member(visual[end]):
                if visual[end]['text']=='.' and not (end+1<len(visual) and visual[end-1]['text'].isdigit() and visual[end+1]['text'].isdigit()):
                    break
                a,b = visual[end-1],visual[end]
                left,right = sorted((a,b),key=lambda t:t['x'])
                if right['bbox'][0]-left['bbox'][2] > .5*min(a['size'],b['size']):
                    break
                end += 1
            members = visual[i:end]
            result.append(combine(members, sorted(members,key=lambda t:t['x']), 'ltr-token','ltr'))
            i=end
        else:
            result.append(combine([u]))
            i+=1
    return result


def boundary(a,b,spaces,baseline):
    """Separate printed spaces from mere span boundaries, in em-relative units."""
    left,right = sorted((a,b),key=lambda u:u['bbox'][0])
    # Use physical outside edges of atomic runs, never their internal digit order.
    evidence = [s for s in spaces if abs(s['y']-baseline) <= .15*min(a['size'],b['size'])
                and left['bbox'][0] < s['x'] < right['bbox'][0]]
    if evidence:
        return 'native-space'
    gap = right['bbox'][0]-left['bbox'][2]
    # Zero-advance recovered base components have no reliable outside edge.
    # A gap next to one is not printed-space evidence.
    if gap > .30*min(a['size'],b['size']) and all(u['bbox'][2]-u['bbox'][0] > .1*u['size'] for u in (a,b)):
        return 'geometric-gap'
    return None


def reconstruct(units, spaces=(), images=()):
    if not units:
        return dict(blocks=[], text='', sourceIndices=[], lines=[])
    # Base glyphs determine line membership; mark extrema never create lines.
    lines=[]
    for unit in sorted(units,key=lambda u:(u['y'],-u['x'])):
        compatible=[]
        for line in lines:
            tolerance=.14*min(unit['size'],line['size'])
            if abs(unit['y']-line['baseline']) <= tolerance:
                compatible.append(line)
        if compatible:
            line=min(compatible,key=lambda l:abs(unit['y']-l['baseline']))
            line['units'].append(unit)
            line['baseline']=statistics.median(u['y'] for u in line['units'])
            line['size']=statistics.median(u['size'] for u in line['units'])
        else:
            lines.append(dict(units=[unit],baseline=unit['y'],size=unit['size']))
    # Split genuinely distant same-baseline text columns, not mark-sized gaps.
    segments=[]
    for row_index,line in enumerate(lines):
        ordered=sorted(line['units'],key=lambda u:u['x'])
        groups=[[ordered[0]]]
        for unit in ordered[1:]:
            previous=groups[-1][-1]
            if unit['bbox'][0]-previous['bbox'][2] > 4*line['size']:
                groups.append([])
            groups[-1].append(unit)
        for group in groups:
            segments.append(dict(units=group,baseline=line['baseline'],size=line['size'],bbox=bounds(group),visualRow=f'row-{row_index+1}'))
    segments.sort(key=lambda l:(l['baseline'],-l['bbox'][2]))
    for n,line in enumerate(segments):
        content=''.join(u['text'] for u in line['units'])
        edge=next((u for u in sorted(line['units'],key=lambda u:u['x'],reverse=True) if any(ud.bidirectional(c) in ('R','AL','L') for c in u['text'])),None)
        rtl=strong_rtl(content) or bool(edge and strong_rtl(edge['text']))
        # Numeric-only Arabic heading glyphs use PDF bracket source identities.
        if not rtl and all(not any(ud.bidirectional(c)=='L' for c in u['text']) for u in line['units']):
            rtl=True
        atoms=atomic_runs(line['units'],rtl)
        words=[];text=[];mapping=[];word=[]
        def close_word():
            if word:
                run=combine(word,kind=word[0]['kind'] if len(word)==1 else 'rtl-word',
                            direction=word[0]['direction'] if len(word)==1 else ('rtl' if rtl else 'ltr'))
                run['id']=f'line-{n+1}-run-{len(words)+1}'
                words.append(run);word.clear()
        boundaries=[]
        for i,atom in enumerate(atoms):
            reason=boundary(atoms[i-1],atom,spaces,line['baseline']) if i else None
            if reason:
                close_word();text.append(' ');mapping.append(None)
                boundaries.append(dict(beforeGlyph=atom['glyphIds'][0],reason=reason))
            word.append(atom);text.extend(atom['text']);mapping.extend(atom['sourceIndices'])
        close_word()
        line.update(id=f'line-{n+1}',direction='rtl' if rtl else 'ltr',
                    script='mixed' if any(ud.bidirectional(c)=='L' for c in content) and any(ud.bidirectional(c) in ('R','AL') for c in content) else 'rtl' if rtl else 'ltr',runs=words,
                    text=''.join(text),sourceIndices=mapping,boundaries=boundaries,
                    font=collections.Counter(u['font'] for u in line['units']).most_common(1)[0][0])
        line['listItem']=bool(re.match(r'^\d+[-ـ.]',line['text']))
    blocks=[]
    for line in segments:
        reason='start'
        if blocks:
            previous=blocks[-1]['lines'][-1]
            delta=line['baseline']-previous['baseline']
            em=max(line['size'],previous['size'])
            separate_image=any(previous['baseline'] < box[1] and box[3] < line['baseline'] for box in images)
            if delta>1.8*em:reason='vertical-gap'
            elif line['font']!=previous['font']:reason='font-change'
            elif line['listItem']!=previous['listItem']:reason='list-boundary'
            elif separate_image:reason='image-boundary'
            elif abs(delta)<.14*min(line['size'],previous['size']):reason='column-boundary'
            else:reason=None
        if reason:
            blocks.append(dict(id=f'block-{len(blocks)+1}',type='text',boundaryReason=reason,lines=[]))
        blocks[-1]['lines'].append(line)
    text=[];mapping=[]
    for bi,block in enumerate(blocks):
        block['bbox']=bounds(block['lines'])
        for li,line in enumerate(block['lines']):
            separator='\n\n' if bi and not li else '\n' if li else ''
            text.extend(separator);mapping.extend([None]*len(separator))
            text.extend(line['text']);mapping.extend(line['sourceIndices'])
    original=[i for unit in units for i in unit['sourceIndices']]
    final=[i for i in mapping if i is not None]
    if collections.Counter(original)!=collections.Counter(final) or len(set(final))!=len(final):
        raise ValueError('SOURCE_IDENTITY_BIJECTION_FAILED')
    # Omit redundant internal units from the structural artifact, retaining runs.
    for line in segments:
        del line['units']
    return dict(blocks=blocks,lines=segments,visualLineCount=len(lines),lineFragmentCount=len(segments),text=''.join(text),sourceIndices=mapping)
