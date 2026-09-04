#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""联调演示：把视频按间隔抽帧，POST 到 Node 后端 /api/detect，触发入侵告警落库。

链路：本脚本 -> Node(3001 /api/detect) -> 推理服务(8000 /detect)

用法（需先分别启动推理服务与 Node 后端）：
    python ai/deploy/demo_stream_client.py --source 无人机.mp4 --every 30 \
        --node http://127.0.0.1:3001 --source-id UAV-07 --loc "K123+940"
按 q 退出；--once 播完一遍即退出，否则循环。
"""
import argparse
import base64
import time

import cv2
import requests

DEFAULT_NODE = "http://127.0.0.1:3001"


def parse_args():
    p = argparse.ArgumentParser(description="把视频帧推给 Node 后端做检测")
    p.add_argument("--source", default="无人机.mp4", help="视频文件/rtsp/摄像头序号")
    p.add_argument("--node", default=DEFAULT_NODE, help="Node 后端地址")
    p.add_argument("--every", type=int, default=30, help="每隔多少帧抽检 1 帧")
    p.add_argument("--conf", type=float, default=0.35)
    p.add_argument("--source-id", default="UAV-07", help="设备编号")
    p.add_argument("--source-type", default="uav", choices=["uav", "robot"], help="设备类型")
    p.add_argument("--loc", default="K123+940", help="线路里程位置")
    p.add_argument("--once", action="store_true", help="播完一遍即退出")
    return p.parse_args()


def main():
    args = parse_args()
    cap = cv2.VideoCapture(args.source)
    if not cap.isOpened():
        raise SystemExit(f"打不开视频源：{args.source}")

    frame_idx = 0
    push_count = 0
    alert_count = 0

    try:
        while True:
            ok, frame = cap.read()
            if not ok:
                if args.once:
                    break
                cap.set(cv2.CAP_PROP_POS_FRAMES, 0)  # 循环播放
                continue

            frame_idx += 1
            if frame_idx % args.every != 0:
                continue

            ok, jpg = cv2.imencode(".jpg", frame)
            if not ok:
                continue
            image_b64 = base64.b64encode(jpg.tobytes()).decode("ascii")

            try:
                resp = requests.post(
                    f"{args.node}/api/detect",
                    json={
                        "image": image_b64,
                        "source": args.source_type,
                        "sourceId": args.source_id,
                        "loc": args.loc,
                        "conf": args.conf,
                    },
                    timeout=20,
                )
                resp.raise_for_status()
                data = resp.json()
            except requests.RequestException as exc:
                print(f"[err] 第{frame_idx}帧推送失败: {exc}")
                time.sleep(1)
                continue

            push_count += 1
            dets = data.get("detections") or []
            if dets:
                alert_count += data.get("alert_count", 0)
                summary = {d["class_name"]: d["conf"] for d in dets}
                print(f"[帧 {frame_idx:>6}] 检出 {len(dets)} 目标 {summary} "
                      f"-> 新告警 {data.get('alert_count', 0)} 条")
            if push_count % 10 == 0:
                print(f"[进度] 已推送 {push_count} 帧, 累计告警 {alert_count} 条")

            if cv2.waitKey(1) & 0xFF == ord("q"):
                break
    finally:
        cap.release()
        cv2.destroyAllWindows()

    print(f"演示结束：共推送 {push_count} 帧，产生 {alert_count} 条告警")


if __name__ == "__main__":
    main()
