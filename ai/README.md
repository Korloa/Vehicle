# AI 模型训练与部署 —— 铁路沿线目标入侵检测

本目录为本工程补充“模型训练”与“模型部署”两部分完整代码。
检测任务：识别巡检画面(无人机/机器人)中侵入铁路沿线的 **人员 / 车辆 / 动物(活物)**，命中即生成告警并接入现有 Node 后端。

```
┌────────────────────┐    /api/detect     ┌────────────────────┐    /detect      ┌────────────────────────┐
│  大屏前端 orginal   │  ─────────────────►│  Node 后端(3001)    │ ───────────────► │ AI 推理服务(8000)       │
│  推流客户端(可选)    │                    │  server/detector.js │                  │  ai/deploy/inference_  │
└────────────────────┘                    └─────────┬──────────┘                  │  service.py  (YOLO)     │
                                                    │ 命中目标 → 写 SQLite 告警       └────────────────────────┘
                                                    ▼
                                      reports/detections/*.jpg 取证快照
                                      intrusion_alerts 表(可 GET /api/intrusion/alerts 查询)
```

## 目录结构

| 文件 | 作用 |
|---|---|
| `dataset.yaml` (datasets/railway-intrusion/) | 类别：person/vehicle/animal 的数据配置样例 |
| `split_dataset.py` | 把标注图+YOLO txt 自动切 train/val 并生成 data.yaml |
| `train.py` | **模型训练代码**（Ultralytics YOLOv8/YOLO11，含增强/续训/评测） |
| `export.py` | 训练后导出 ONNX/TorchScript/TensorRT 等部署格式 |
| `predict.py` | 离线对图片/视频做推理演示 |
| `deploy/inference_service.py` | **模型部署代码**：FastAPI 推理服务（供 Node 调用） |
| `deploy/demo_stream_client.py` | 联调演示：抽帧推给 Node 后端，触发入侵告警 |
| `requirements.txt` / `requirements-deploy.txt` | 训练 / 部署依赖 |

## 一、训练

```bash
# 1) 装依赖（有 GPU 先装 CUDA 版 torch，见 requirements.txt 注释）
pip install -r ai/requirements.txt

# 2) 准备数据：把标注好的图片放 ai/raw_data/images，同名 YOLO txt 放 ai/raw_data/labels
python ai/split_dataset.py --classes person,vehicle,animal --val 0.1 --test 0.1

# 3) 开始训练（无显卡用 --device cpu）
python ai/train.py --weights yolo11n.pt --device cpu --epochs 80 --batch 8
#   有显卡、追求精度：
python ai/train.py --weights yolo11m.pt --device 0 --epochs 150 --batch 16 --imgsz 1280

# 4) (可选) 导出部署格式
python ai/export.py --weights ai/runs/detect/rail-intrusion/weights/best.pt --format onnx
```

训练产物在 `ai/runs/detect/rail-intrusion/`，部署用 `weights/best.pt`（或导出的 `.onnx`）。

## 二、部署

```bash
# 1) 推理服务（模型侧）
pip install -r ai/requirements-deploy.txt
python ai/deploy/inference_service.py \
    --weights ai/runs/detect/rail-intrusion/weights/best.pt \
    --host 127.0.0.1 --port 8000 --device cpu

# 2) Node 后端（已接入 server/detector.js，启动一次即可）
npm start        # 或 start-server.cmd

# 3) 验证整条链路
curl -X POST http://127.0.0.1:3001/api/detect \
     -H "Content-Type: application/json" \
     -d '{"image":"<图片base64>","source":"uav","sourceId":"UAV-07","loc":"K123+940"}'
curl http://127.0.0.1:3001/api/intrusion/alerts?limit=10
curl -X PATCH http://127.0.0.1:3001/api/intrusion/alerts/1 \
     -H "Content-Type: application/json" -d '{"status":"acked"}'
```

### 对视频/摄像头做端到端演示
```bash
python ai/deploy/demo_stream_client.py --source 无人机.mp4 --every 30 \
    --node http://127.0.0.1:3001 --source-id UAV-07 --loc "K123+940"
```
推理服务或 Node 端断开会自动报错并继续尝试，不会拖垮平台其余功能
（`/api/detect` 失败返回 5xx，`/api/intrusion/alerts` 等查询始终可用）。

## 三、自行调整点

- **类别**：如要加“障碍物/大型异物”，在 `data.yaml` 与 `split_dataset.py --classes` 增加类名即可。
- **小目标精度**：无人机俯视目标偏小，优先 `--imgsz 1280` 与更大模型。
- **接入大屏**：前端如需展示最新告警，轮询 `/api/intrusion/alerts`，快照图在 `snapshot` 字段
  （相对仓库根的 web 路径，可直接 <img> 引用）。
- **鉴权/跨域**：推理服务仅监听 127.0.0.1 时不对公网开放；如需远程调用请自行加 token。

> 本代码为参考实现，需自行完成数据标注与训练后才有可用权重；
> 推理服务在加载到合法模型前会启动失败并给出明确提示，属预期行为。
