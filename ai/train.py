#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""铁路沿线目标入侵检测训练脚本（Ultralytics YOLOv8/YOLO11）。

类别：person(人员) / vehicle(车辆) / animal(动物)。

用法示例：
    python ai/train.py --weights yolo11n.pt --device cpu --epochs 80 --batch 8
    python ai/train.py --weights yolo11m.pt --device 0 --epochs 150 --batch 16 --imgsz 1280
    python ai/train.py --resume ai/runs/detect/rail-intrusion/weights/last.pt

产物：<project>/<name>/weights/{best,last}.pt 及 results.csv、PR/混淆矩阵图。
"""
import argparse
import sys
from pathlib import Path

AI_DIR = Path(__file__).resolve().parent
DEFAULT_DATA = AI_DIR / "datasets" / "railway-intrusion" / "data.yaml"
DEFAULT_PROJECT = AI_DIR / "runs" / "detect"


def parse_args():
    p = argparse.ArgumentParser(description="铁路入侵检测 YOLO 训练")
    p.add_argument("--data", type=Path, default=DEFAULT_DATA, help="data.yaml 路径")
    p.add_argument("--weights", default="yolo11n.pt", help="预训练权重或本地 .pt")
    p.add_argument("--epochs", type=int, default=120)
    p.add_argument("--imgsz", type=int, default=1280, help="输入分辨率，俯视小目标建议 1280")
    p.add_argument("--batch", type=int, default=16)
    p.add_argument("--device", default="0", help="0 / 0,1 / cpu")
    p.add_argument("--workers", type=int, default=8)
    p.add_argument("--project", type=Path, default=DEFAULT_PROJECT)
    p.add_argument("--name", default="rail-intrusion", help="实验名，即产物子目录名")
    p.add_argument("--resume", default=None, help="续训用 last.pt/best.pt 路径")
    p.add_argument("--lr0", type=float, default=0.01, help="初始学习率")
    p.add_argument("--lrf", type=float, default=0.01, help="末段学习率 = lr0*lrf")
    p.add_argument("--patience", type=int, default=30, help="早停轮数")
    p.add_argument("--cache", action="store_true", default=False, help="图片缓存进内存")
    p.add_argument("--plots", action="store_true", default=True, help="保存指标曲线图")
    p.add_argument("--save-period", type=int, default=10, help="每隔 N 轮存一次权重")
    # 数据增强（训练集过小时适当放宽）
    p.add_argument("--degrees", type=float, default=0.0, help="随机旋转角度范围")
    p.add_argument("--translate", type=float, default=0.1, help="随机平移比例")
    p.add_argument("--scale", type=float, default=0.5, help="随机缩放比例")
    p.add_argument("--hsv_h", type=float, default=0.015)
    p.add_argument("--hsv_s", type=float, default=0.7)
    p.add_argument("--hsv_v", type=float, default=0.4)
    return p.parse_args()


def check_dataset(data):
    if not data.is_file():
        sys.exit(f"找不到数据配置：{data}\n请先运行 ai/split_dataset.py 生成 data.yaml，或用 --data 指定 yaml")
    return data


def main():
    args = parse_args()
    check_dataset(args.data)

    from ultralytics import YOLO

    model = YOLO(args.resume) if args.resume else YOLO(args.weights)
    print(f"训练: data={args.data}  weights={args.weights}  "
          f"epochs={args.epochs} imgsz={args.imgsz} batch={args.batch} device={args.device}")
    print(f"产物目录: {args.project}/{args.name}")

    model.train(
        data=str(args.data),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        device=args.device,
        workers=args.workers,
        project=str(args.project),
        name=args.name,
        lr0=args.lr0,
        lrf=args.lrf,
        patience=args.patience,
        cache=args.cache,
        plots=args.plots,
        save_period=args.save_period,
        degrees=args.degrees,
        translate=args.translate,
        scale=args.scale,
        hsv_h=args.hsv_h,
        hsv_s=args.hsv_s,
        hsv_v=args.hsv_v,
        exist_ok=True,
    )

    best = Path(args.project) / args.name / "weights" / "best.pt"
    # 用 best 权重在验证集上独立复评
    metrics = YOLO(str(best)).val(data=str(args.data), imgsz=args.imgsz, device=args.device, split="val")
    print(f"验证集: mAP50={metrics.box.map50:.4f}  mAP50-95={metrics.box.map:.4f}  "
          f"P={metrics.box.mp:.4f}  R={metrics.box.mr:.4f}  best={best}")
    print("如需部署格式，执行: python ai/export.py --weights " + str(best))


if __name__ == "__main__":
    main()
