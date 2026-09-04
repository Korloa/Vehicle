#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""离线推理：对图片/视频/摄像头跑模型，输出检测清单并另存带框结果。

用法：
    python ai/predict.py --source 无人机.mp4
    python ai/predict.py --source src/image.png --conf 0.35
"""
import argparse
from pathlib import Path

AI_DIR = Path(__file__).resolve().parent
DEFAULT_WEIGHTS = AI_DIR / "runs" / "detect" / "rail-intrusion" / "weights" / "best.pt"


def parse_args():
    p = argparse.ArgumentParser(description="离线推理")
    p.add_argument("--source", default="src/image.png",
                   help="图片/视频/目录/rtsp/摄像头序号（仓库根目录相对或绝对路径）")
    p.add_argument("--weights", type=Path, default=DEFAULT_WEIGHTS)
    p.add_argument("--conf", type=float, default=0.35)
    p.add_argument("--iou", type=float, default=0.45)
    p.add_argument("--device", default="cpu")
    p.add_argument("--imgsz", type=int, default=1280)
    p.add_argument("--project", type=Path, default=AI_DIR / "runs" / "predict")
    return p.parse_args()


def main():
    args = parse_args()
    if not args.weights.is_file():
        raise SystemExit(f"找不到权重：{args.weights}")

    from ultralytics import YOLO

    model = YOLO(str(args.weights))
    results = model.predict(
        source=str(args.source),
        conf=args.conf,
        iou=args.iou,
        device=args.device,
        imgsz=args.imgsz,
        save=True,
        save_txt=True,
        save_conf=True,
        project=str(args.project),
        name="latest",
        exist_ok=True,
        verbose=False,
    )

    for r in results:
        if not r.boxes or len(r.boxes) == 0:
            print(f"[{r.path}] 无目标")
            continue
        print(f"[{r.path}] 检出 {len(r.boxes)} 个目标：")
        for b in r.boxes:
            x1, y1, x2, y2 = (int(v) for v in b.xyxy[0].tolist())
            print(f"    {r.names[int(b.cls[0])]:<7} conf={float(b.conf[0]):.3f}  "
                  f"bbox=[{x1},{y1},{x2},{y2}] w={x2 - x1} h={y2 - y1}")
    print("结果已保存到:", args.project / "latest")


if __name__ == "__main__":
    main()
