"""Real SQLFluff with the arcade's house style. The rules are the ones that make a query easier to read."""
from sqlfluff.core import FluffConfig, Linter
RULES = {  # code: what the player is told
    "CP01": "Keep keywords in lower case.", "CP02": "Keep column and table names in lower case.", "CP03": "Keep function names in lower case.", "CP04": "Keep null, true and false in lower case.",
    "LT01": "Use single spaces around operators and after commas.", "LT02": "Indent by 4 spaces.", "LT04": "Put commas at the end of the line.", "LT05": "Keep lines under 100 characters.", "LT06": "No space between a function and its bracket.",
    "LT08": "Leave a blank line after each CTE.", "LT09": "Put each selected column on its own line.", "LT14": "Start each clause on a new line.",
    "AL01": "Write `as` for table aliases.", "AL02": "Write `as` for column aliases.", "AL03": "Name your calculated columns.", "AL05": "Remove aliases you don't use.",
    "AM01": "distinct does nothing after a group by.", "AM02": "Say union all or union distinct.", "AM05": "Say inner join, not just join.",
    "RF02": "With several tables, say which one each column comes from.", "ST03": "Remove CTEs you don't use.", "ST05": "Use a CTE instead of a subquery in from or join.", "ST02": "Simplify this case expression.", "ST08": "distinct is not a function.",
    "CV05": "Compare to null with is or is not.", "CV01": "Use one style of not equal.",
}
_config = FluffConfig.from_string(f"""[sqlfluff]
dialect = duckdb
templater = raw
rules = {','.join(RULES)}
max_line_length = 100
[sqlfluff:rules:capitalisation.keywords]
capitalisation_policy = lower
[sqlfluff:rules:capitalisation.identifiers]
extended_capitalisation_policy = lower
[sqlfluff:rules:capitalisation.functions]
extended_capitalisation_policy = lower
[sqlfluff:rules:capitalisation.literals]
capitalisation_policy = lower
[sqlfluff:rules:structure.subquery]
forbid_subquery_in = both
""")
_linter = Linter(config=_config)

def _found(result):
    out = []
    for v in result.get_violations():
        code = v.rule_code()
        out.append({"code": code, "name": getattr(getattr(v, "rule", None), "name", "") or code, "line": v.line_no, "pos": v.line_pos, "text": RULES.get(code, "SQLFluff couldn't read this part.")})
    return out

def lint(sql): return _found(_linter.lint_string(sql.rstrip().rstrip(";").rstrip() + "\n"))

def tidy(sql):
    """SQLFluff's own fixes. Returns the query unchanged if it can't be parsed."""
    result = _linter.lint_string(sql.rstrip().rstrip(";").rstrip() + "\n", fix=True)
    if any(v.rule_code() == "PRS" for v in result.get_violations(filter_warning=False)): return sql
    return result.fix_string()[0].rstrip("\n")
