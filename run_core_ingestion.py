"""Run CampusAssist ingestion only for the initial ten core documents."""

from __future__ import annotations

import json
from pathlib import Path

from campusassist_ingestion.pipeline import ingest_pdf


CORE_DOCUMENT_IDS = {
    "DOC001",
    "DOC002",
    "DOC003",
    "DOC004",
    "DOC005",
    "DOC006",
    "DOC007",
    "DOC008",
    "DOC009",
    "DOC010",
    "DOC011",
    "DOC012",
    "DOC013",
    "DOC014",
    "DOC015",
    "DOC016",
    "DOC017",
    "DOC018",
    "DOC020",
}


def main() -> None:
    raw_root = Path("data/raw")
    output_dir = Path("data/processed/core")
    output_dir.mkdir(parents=True, exist_ok=True)

    pdfs = [
        path
        for path in sorted(raw_root.rglob("*.pdf"))
        if path.name.upper().startswith(tuple(CORE_DOCUMENT_IDS))
    ]
    for pdf_path in pdfs:
        record = ingest_pdf(pdf_path)
        output_path = output_dir / f"{record['document_id']}.json"
        output_path.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        methods = ", ".join(page["extraction_method"] for page in record["pages"])
        print(
            f"{record['document_id']}: {record['classification']}; "
            f"pages={record['pdf_properties']['page_count']}; methods={methods}"
        )
    print(f"Created {len(pdfs)} document record(s) in {output_dir}")


if __name__ == "__main__":
    main()
