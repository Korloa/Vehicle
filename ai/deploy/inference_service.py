#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""模型推理服务 (FastAPI)：供 Node 后端 server/detector.js 转发图片调用。

调用链：大屏/推流客户端 -> Node(3001 /api/detect) -> 本服务(8000 /detect)

启动：
    python ai/deploy/inference_service.py --weights ai/runs/detect/rail-intrusion/weights/best.pt

环境变量（可被同名命令行参数覆盖）：MODEL_PATH / DEVICE / CONF / IOU / HOST / PORT

接口：
    GET  /health                  存活检查
    GET  /models                  类别等模型元信息
    POST /detect                  请求体 {"image": "<base64 或 dataURL>"[, conf][, iou]}
    POST /detect/file             multipart 上传图片

/detect 响应：detections 数组元素含 class_id/class_name/conf/bbox[x1,y1,x2,y2]/area，
bbox 为原图像素坐标。
"""
import argparse
import base64
import os
from pathlib import Path
from typing import List, Optional

import cv2
import numpy as np

try:
    import uvicorn
    from fastapi import FastAPI, File, HTTPException, Query, UploadFile
    from fastapi.middleware.cors import CORSMiddleware
    from pydantic import BaseModel
except ImportError:
    raise SystemExit("缺少运行依赖，请先执行: pip install -r ai/requirements-deploy.txt")

AI_DIR = Path(__file__).resolve().parent.parent
DEFAULT_WEIGHTS = AI_DIR / "runs" / "detect" / "rail-intrusion" / "weights" / "best.pt"

WEIGHTS = Path(os.environ.get("MODEL_PATH", str(DEFAULT_WEIGHTS)))
DEVICE = os.environ.get("DEVICE", "cpu")
DEFAULT_CONF = float(os.environ.get("CONF", "0.35"))
DEFAULT_IOU = float(os.environ.get("IOU", "0.45"))
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "8000"))

_model = None


class DetectRequest(BaseModel):
    image: str                       # 纯 base64 或 data:image/...;base64, 前缀
    conf: Optional[float] = None     # 缺省用服务默认阈值
    iou: Optional[float] = None


def get_model():
    """单例加载；.pt/.onnx/.torchscript 均交给 Ultralytics 统一加载。"""
    global _model
    if _model is None:
        if not WEIGHTS.is_file():
            raise RuntimeError(f"模型文件不存在：{WEIGHTS}，请先训练或用 export.py 导出")
        from ultralytics import YOLO
        _model = YOLO(str(WEIGHTS))
    return _model


def image_from_b64(image_b64: str) -> np.ndarray:
    raw = (image_b64 or "").strip()
    if not raw:
        raise HTTPException(400, "image 为空")
    if raw.startswith("data:"):
        raw = raw.split(",", 1)[-1]
    try:
        buf = np.frombuffer(base64.b64decode(raw), dtype=np.uint8)
    except Exception as exc:
        raise HTTPException(400, f"base64 解码失败: {exc}") from exc
    img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(400, "图片解码失败，请确认是 jpg/png 等有效图像")
    return img


def run_detect(img: np.ndarray, conf: Optional[float], iou: Optional[float]) -> dict:
    model = get_model()
    conf = conf if conf is not None else DEFAULT_CONF
    iou = iou if iou is not None else DEFAULT_IOU

    results = model.predict(source=img, conf=conf, iou=iou, device=DEVICE, verbose=False)
    r = results[0]
    h, w = r.orig_shape[:2]

    detections: List[dict] = []
    for box in r.boxes:
        x1, y1, x2, y2 = (float(v) for v in box.xyxy[0].tolist())
        class_id = int(box.cls[0])
        detections.append({
            "class_id": class_id,
            "class_name": r.names[class_id],
            "conf": round(float(box.conf[0]), 4),
            "bbox": [round(x1), round(y1), round(x2), round(y2)],
            "area": round((x2 - x1) * (y2 - y1), 1),
        })
    return {
        "engine": {"model": str(WEIGHTS), "task": model.task, "classes": len(r.names)},
        "image": {"width": w, "height": h},
        "detections": detections,
    }


def build_app() -> FastAPI:
    app = FastAPI(title="Railway Intrusion Detection Service", version="2.0.0")
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

    @app.get("/health")
    def health():
        return {"ok": True, "model_loaded": _model is not None, "model_path": str(WEIGHTS)}

    @app.get("/models")
    def models_info():
        model = get_model()
        return {"ok": True, "model": str(WEIGHTS), "names": model.names, "task": model.task}

    @app.post("/detect")
    def detect(req: DetectRequest):
        img = image_from_b64(req.image)
        return {"ok": True, **run_detect(img, req.conf, req.iou)}

    @app.post("/detect/file")
    async def detect_file(
        file: UploadFile = File(...),
        conf: float = Query(default=DEFAULT_CONF),
        iou: float = Query(default=DEFAULT_IOU),
    ):
        buf = np.frombuffer(await file.read(), dtype=np.uint8)
        img = cv2.imdecode(buf, cv2.IMREAD_COLOR)
        if img is None:
            raise HTTPException(400, "图片解码失败")
        return {"ok": True, **run_detect(img, conf, iou)}

    return app


def main():
    global WEIGHTS, HOST, PORT, DEVICE, DEFAULT_CONF
    p = argparse.ArgumentParser(description="铁路入侵检测推理服务")
    p.add_argument("--weights", type=Path, default=WEIGHTS)
    p.add_argument("--host", default=HOST)
    p.add_argument("--port", type=int, default=PORT)
    p.add_argument("--device", default=DEVICE)
    p.add_argument("--conf", type=float, default=DEFAULT_CONF)
    args = p.parse_args()
    WEIGHTS, HOST, PORT, DEVICE, DEFAULT_CONF = (
        Path(args.weights), args.host, args.port, args.device, args.conf,
    )
    get_model()  # 启动前预加载，提前暴露模型路径错误
    print(f"推理服务已就绪: http://{HOST}:{PORT}  模型: {WEIGHTS}")
    uvicorn.run(build_app(), host=HOST, port=PORT, log_level="info")


if __name__ == "__main__":
    main()
