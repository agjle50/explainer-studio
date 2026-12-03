"""Template: a right triangle and a² + b² = c², each step landing on its narration sentence.

  es manim addons/manim/templates/pythagoras.py Pythagoras --out clip.mov --alpha --cues <manifest.json> --scene <id>

Copy it into the project (e.g. studio/manim/<scene>.py) and change the phrases to words from your scene's sentences.
"""

import numpy as np
from manim import DOWN, UP, Create, FadeIn, MathTex, Polygon, Scene, TransformMatchingTex, VGroup, Write

from es_manim import THEME, cue, scene_length, wait_until


def square_on(p, q, away_from):
    """The square standing on side p→q, on the side away from the point `away_from` (outside the triangle)."""
    p, q, c = (np.array(v, dtype=float) for v in (p, q, away_from))
    n = np.array([-(q - p)[1], (q - p)[0], 0.0])
    if np.dot(n, (p + q) / 2 - c) < 0:
        n = -n
    return [p, q, q + n, p + n]  # |n| = |q - p|: a square


class Pythagoras(Scene):
    def construct(self):
        self.camera.background_color = THEME["bg"]  # dropped by --alpha: the Remotion scene shows through
        A, B, C = [-1.5, -1, 0], [1.5, -1, 0], [1.5, 1.25, 0]  # legs 3 and 2.25, hypotenuse 3.75
        tri = Polygon(A, B, C, color=THEME["ink"], stroke_width=6)
        sq = [
            Polygon(*square_on(A, B, C), color=THEME["accent"], fill_opacity=0.25),  # a²
            Polygon(*square_on(B, C, A), color=THEME["warm"], fill_opacity=0.25),  # b²
            Polygon(*square_on(C, A, B), color=THEME["good"], fill_opacity=0.25),  # c²
        ]
        VGroup(tri, *sq).scale(0.55).move_to(UP * 0.6)  # everything fits above the equation

        wait_until(self, cue("right triangle"))
        self.play(Create(tri), run_time=1.2)
        self.add_foreground_mobject(tri)  # its outline stays on top of the squares

        wait_until(self, cue("square on each side"))
        self.play(*(FadeIn(s) for s in sq), run_time=0.8)

        wait_until(self, cue("areas add up"))
        eq = MathTex("a^2", "+", "b^2", "=", "c^2", color=THEME["ink"]).scale(1.4).to_edge(DOWN)
        self.play(Write(eq), run_time=1.5)
        done = MathTex("a^2", "+", "b^2", "=", "c^2", color=THEME["good"]).scale(1.4).to_edge(DOWN)
        self.play(TransformMatchingTex(eq, done), run_time=0.6)

        wait_until(self, scene_length())  # hold to the end of the narration: the clip is exactly the scene's length
