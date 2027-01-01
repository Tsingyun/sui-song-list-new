"""Exercise the pre-bake guard without needing Blender or the GPU."""
import unittest
from atlas import check_layout


class LightmapTests(unittest.TestCase):
    left = [(0, 0), (1, 0), (0, 1)]
    right = [(1, 1), (1, 0), (0, 1)]

    def test_shared_diagonal_is_not_overlap(self):
        self.assertEqual(check_layout([self.left, self.right], 16), 0)

    def test_overlap_counts_pixels_even_with_reversed_winding(self):
        self.assertEqual(check_layout([self.left, self.left[::-1]], 8), 28)

    def test_cross_batch_collision(self):
        self.assertEqual(check_layout([self.left, self.left], 512), 512*511//2)

    def test_uv_outside_image(self):
        with self.assertRaises(ValueError):
            check_layout([[(-.25, 0), (1, 1), (0, 1)]], 32)


if __name__ == '__main__':
    unittest.main()
