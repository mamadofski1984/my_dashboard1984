"""Collect governance notices. Offline by default; run network collection manually."""
import argparse
import json
import re
from pathlib import Path
from subprocess import run
from uuid import uuid4

from canonical_codal import EVIDENCE, ISSUER_REGISTRY, compact, official_url, publication, trace_number, verified_parent
from codal_documents import ROOT, codal_url
from fetch_codal_evidence import request

CACHE = EVIDENCE / "governance"
FIELDS = {
    "name": ("نامونامخانوادگی", "نامنماینده", "نامعضوحقیق", "ناممدیرعامل"),
    "id": ("کدملی", "شمارهملی"),
    "role": ("سمت",),
    "entity": ("نامعضوحقوقی", "عضوحقوقی"),
    "status": ("موظف",),
    "degree": ("مقطع تحصیلی", "مدرک تحصیلی"),
    "study": ("رشته تحصیلی",),
    "history": ("اهمسوابق",),
    "overThree": ("بیشاز3شرکت", "بیشاز۳شرکت"),
    "accepted": ("قبولیسمت",),
    "article4": ("ماده4", "ماده۴"),
}
READ_TABLES = """
const fs=require('node:fs'), x=require('xlsx');
const book=x.read(fs.readFileSync(process.argv[2]));
console.log(JSON.stringify(book.SheetNames.map(n=>x.utils.sheet_to_json(book.Sheets[n],{header:1,raw:false,defval:''}))));
"""


def notice_kind(title):
    title = compact(title)
    if "تصمیماتمجمععمومیعادیسالیانه" in title:
        return "agm"
    if "هیئتمدیره" in title and any(word in title for word in ("ترکیب", "معرفی", "تغییر")):
        return "board"
    return None


def parse(path):
    process = run(["node", "-", str(path)], input=READ_TABLES, capture_output=True,
                  encoding="utf-8", cwd=ROOT, check=True)
    people = {}
    digits = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
    for table in json.loads(process.stdout):
        fields = {}
        for row in table:
            matched = {key: index for key, aliases in FIELDS.items() for index, cell in enumerate(row)
                       if any(compact(alias) in compact(cell) for alias in aliases)}
            if {"name", "id"} <= matched.keys():
                fields = matched
                continue
            if not fields:
                continue
            values = {key: str(row[index]).strip() if index < len(row) else ""
                      for key, index in fields.items()}
            national_id = values.pop("id").translate(digits).replace("-", "").replace(" ", "")
            if not re.fullmatch(r"[0-9]{1,10}", national_id) or not values.get("name"):
                continue
            national_id = national_id.zfill(10)
            person = people.setdefault(national_id, {})
            roles = [person.get("role"), values.pop("role", None)]
            person.update({key: value for key, value in values.items() if value and not person.get(key)})
            person["role"] = " / ".join(dict.fromkeys(role for role in roles if role))
    return people


def acquire(letter, fetch):
    trace = trace_number(letter)
    CACHE.mkdir(parents=True, exist_ok=True)
    for suffix in (".xls", ".xlsx", ".html"):
        file = CACHE / (trace + suffix)
        if file.is_file():
            return file
        legacy = EVIDENCE / "workbooks" / (trace + suffix)
        if legacy.is_file():
            return legacy
    if not fetch:
        return None
    for href, suffix in ((letter.get("ExcelUrl"), ".xls"), (official_url(letter), ".html")):
        if href and (url := codal_url("https://codal.ir/", href)):
            payload = request(url)
            if b"<table" in payload.lower() or payload.startswith((b"PK\x03\x04", b"\xd0\xcf\x11\xe0")):
                file = CACHE / (trace + suffix)
                file.write_bytes(payload)
                return file
    return None


def collect(tickers, fetch):
    CACHE.mkdir(parents=True, exist_ok=True)
    registry_path = CACHE / "private_identity_registry.json"
    registry = json.loads(registry_path.read_bytes()) if registry_path.is_file() else {}
    result = dict(version=1, boardGovernance={}, executiveProfiles={})
    for ticker in tickers:
        cache = EVIDENCE / f"{ticker}.json"
        if not cache.is_file():
            continue
        letters = json.loads(cache.read_bytes())["letters"]
        selected = {}
        for letter in sorted(letters, key=lambda row: publication(row.get("PublishDateTime")) or "", reverse=True):
            if (kind := notice_kind(letter.get("Title", ""))) and trace_number(letter) and verified_parent(ticker, letter):
                selected.setdefault(kind, letter)
        people, sources = {}, {}
        for kind in ("board", "agm"):
            if kind not in selected:
                continue
            letter = selected[kind]
            path = acquire(letter, fetch)
            if path is None:
                print(ticker, kind, trace_number(letter), "missing local source")
                continue
            sources[kind] = dict(tracingNo=trace_number(letter), url=official_url(letter),
                                 publishedAt=publication(letter["PublishDateTime"]))
            for national_id, values in parse(path).items():
                person = people.setdefault(national_id, {})
                person.update({key: value for key, value in values.items() if value and not person.get(key)})
                if kind == "agm" and values.get("role"):
                    person["role"] = " / ".join(dict.fromkeys(
                        role for value in (person.get("role"), values["role"]) if value for role in value.split(" / ")))
        if not people:
            continue
        board = dict(sources=sources, people=[])
        for national_id, person in people.items():
            public_id = registry.setdefault(national_id, str(uuid4()))
            result["executiveProfiles"].setdefault(public_id, dict(name=person["name"], sections=[]))
            sections = result["executiveProfiles"][public_id]["sections"]
            if person.get("history") and not sections:
                sections.append(dict(label="اهم سوابق سه سال اخیر", text=person["history"]))
            row = {key: person.get(key, "") for key in ("role", "entity", "status", "overThree", "accepted", "article4")}
            board["people"].append(dict(profileId=public_id, education=" — ".join(
                person[key] for key in ("degree", "study") if person.get(key)), **row))
        result["boardGovernance"]["ISS_" + ISSUER_REGISTRY[ticker]["code"]] = board
    registry_path.write_text(json.dumps(registry), encoding="utf-8")
    (CACHE / "board_governance_review.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ticker", choices=ISSUER_REGISTRY)
    parser.add_argument("--fetch", action="store_true", help="Manually download documents identified in the local search cache")
    args = parser.parse_args()
    collect([args.ticker] if args.ticker else ISSUER_REGISTRY, args.fetch)
