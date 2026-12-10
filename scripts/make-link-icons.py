"""Isometric BeOS/Haiku-style link icons for the About page.

Each logo's own silhouette is laid flat on the desk, in the same projection
as static/icons/document.svg (edges at (1, -0.5) and (0.667, 1)), and
extruded downward into a solid piece: a stack of copies in the side color
under the top face, outlined in black like the rest of the icon set.
Shapes and decorations are authored on a flat 24x24 square.

Usage: python3 scripts/make-link-icons.py static/icons
"""
import sys, os

OUT = sys.argv[1]
K = 1.25  # drawn at the size of the other desktop icons
A, B, C, D = K * 22 / 24, K * -11 / 24, K * 14 / 24, K * 21 / 24
E, F = 23 - 18 * K, 20.5 - 5 * K
M = f"matrix({A:.4f} {B:.4f} {C:.4f} {D:.4f} {E} {F})"
NS = 'vector-effect="non-scaling-stroke"'


def rrect(x, y, w, h, r):
    return (f"M{x+r} {y} H{x+w-r} A{r} {r} 0 0 1 {x+w} {y+r} V{y+h-r} A{r} {r} 0 0 1 {x+w-r} {y+h} "
            f"H{x+r} A{r} {r} 0 0 1 {x} {y+h-r} V{y+r} A{r} {r} 0 0 1 {x+r} {y} Z")


def icon(name, shape, top, side, deco="", thick=3.5, shape_tf=""):
    top_light, top_dark = top
    def layer(dy, fill, stroke=True, extra=""):
        s = f'stroke="#000" stroke-width="1.3" stroke-linejoin="round" {NS}' if stroke else ""
        return (f'<g transform="translate(0 {dy:.2f})"><g transform="{M}"><path d="{shape}" '
                f'transform="{shape_tf}" fill="{fill}" fill-rule="evenodd" {s} {extra}/></g></g>')
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48">',
        f'<defs><linearGradient id="top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="{top_light}"/>'
        f'<stop offset="1" stop-color="{top_dark}"/></linearGradient></defs>',
        # Shadow on the desk
        f'<g transform="translate(2.5 {thick+2:.2f})"><g transform="{M}"><path d="{shape}" transform="{shape_tf}" '
        f'fill="#000" fill-opacity="0.3" fill-rule="evenodd"/></g></g>',
        layer(thick, side),
    ]
    step = 0.35
    dy = thick - step
    while dy > 0:
        parts.append(layer(dy, side, stroke=False))
        dy -= step
    parts.append(layer(0, "url(#top)"))
    if deco:
        parts.append(f'<g transform="{M}">{deco}</g>')
    parts.append("</svg>")
    with open(os.path.join(OUT, name + ".svg"), "w") as f:
        f.write("".join(parts))


# YouTube: the red rounded screen, play triangle on top
icon("youtube", rrect(1.5, 5, 21, 15, 5), ("#ff6157", "#d0140b"), "#8a0d07",
     '<polygon points="9.5,8.6 9.5,16.4 16.2,12.5" fill="#fff"/>', thick=4)

# Twitter: the bird itself
BIRD = ('M4.5 16.5 C8.5 17.4 12.6 16.2 15.1 12.9 C16.6 11 17.1 8.9 17 7.4 L19.3 5.9 L17.2 6.3 L18.4 4.8 L16.1 5.6 '
        'C14.4 4 11.6 4.6 10.9 7 C10.7 7.7 10.8 8.4 10.9 8.9 C8.4 8.8 6.3 7.7 4.8 5.9 C4 7.6 4.6 9.5 6 10.5 L4.8 10.2 '
        'C4.9 11.9 6.1 13 7.6 13.4 L6.3 13.5 C6.8 14.8 8 15.4 9.2 15.5 C7.9 16.4 6.2 16.8 4.5 16.5 Z')
icon("twitter", BIRD, ("#7fcbfa", "#1d8ae0"), "#0f5a9c", thick=2,
     shape_tf="translate(12 11) scale(1.35) translate(-12 -11)")

# Mastodon: the speech bubble, its m on top
BUBBLE = ('M6 3.5 H18 A3.5 3.5 0 0 1 21.5 7 V14 A3.5 3.5 0 0 1 18 17.5 H11.5 C9.6 17.5 8.7 18.6 9 20.8 '
          'C6.8 19.9 6.2 18.4 6.1 17.5 A3.5 3.5 0 0 1 2.5 14 V7 A3.5 3.5 0 0 1 6 3.5 Z')
