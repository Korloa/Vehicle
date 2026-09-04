#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 YOLO 标注数据按比例切分为 train/val/test 并生成 data.yaml。

输入（默认）：
    ai/raw_data/images/xxx.jpg
    ai/raw_data/labels/xxx.txt   每行: <class_id> <cx> <cy> <w> <h>
输出（默认）：ai/datasets/railway-intrusion/{images,labels}/{train,val,test} + data.yaml

用法：
    python ai/split_dataset.py --images ai/raw_data/images --labels ai/raw_data/labels \
        --classes person,vehicle,animal --val 0.1 --test 0.1
"""
import argparse
import random
import shutil
import sys
from pathlib import Path

AI_DIR = Path(__file__).resolve().parent
DEFAULT_DST = AI_DIR / "datasets" / "railway-intrusion"

IMG_SUFFIXES = {".jpg", ".jpeg", ".png", ".bmp", ".webp", ".tif", ".tiff"}


def parse_args():
    p = argparse.ArgumentParser(description="切分铁路入侵检测 YOLO 标注数据")
    p.add_argument("--images", type=Path, default=AI_DIR / "raw_data" / "images", help="原始图片目录")
    p.add_argument("--labels", type=Path, default=AI_DIR / "raw_data" / "labels", help="YOLO txt 目录")
    p.add_argument("--dst", type=Path, default=DEFAULT_DST, help="输出数据集根目录")
    p.add_argument("--classes", default="person,vehicle,animal", help="类别名，顺序与标注 class_id 一致")
    p.add_argument("--val", type=float, default=0.1, help="验证集比例")
    p.add_argument("--test", type=float, default=0.0, help="测试集比例")
    p.add_argument("--seed", type=int, default=0)
    p.add_argument("--min-boxes", type=int, default=1, help="至少含几个标注框的图片才保留")
    return p.parse_args()


def collect_samples(images_dir, labels_dir, min_boxes):
    """返回 [(image_path, label_path)]，缺标签或框数不足的跳过。"""
    samples = []
    for img in sorted(images_dir.iterdir()):
        if img.suffix.lower() not in IMG_SUFFIXES:
            continue
        label = labels_dir / (img.stem + ".txt")
        if not label.exists():
            print(f"[skip] 缺少标签: {img.name}")
            continue
        n_boxes = sum(1 for line in label.read_text(encoding="utf-8").splitlines() if line.strip())
        if n_boxes < min_boxes:  # min_boxes=0 时保留空标签图（负样本）
            print(f"[skip] 框数不足({n_boxes}): {img.name}")
            continue
        samples.append((img, label))
    return samples


def copy_pair(dst_root, split, img_path, label_path):
    img_dir = dst_root / "images" / split
    lab_dir = dst_root / "labels" / split
    img_dir.mkdir(parents=True, exist_ok=True)
    lab_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(img_path, img_dir / img_path.name)
    shutil.copy2(label_path, lab_dir / label_path.name)


def write_data_yaml(dst_root, classes, counts):
    """生成 Ultralytics data.yaml，路径相对本文件解析。"""
    lines = ["path: .", "train: images/train", "val: images/val", "test: images/test", "names:"]
    lines += [f"  {i}: {name}" for i, name in enumerate(classes)]
    yaml_path = dst_root / "data.yaml"
    yaml_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"切分统计: train={counts['train']} val={counts['val']} test={counts['test']}")
    print(f"data.yaml -> {yaml_path}")


def main():
    args = parse_args()
    classes = [c.strip() for c in args.classes.split(",") if c.strip()]
    if not classes:
        sys.exit("--classes 不能为空")
    if not args.images.is_dir() or not args.labels.is_dir():
        sys.exit(f"找不到标注目录：{args.images} / {args.labels}")

    samples = collect_samples(args.images, args.labels, args.min_boxes)
    if not samples:
        sys.exit("没有可用样本，请检查标注目录或放宽 --min-boxes")
    print(f"共收集 {len(samples)} 张带标注图片")

    random.seed(args.seed)
    random.shuffle(samples)

    n = len(samples)
    n_test = int(round(n * args.test))
    n_val = int(round(n * args.val))
    n_train = n - n_val - n_test
    if n_train < 1 or n_val < 1:
        sys.exit("train/val 数量不足，请调低 val/test 比例")

    # 尾部取 test，其前取 val，剩余为 train（避免 -0 切片取到全量的坑）
    test_set = samples[n - n_test:] if n_test else []
    val_set = samples[n - n_test - n_val:n - n_test]
    train_set = samples[:n_train]

    for img, lab in train_set:
        copy_pair(args.dst, "train", img, lab)
    for img, lab in val_set:
        copy_pair(args.dst, "val", img, lab)
    for img, lab in test_set:
        copy_pair(args.dst, "test", img, lab)

    write_data_yaml(args.dst, classes, {"train": len(train_set), "val": len(val_set), "test": len(test_set)})
    print("下一步: python ai/train.py --data " + str(args.dst / "data.yaml"))


if __name__ == "__main__":
    main()
