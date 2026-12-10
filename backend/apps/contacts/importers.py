import csv
import io
import re
import zipfile
import xml.etree.ElementTree as ET

from apps.accounts.formatting import (
    format_tr_phone,
    normalize_tr_title,
    normalize_tr_upper,
)

MAX_IMPORT_BYTES = 5 * 1024 * 1024  # 5 MB
MAX_IMPORT_ROWS = 2000

MAPPING_TARGETS = (
    "ignore",
    "first_name",
    "last_name",
    "full_name",
    "title",
    "institution_name",
    "category_name",
    "phone",
    "mobile_phone",
    "any_phone",
    "email",
    "notes",
)

NON_PERSON_PATTERNS = (
    re.compile(r"\bTR\d{2}\s*\d{4}", re.IGNORECASE),
    re.compile(r"\bvergi\s+numaras[ıi]\b", re.IGNORECASE),
    re.compile(r"^a[çc][ıi]klama\s*:", re.IGNORECASE),
    re.compile(r"\biban\s*:", re.IGNORECASE),
)

HEADER_KEYWORDS = (
    "adı soyadı",
    "ad soyad",
    "adı - kurumu",
    "görevi",
    "telefonu",
    "telefon",
    "cep telefonu",
    "ünvan",
    "unvan",
)


def _col_letters_to_index(col_ref: str) -> int:
    idx = 0
    for ch in col_ref:
        if ch.isalpha():
            idx = idx * 26 + (ord(ch.upper()) - ord("A") + 1)
        else:
            break
    return max(0, idx - 1)


def _clean_cell_text(value: str) -> str:
    if value is None:
        return ""
    text = str(value).replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
    text = re.sub(r"\s+", " ", text).strip()
    if re.fullmatch(r"\d+\.0", text):
        text = text[:-2]
    return text


def _read_xlsx_rows(raw_bytes: bytes) -> list[list[str]]:
    with zipfile.ZipFile(io.BytesIO(raw_bytes)) as zf:
        names = set(zf.namelist())
        shared_strings: list[str] = []
        if "xl/sharedStrings.xml" in names:
            ss_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in ss_root.iter():
                if si.tag.endswith("}si") or si.tag == "si":
                    parts = [
                        t.text or ""
                        for t in si.iter()
                        if t.tag.endswith("}t") or t.tag == "t"
                    ]
                    shared_strings.append("".join(parts))

        sheet_path = "xl/worksheets/sheet1.xml"
        if sheet_path not in names:
            candidates = sorted(
                n for n in names if n.startswith("xl/worksheets/sheet") and n.endswith(".xml")
            )
            if not candidates:
                raise ValueError("Excel dosyasında okunabilir çalışma sayfası bulunamadı.")
            sheet_path = candidates[0]

        sheet_root = ET.fromstring(zf.read(sheet_path))
        rows: list[list[str]] = []
        for row_el in sheet_root.iter():
            if not (row_el.tag.endswith("}row") or row_el.tag == "row"):
                continue
            row_cells: dict[int, str] = {}
            max_col = -1
            for cell_el in row_el:
                if not (cell_el.tag.endswith("}c") or cell_el.tag == "c"):
                    continue
                ref = cell_el.attrib.get("r", "")
                col_idx = _col_letters_to_index(ref) if ref else max_col + 1
                max_col = max(max_col, col_idx)
                cell_type = cell_el.attrib.get("t", "")
                value_text = ""

                if cell_type == "inlineStr":
                    parts = [
                        t.text or ""
                        for t in cell_el.iter()
                        if t.tag.endswith("}t") or t.tag == "t"
                    ]
                    value_text = "".join(parts)
                else:
                    v_el = next(
                        (
                            ch
                            for ch in cell_el
                            if ch.tag.endswith("}v") or ch.tag == "v"
                        ),
                        None,
                    )
                    if v_el is not None and v_el.text is not None:
                        if cell_type == "s":
                            ss_idx = int(v_el.text)
                            if 0 <= ss_idx < len(shared_strings):
                                value_text = shared_strings[ss_idx]
                        else:
                            value_text = v_el.text

                row_cells[col_idx] = _clean_cell_text(value_text)

            if max_col < 0:
                continue
            row_list = [row_cells.get(i, "") for i in range(max_col + 1)]
            if any(row_list):
                rows.append(row_list)
            if len(rows) >= MAX_IMPORT_ROWS + 1:
                break

        return rows


def _read_csv_rows(raw_bytes: bytes) -> list[list[str]]:
    text = None
    for encoding in ("utf-8-sig", "cp1254", "latin-1"):
        try:
            text = raw_bytes.decode(encoding)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise ValueError("CSV dosyası okunamadı. Lütfen UTF-8 veya Windows-1254 kullanın.")

    sample = text[:4096]
    delimiter = ";"
    try:
        dialect = csv.Sniffer().sniff(sample, delimiters=";,\t")
        delimiter = dialect.delimiter
    except csv.Error:
        delimiter = ";" if sample.count(";") > sample.count(",") else ","

    reader = csv.reader(io.StringIO(text), delimiter=delimiter)
    rows: list[list[str]] = []
    for raw_row in reader:
        cleaned = [_clean_cell_text(cell) for cell in raw_row]
        if any(cleaned):
            rows.append(cleaned)
        if len(rows) >= MAX_IMPORT_ROWS + 1:
            break
    return rows


