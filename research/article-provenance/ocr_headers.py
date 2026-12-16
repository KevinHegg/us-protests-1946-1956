#!/usr/bin/env python3
"""Re-OCR authorized, locally supplied article-header crops; never infer attribution."""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import subprocess
from PIL import Image, ImageOps

def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--images", type=Path, required=True, help="Root of supplied scan images")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--lang", default="eng")
    parser.add_argument("--psm", type=int, choices=[3, 4, 6, 11], default=6)
    args = parser.parse_args()
    root = args.images.resolve()
    args.out.mkdir(parents=True, exist_ok=True)
    crops = args.out / "crops"
    crops.mkdir(exist_ok=True)
    with args.manifest.open(newline="", encoding="utf-8-sig") as handle:
        rows = list(csv.DictReader(handle))
    seen, records = set(), []
    for row in rows:
        key = (row["cluster_key"].strip(), row["page_key"].strip())
        if not all(key) or key in seen:
            raise ValueError(f"Missing or duplicate cluster/page identity: {key}")
        seen.add(key)
        image_path = (root / row["image_path"]).resolve()
        if not image_path.is_relative_to(root) or not image_path.is_file():
            raise ValueError(f"Image missing or outside input root: {image_path}")
        rect = [row.get(name, "").strip() for name in ("left", "top", "right", "bottom")]
        if any(rect) and not all(rect):
            raise ValueError(f"Incomplete crop coordinates: {key}")
        image_sha = digest(image_path)
        with Image.open(image_path) as original:
            image = ImageOps.exif_transpose(original).convert("RGB")
            width, height = image.size
            box = tuple(map(int, rect)) if all(rect) else (0, 0, width, height)
            if not (0 <= box[0] < box[2] <= width and 0 <= box[1] < box[3] <= height):
                raise ValueError(f"Crop outside image: {key} {box}")
            crop = image.crop(box)
            filename = hashlib.sha256(json.dumps([key, image_sha, box]).encode()).hexdigest()[:24]+".png"
            crop_path = crops / filename
            crop.save(crop_path)
        raw_text = subprocess.run(["tesseract", str(crop_path), "stdout", "-l", args.lang,
                                    "--psm", str(args.psm)], check=True, capture_output=True,
                                   text=True).stdout
        records.append(dict(eventKey=key[0], pageKey=key[1], pageUrl=row["page_url"],
                            imagePath=str(image_path.relative_to(root)), imageSHA256=image_sha,
                            cropBox=box, cropPath=str(crop_path.relative_to(args.out)),
                            cropSHA256=digest(crop_path), ocrRaw=raw_text,
                            status="machine_ocr_pending_visual_review", language=args.lang, psm=args.psm))
    output = args.out / "ocr_pending_review.jsonl"
    tmp = output.with_suffix(".tmp")
    with tmp.open("w", encoding="utf-8") as handle:
        for record in records:
            handle.write(json.dumps(record, ensure_ascii=False)+"\n")
    tmp.replace(output)
    print(f"{len(records)} crops OCRed; visual review still required: {output}")

if __name__ == "__main__":
    main()
