import sys
import json
import cv2
from ultralytics import YOLO
import os
import warnings
import time

image_path = sys.argv[1]

# YOLO のログ完全無効化
warnings.filterwarnings("ignore")
os.environ["YOLO_VERBOSE"] = "False"

model = YOLO("best.pt")

def predict_and_draw(image_path):
    results = model(image_path, verbose=False)
    r = results[0]

    img = cv2.imread(image_path)

    out_dir = "outputs"
    os.makedirs(out_dir, exist_ok=True)
    out_path = os.path.join(out_dir, f"output_{int(time.time()*1000)}.jpg")

    detected = []  # ★ ラベル＋精度を両方返すリスト

    # バウンディングボックス描画
    for box, cls, conf in zip(
        r.boxes.xyxy.tolist(),
        r.boxes.cls.tolist(),
        r.boxes.conf.tolist()
    ):
        x1, y1, x2, y2 = map(int, box)
        label_name = model.names[int(cls)]
        label = f"{label_name} {conf:.2f}"

        detected.append({
            "label": label_name,
            "confidence": float(conf)
        })

        cv2.rectangle(img, (x1, y1), (x2, y2), (0, 255, 0), 2)
        cv2.putText(
            img, label, (x1, y1 - 10),
            cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 0), 2
        )

    cv2.imwrite(out_path, img)
    return out_path, detected


if __name__ == "__main__":
    image_path = sys.argv[1]

    out_path, detected = predict_and_draw(image_path)

        # ラベルだけ抽出
    labels_only = [d["label"] for d in detected]

    result = {
            "success": True,
    "imageUrl": f"/{out_path}",   # Node.js側から参照できる相対パスにする
    "labels": labels_only             # [{"label": "薬剤名", "confidence": 0.95}, ...]
    }


    print(json.dumps(result))
