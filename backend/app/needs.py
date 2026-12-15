"""Which categories count as needs by default (FIN-41).

The user can mark or unmark any category later; these only decide the starting value for a
category whose name matches, case-insensitively. Names follow Chase's categories plus common
alternatives. A subcategory also counts as a need when its parent is one (worked out where
spending is totalled, not stored here).
"""

# Default need -> category names that mean it.
DEFAULT_NEEDS: dict[str, tuple[str, ...]] = {
    "housing": ("Home", "Housing", "Rent", "Mortgage"),
    "groceries": ("Groceries",),
    "utilities": ("Bills & Utilities", "Utilities"),
    "transportation": ("Gas", "Transportation", "Auto", "Automotive"),
    "health & insurance": ("Health & Wellness", "Health", "Insurance"),
}

DEFAULT_NEED_NAMES: frozenset[str] = frozenset(name.lower() for names in DEFAULT_NEEDS.values() for name in names)


def is_default_need(name: str) -> bool:
    return name.strip().lower() in DEFAULT_NEED_NAMES
