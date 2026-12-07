"""Experimental geometry-only figure text grouping; no OCR or word heuristics."""
import statistics


def overlap(a0,a1,b0,b1):
    return max(0,min(a1,b1)-max(a0,b0))


def classify_figure_text(line, figures, prose_right):
    """Return class and spatial evidence; uncertain cases remain in their original stream."""
    x0,y0,x1,y1=line['bbox']; em=line['size']; cx=(x0+x1)/2; cy=(y0+y1)/2
    matches=[]
    for i,(fx0,fy0,fx1,fy1) in enumerate(figures):
        ox=overlap(x0,x1,fx0,fx1); oy=overlap(y0,y1,fy0,fy1)
        width=max(x1-x0,1e-6); height=max(y1-y0,1e-6)
        align_prose=abs(x1-prose_right)<=2*em
        inside=fx0<=cx<=fx1 and fy0<=cy<=fy1 and ox/width>=.8 and oy/height>=.5
        horizontal_gap=max(fx0-x1,x0-fx1,0)
        adjacent=ox==0 and horizontal_gap<=em and oy/height>=.7 and not align_prose
        below=0<=y0-fy1<=1.5*em and fx0<=cx<=fx1 and not align_prose
        # PDF drawing bounds often include the lower border and shadow of an
        # image. A caption baseline can therefore overlap that mechanical box
        # by a few points even though it is visually below the figure.  Treat
        # only a centered, lower-edge line as a label; prose aligned with the
        # paragraph edge still remains prose.
        lower_edge_caption=(cy>=fy1 and -.5*em<=y0-fy1<=1.5*em and ox/width>=.8 and
                            not align_prose)
        evidence=dict(figure=i,inside=inside,overlap_x=round(ox/width,3),overlap_y=round(oy/height,3),horizontal_gap=round(horizontal_gap,3),prose_aligned=align_prose)
        if inside and not align_prose: matches.append(('figure_label',evidence))
        elif adjacent and not inside: matches.append(('figure_label',evidence))
        elif below: matches.append(('caption',evidence))
        elif lower_edge_caption: matches.append(('figure_label',evidence))
        elif ox>0 and oy>0 and not align_prose: matches.append(('AMBIGUOUS_FIGURE_TEXT',evidence))
    return matches[0] if len(matches)==1 else ('AMBIGUOUS_FIGURE_TEXT',{'overlapping_figures':len(matches)}) if matches else ('prose',{})


def separate_figures(result, figures):
    """Return independent figure records and prose, preserving each original source identity."""
    lines=result['lines']; right=statistics.median(sorted((line['bbox'][2] for line in lines),reverse=True)[:max(1,len(lines)//3)])
    prose=[]; groups={i:[] for i in range(len(figures))}; ambiguous=[]
    for line in lines:
        kind,evidence=classify_figure_text(line,figures,right)
        item={**line,'type':kind,'figureEvidence':evidence}
        if kind in ('figure_label','caption'): groups[evidence['figure']].append(item)
        else:
            prose.append(item)
            if kind=='AMBIGUOUS_FIGURE_TEXT': ambiguous.append(item['id'])
    source=lambda line:[v for v in line['sourceIndices'] if v is not None]
    original=[v for line in lines for v in source(line)]
    final=[v for line in prose for v in source(line)]+[v for group in groups.values() for line in group for v in source(line)]
    if sorted(original)!=sorted(final) or len(set(final))!=len(final): raise ValueError('FIGURE_SOURCE_IDENTITY_FAILED')
    return dict(prose=prose,figures=[dict(bbox=figures[i],labels=v) for i,v in groups.items() if v],ambiguous=ambiguous,proseText=('\n'.join(l['text'] for l in prose) if any(groups.values()) else result['text']),sourceIds=final)
