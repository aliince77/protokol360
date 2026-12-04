import re

_TR_LOWER_MAP = str.maketrans({"I": "ı", "İ": "i"})
_TR_UPPER_MAP = str.maketrans({"i": "İ", "ı": "I"})


def tr_lower(value: str) -> str:
    return value.translate(_TR_LOWER_MAP).lower()


def tr_upper(value: str) -> str:
    return value.translate(_TR_UPPER_MAP).upper()


def normalize_tr_title(value: str | None) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"\s+", " ", value.strip())
    if not cleaned:
        return ""
    parts = re.split(r"([\s'-]+)", tr_lower(cleaned))
    return "".join(
        part
        if re.fullmatch(r"[\s'-]+", part)
        else tr_upper(part[:1]) + part[1:]
        for part in parts
    )


def normalize_tr_upper(value: str | None) -> str:
    if not value:
        return ""
    cleaned = re.sub(r"\s+", " ", value.strip())
    return tr_upper(cleaned) if cleaned else ""


def format_tr_phone(value: str | None) -> str:
    if not value:
        return ""
    stripped = value.strip()
    if not stripped:
        return ""
    digits = re.sub(r"\D", "", stripped)
    if len(digits) == 10 and not digits.startswith("0"):
        national = digits
    elif len(digits) == 11 and digits.startswith("0") and not digits.startswith("00"):
        national = digits[1:]
    elif len(digits) == 12 and digits.startswith("90"):
        national = digits[2:]
    elif len(digits) == 14 and digits.startswith("0090"):
        national = digits[4:]
    else:
        return stripped
    return (
        f"0 ({national[:3]}) {national[3:6]} "
        f"{national[6:8]} {national[8:10]}"
    )
