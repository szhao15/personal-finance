from app.needs import DEFAULT_NEEDS, is_default_need


def test_chase_names_that_are_needs():
    for name in ["Groceries", "Bills & Utilities", "Gas"]:
        assert is_default_need(name), name


def test_alternative_names_are_needs_case_insensitively():
    for name in ["Housing", "housing", "RENT", "Mortgage ", "utilities", "Transportation", "health", "Medical", "Insurance"]:
        assert is_default_need(name), name


def test_other_categories_are_not_needs():
    for name in [
        "Home", "Automotive", "Auto", "Health & Wellness", "Travel",  # too mixed to assume
        "Food & Drink", "Shopping", "Entertainment", "Personal", "Gas Station", "",
    ]:
        assert not is_default_need(name), name


def test_every_default_need_has_a_name():
    assert set(DEFAULT_NEEDS) == {"housing", "groceries", "utilities", "transportation", "health & insurance"}
    assert all(DEFAULT_NEEDS.values())


def test_migration_uses_the_same_names():
    import importlib.util
    from pathlib import Path

    from app.needs import DEFAULT_NEED_NAMES

    path = Path(__file__).parents[1] / "alembic" / "versions" / "0004_category_need.py"
    spec = importlib.util.spec_from_file_location("m0004", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert set(module.DEFAULT_NEED_NAMES) == DEFAULT_NEED_NAMES
    assert (module.revision, module.down_revision) == ("0004", "0003")
