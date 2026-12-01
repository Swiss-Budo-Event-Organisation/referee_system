"""
helper.models.Category through CompetitionCategory, one of its concrete
models (referee.tests covers RefereeLicense).
"""

from django.test import TestCase

from competition.models import CompetitionCategory


class TestCategory(TestCase):
    def setUp(self):
        self.international = CompetitionCategory.objects.get(name="International")
        self.national = CompetitionCategory.objects.get(name="National")
        self.region = CompetitionCategory.objects.get(name="Region 1")
        self.adapted = CompetitionCategory.objects.get(name="Adapted Judo")
        self.national.parent = self.international
        self.national.save()
        self.region.parent = self.national
        self.region.save()

    def test_str(self):
        self.assertEqual(str(self.region), "Region 1")

    def test_level(self):
        self.assertEqual(self.international.level, 0)
        self.assertEqual(self.national.level, 1)
        self.assertEqual(self.region.level, 2)
        self.assertEqual(self.adapted.level, 0)

    def test_parents_and_children(self):
        self.assertTrue(self.international.is_parent_of(self.region))
        self.assertTrue(self.region.is_child_of(self.international))
        self.assertFalse(self.region.is_parent_of(self.national))
        self.assertFalse(self.adapted.is_parent_of(self.region))
        self.assertFalse(self.adapted.is_child_of(self.international))

    def test_ordering(self):
        # A category is "less" than the categories above it.
        self.assertLess(self.region, self.national)
        self.assertLess(self.region, self.international)
        self.assertGreater(self.international, self.region)
        self.assertLessEqual(self.region, self.region)
        self.assertGreaterEqual(self.national, self.region)
        # Unrelated categories are neither.
        self.assertFalse(self.adapted < self.region)
        self.assertFalse(self.adapted > self.region)
        self.assertFalse(self.adapted <= self.region)

    def test_compare_with_other_types(self):
        with self.assertRaises(TypeError):
            self.region.is_parent_of("National")
        with self.assertRaises(TypeError):
            self.region < 1  # noqa: B015