icon("mastodon", BUBBLE, ("#9a9aff", "#5a3fd8"), "#3a2697",
     '<path d="M7.4 14 V9.6 A2.3 2.3 0 0 1 12 9.6 V12.6 M12 9.6 A2.3 2.3 0 0 1 16.6 9.6 V14" '
     f'fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>', thick=4)

# Twitch: the glitch, white face and two eyes on top
GLITCH = 'M4.5 2.5 H21 V14 L16 19 H12.5 L9.5 22 V19 H4.5 Z'
icon("twitch", GLITCH, ("#b98fff", "#8040f0"), "#4e1aa6",
     '<path d="M6.6 4.6 H18.9 V13.1 L15.2 16.8 H11.7 L9.6 18.9 V16.8 H6.6 Z" fill="#fff"/>'
     '<rect x="10.3" y="7.6" width="1.9" height="5" fill="#8040f0"/>'
     '<rect x="14.7" y="7.6" width="1.9" height="5" fill="#8040f0"/>', thick=4.5)

# GitHub: a dark disc with the octocat in white
CAT = ('M7.6 12.6 C7.4 10.6 7.9 9.3 8.4 8.6 L8.2 6.4 L10.3 7.6 C11.4 7.3 12.6 7.3 13.7 7.6 L15.8 6.4 L15.6 8.6 '
       'C16.1 9.3 16.6 10.6 16.4 12.6 C16.1 14.7 14.6 15.7 13 15.9 C13.5 16.3 13.6 17 13.6 17.6 V19.4 '
       'H10.4 V18.3 C8.6 18.6 8 17.5 7.6 16.8 C8.4 17 8.9 17.5 10.4 17.3 C10.4 16.6 10.6 16.2 11 15.9 '
       'C9.4 15.7 7.9 14.7 7.6 12.6 Z')
icon("github", "M12 2.5 A9.5 9.5 0 1 1 11.99 2.5 Z", ("#59616b", "#161b22"), "#05070a",
     f'<path d="{CAT}" fill="#fff" transform="translate(12 12.5) scale(1.12) translate(-12 -12.5)"/>', thick=4)

# Instagram: the gradient app tile with its camera
icon("instagram", rrect(2.5, 2.5, 19, 19, 5.5), ("#fdc468", "#b62a8c"), "#6a2493",
     '<rect x="6" y="6" width="12" height="12" rx="3.6" fill="none" stroke="#fff" stroke-width="1.8"/>'
     '<circle cx="12" cy="12" r="2.9" fill="none" stroke="#fff" stroke-width="1.8"/>'
     '<circle cx="15.5" cy="8.5" r="0.95" fill="#fff"/>', thick=3.5)

# Goodreads: the cream tile with its brown g
icon("goodreads", rrect(2.5, 2.5, 19, 19, 5), ("#fbf7ee", "#e6dcc6"), "#a8946c",
     '<circle cx="12" cy="10.6" r="3.4" fill="none" stroke="#5a3a1c" stroke-width="2"/>'
     '<path d="M15.4 7.2 V15.2 C15.4 17.8 13.8 19 11.8 19 C10.3 19 9.2 18.4 8.7 17.3" fill="none" stroke="#5a3a1c" '
     'stroke-width="2" stroke-linecap="round"/>', thick=3.5)

# LinkedIn: the blue tile and its in
icon("linkedin", rrect(2.5, 2.5, 19, 19, 3.5), ("#3f93e4", "#0a5aab"), "#063a6e",
     '<circle cx="7.6" cy="7.2" r="1.6" fill="#fff"/>'
     '<rect x="6.3" y="9.8" width="2.6" height="8.4" fill="#fff"/>'
     '<path d="M11 18.2 V9.8 H13.5 V11 C14.1 10.1 15.1 9.6 16.3 9.6 C18.2 9.6 19.1 10.9 19.1 13 V18.2 H16.6 V13.6 '
     'C16.6 12.6 16.1 12 15.3 12 C14.3 12 13.6 12.8 13.6 13.9 V18.2 Z" fill="#fff"/>', thick=3.5)

# Substack: its two bars and the bookmark, each a separate piece
SUB = ('M4.5 2.5 H19.5 V5.2 H4.5 Z M4.5 7.2 H19.5 V9.9 H4.5 Z M4.5 11.9 H19.5 V22 L12 17.8 L4.5 22 Z')
icon("substack", SUB, ("#ff9a5c", "#f2580f"), "#a33a05", thick=3.5)