def parse_uploaded_tabular_file(uploaded_file) -> tuple[list[str], list[list[str]]]:
    if uploaded_file.size > MAX_IMPORT_BYTES:
        raise ValueError("Dosya boyutu en fazla 5 MB olabilir.")

    raw_bytes = uploaded_file.read()
    filename = (getattr(uploaded_file, "name", "") or "").lower()
    if filename.endswith(".xlsx"):
        raw_rows = _read_xlsx_rows(raw_bytes)
    elif filename.endswith(".csv") or filename.endswith(".txt"):
        raw_rows = _read_csv_rows(raw_bytes)
    else:
        raise ValueError("Yalnızca .xlsx veya .csv dosyaları desteklenmektedir.")

    if len(raw_rows) < 2:
        raise ValueError("Dosyada başlık ve en az bir veri satırı bulunmalıdır.")

    max_cols = max(len(r) for r in raw_rows)
    normalized_rows = [r + [""] * (max_cols - len(r)) for r in raw_rows]
    headers = [
        h or f"Sütun {idx + 1}" for idx, h in enumerate(normalized_rows[0])
    ]
    data_rows = normalized_rows[1:]
    return headers, data_rows


def suggest_column_mapping(headers: list[str]) -> list[str]:
    suggestions: list[str] = []
    used: set[str] = set()

    for header in headers:
        h = header.lower().strip()
        target = "ignore"
        if h in {"ad", "adı", "isim", "first_name"}:
            target = "first_name"
        elif h in {"soyad", "soyadı", "last_name"}:
            target = "last_name"
        elif any(k in h for k in ("ad soyad", "adı soyadı", "adı - kurumu", "ad-soyad", "kişi")):
            target = "full_name"
        elif any(k in h for k in ("ünvan", "unvan", "görev", "görevi", "işi")):
            target = "title"
        elif any(k in h for k in ("kurum", "şirket", "firma")):
            target = "institution_name"
        elif any(k in h for k in ("kategori", "grup")):
            target = "category_name"
        elif any(k in h for k in ("cep", "gsm", "mobil")):
            target = "mobile_phone"
        elif any(k in h for k in ("sabit", "iş tel", "dahili")):
            target = "phone"
        elif any(k in h for k in ("telefon", "tel")):
            target = "any_phone"
        elif any(k in h for k in ("eposta", "e-posta", "mail", "email")):
            target = "email"
        elif any(k in h for k in ("not", "açıklama")):
            target = "notes"

        if target != "ignore" and target in used and target not in {"notes"}:
            target = "ignore"
        if target != "ignore":
            used.add(target)
        suggestions.append(target)

    return suggestions


def normalize_phone_digits(value: str | None) -> str:
    if not value:
        return ""
    digits = re.sub(r"\D", "", value)
    if digits.startswith("90") and len(digits) >= 12:
        digits = digits[2:]
    if len(digits) == 10 and digits.startswith("5"):
        digits = "0" + digits
    return digits[-10:] if len(digits) >= 10 else digits


def extract_phones_from_text(raw_value: str) -> tuple[str, str, list[str]]:
    """Split a messy phone cell into (landline_phone, mobile_phone, extra_notes)."""
    if not raw_value:
        return "", "", []

    cleaned = re.sub(r"(\d+)\.0\b", r"\1", raw_value)
    chunks = re.split(r"[-/,;\n]+", cleaned)
    landline = ""
    mobile = ""
    extras: list[str] = []

    for chunk in chunks:
        part = chunk.strip()
        if not part:
            continue
        if re.search(r"dah\s*:|dahili", part, re.IGNORECASE):
            extras.append(part)
            continue
        digits = re.sub(r"\D", "", part)
        if not digits:
            continue
        if digits.startswith("90") and len(digits) >= 12:
            digits = digits[2:]
        if len(digits) == 10 and digits.startswith("5"):
            digits = "0" + digits
        elif len(digits) == 10 and not digits.startswith("0"):
            digits = "0" + digits

        if len(digits) == 11 and digits.startswith("05"):
            formatted = format_tr_phone(digits)
            if not mobile:
                mobile = formatted
            else:
                extras.append(formatted)
        elif len(digits) in (7, 10, 11):
            formatted = format_tr_phone(digits) if len(digits) >= 10 else part
            if not landline:
                landline = formatted
            else:
                extras.append(formatted)
        elif len(digits) >= 4:
            extras.append(part)

    return landline, mobile, extras


def split_full_name(full_name: str) -> tuple[str, str]:
    tokens = [t for t in full_name.strip().split() if t]
    if not tokens:
        return "", ""
    if len(tokens) == 1:
        return normalize_tr_title(tokens[0]), ""

    upper_tail_start = len(tokens)
    for idx in range(len(tokens) - 1, 0, -1):
        tok = tokens[idx]
        if tok == tok.upper() and any(ch.isalpha() for ch in tok):
            upper_tail_start = idx
        else:
            break

    if 0 < upper_tail_start < len(tokens):
        first = " ".join(tokens[:upper_tail_start])
        last = " ".join(tokens[upper_tail_start:])
    else:
        first = " ".join(tokens[:-1])
        last = tokens[-1]

    return normalize_tr_title(first), normalize_tr_upper(last)


def is_repeated_header_or_non_person(row_cells: list[str], first_name: str) -> str | None:
    joined = " ".join(c for c in row_cells if c).strip()
    if not joined:
        return "Boş satır"

    lower_cells = {c.lower().strip() for c in row_cells if c}
    if len(lower_cells & set(HEADER_KEYWORDS)) >= 2:
        return "Tekrarlanan başlık satırı"

    for pattern in NON_PERSON_PATTERNS:
        if pattern.search(joined):
            return "Kişi dışı bilgi satırı (İBAN / vergi no / açıklama)"

    if not first_name:
        return "Ad bilgisi eksik"

    return None
