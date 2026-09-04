#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 best.pt 导出为部署格式：onnx(默认) / torchscript / openvino / tensorrt。

用法：
    python ai/export.py --weights ai/runs/detect/rail-intrusion/weights/best.pt --format onnx
"""
import argparse
import sys
from pathlib import Path

AI_DIR = Path(__file__).resolve().parent
DEFAULT_WEIGHTS = AI_DIR / "runs" / "detect" / "rail-intrusion" / "weights" / "best.pt"


def parse_args():
    p = argparse.ArgumentParser(description="导出部署格式")
    p.add_argument("--weights", type=Path, default=DEFAULT_WEIGHTS)
    p.add_argument("--format", default="onnx",
                   choices=["onnx", "torchscript", "openvino", "tensorrt"])
    p.add_argument("--imgsz", type=int, default=1280)
    p.add_argument("--dynamic", action="store_true", default=True, help="ONNX 动态宽高")
    p.add_argument("--half", action="store_true", default=False, help="FP16")
    p.add_argument("--simplify", action="store_true", default=True, help="onnxsim 简化")
    p.add_argument("--opset", type=int, default=12)
    return p.parse_args()


def main():
    args = parse_args()
    if not args.weights.is_file():
        sys.exit(f"找不到权重：{args.weights}，请先运行 ai/train.py")

    from ultralytics import YOLO

    model = YOLO(str(args.weights))
    fmt = args.format
    export_args = dict(format=fmt, imgsz=args.imgsz, simplify=args.simplify, opset=args.opset)
    if fmt in ("torchscript", "tensorrt"):
        export_args["dynamic"] = False
    if fmt == "tensorrt":
        export_args["half"] = True   # TensorRT 落地一般固定尺寸 + FP16

    print(f"导出 {args.weights.name} -> {fmt} ...")
    out = model.export(**export_args)
    print("导出成功:", out)


if __name__ == "__main__":
    main()
