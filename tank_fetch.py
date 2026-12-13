#!/usr/bin/env python3
# 每 10 分钟由 GitHub Actions 调用：从米家云读鱼缸水温，写入 tank.json
import json
import os
import sys
import time

from mijiaAPI import mijiaAPI

DID = "928061533"
AUTH_PATH = "/tmp/mi_auth.json"


def main() -> int:
    raw = os.environ.get("MI_AUTH", "").strip()
    if not raw:
        print("MI_AUTH secret is empty")
        return 1
    with open(AUTH_PATH, "w", encoding="utf-8") as f:
        f.write(raw)

    api = mijiaAPI(AUTH_PATH)
    props = [
        {"did": DID, "siid": 2, "piid": 6},  # 水温
        {"did": DID, "siid": 6, "piid": 1},  # 滤芯寿命
    ]
    res = api.get_devices_prop(props)

    temp = None
    filt = None
    for item in res:
        if item.get("siid") == 2 and item.get("piid") == 6:
            temp = item.get("value")
        elif item.get("siid") == 6 and item.get("piid") == 1:
            filt = item.get("value")

    if temp is None:
        print("no temperature in response: %s" % res)
        return 1

    ts = int(time.time())
    data = {
        "t": int(temp),
        "f": int(filt) if filt is not None else None,
        "ts": ts,
        "at": time.strftime("%Y-%m-%d %H:%M", time.gmtime(ts + 8 * 3600)),
    }
    with open("tank.json", "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    print(json.dumps(data, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())
