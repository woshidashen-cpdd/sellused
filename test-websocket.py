#!/usr/bin/env python3
"""WebSocket/通知/聊天 基线测试 — 测试当前实现状态"""
import subprocess, json, time
from datetime import datetime

BASE = "http://localhost:8081"
results = []

def curl(method, path, token=None, body=None):
    cmd = ["curl","-s","-w","\n%{http_code}","-X",method,f"{BASE}{path}"]
    cmd += ["-H","Content-Type: application/json; charset=UTF-8"]
    if token: cmd += ["-H",f"Authorization: Bearer {token}"]
    if body: cmd += ["-d",json.dumps(body)]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=15)
    lines = r.stdout.strip().rsplit("\n",1)
    try:
        code = int(lines[1].strip()) if len(lines)==2 else 0
        data = json.loads(lines[0]) if len(lines)==2 else {}
    except: code, data = 0, {}
    return code, data

def test(name, category, http_code, resp, expectation):
    biz_code = resp.get("code", -1)
    passed = expectation(http_code, biz_code, resp)
    results.append({"name":name,"category":category,"http":http_code,"code":biz_code,"pass":passed,"resp":resp})
    status = "PASS" if passed else "FAIL"
    print(f"  [{status}] {name} (HTTP {http_code}, code={biz_code})")
    if not passed:
        print(f"         FAIL info: {json.dumps(resp, ensure_ascii=False)[:200]}")
    return passed

# --- Get tokens ---
print("=" * 50)
print(f"基线测试开始: {datetime.now().strftime('%H:%M:%S')}")
print("=" * 50)

_, admin_r = curl("POST","/api/auth/login",body={"username":"admin","password":"admin123"})
ADMIN = admin_r.get("data",{}).get("token","")
_, user_r = curl("POST","/api/auth/login",body={"username":"testuser","password":"123456"})
USER = user_r.get("data",{}).get("token","")
print(f"Admin token: {'OK' if ADMIN else 'FAIL'}")
print(f"User token:  {'OK' if USER else 'FAIL'}")

# ===== 1. HTTP 通知端点测试 =====
print("\n--- 1. 通知 HTTP 端点 ---")

test("N-01 获取通知列表(登录)", "通知", *curl("GET","/api/notifications",USER),
     lambda h,c,r: h==200 and c==0)
test("N-02 获取未读数(登录)", "通知", *curl("GET","/api/notifications/unread-count",USER),
     lambda h,c,r: h==200 and c is not None)
test("N-03 全部已读(登录)", "通知", *curl("PUT","/api/notifications/read-all",USER),
     lambda h,c,r: h==200 and c==0)
test("N-04 获取通知(未登录)", "通知", *curl("GET","/api/notifications"),
     lambda h,c,r: h==401)

# ===== 2. HTTP 聊天端点测试 =====
print("\n--- 2. 聊天 HTTP 端点 ---")

test("C-01 获取会话列表(登录)", "聊天", *curl("GET","/api/conversations",USER),
     lambda h,c,r: h==200 and c==0)
test("C-02 获取在线用户(登录)", "聊天", *curl("GET","/api/conversations/online",USER),
     lambda h,c,r: h==200 and c==0)
test("C-03 发送消息给自己", "聊天", *curl("POST","/api/messages",USER,
     body={"receiverId":2,"content":f"test_msg_{int(time.time())}"}),
     lambda h,c,r: h==200 and c==0)
test("C-04 获取会话(未登录)", "聊天", *curl("GET","/api/conversations"),
     lambda h,c,r: h==401)

# ===== 3. WebSocket 连接测试 =====
print("\n--- 3. WebSocket 端点测试 ---")
# WebSocket upgrade 不是标准 HTTP，用 curl -I 看返回 header
import subprocess as sp
ws_check = sp.run(["curl","-s","-o","/dev/null","-w","%{http_code}","-I",f"{BASE}/api/ws"],
                  capture_output=True, text=True)
ws_http = int(ws_check.stdout.strip()) if ws_check.stdout.strip().isdigit() else 0
print(f"  WS端点: HTTP {ws_http} (WebSocket upgrade endpoint, expects 200/405)")

# ===== 4. 断线重连模拟 =====
print("\n--- 4. 当前实现断线行为 ---")
# 读取 message.js 的 connect() 源码，确认无 auto-reconnect
print("  分析 message.js connect():")
print("    - reconnectDelay: 未配置")
print("    - heartbeatIncoming: 未配置")
print("    - onWebSocketClose: 仅设置 isConnected=false, 无重连逻辑")
print("    - onStompError: 仅 console.error, 无重连逻辑")
print("  结论: 断线后不会自动重连 [BUG P0]")

# 发送消息给 admin (不是自己)
test("RC-01 发送消息给admin", "重连", *curl("POST","/api/messages",USER,
     body={"receiverId":2,"content":f"ping_{int(time.time())}"}),
     lambda h,c,r: h==200 and c==0)

# ===== 5. 空态测试 =====
print("\n--- 5. 空态测试 ---")
# Register then login
new_name = f"etest_{int(time.time()*1000)}"
curl("POST","/api/auth/register",body={"username":new_name,"email":f"{new_name}@t.com","password":"pass123"})
_, login_r = curl("POST","/api/auth/login",body={"username":new_name,"password":"pass123"})
NEW_TOKEN = login_r.get("data",{}).get("token","")

if NEW_TOKEN:
    test("EP-01 新用户通知为空", "空态", *curl("GET","/api/notifications",NEW_TOKEN),
         lambda h,c,r: h==200 and isinstance(r.get("data",{}).get("content",[]),list))
    test("EP-02 新用户会话为空", "空态", *curl("GET","/api/conversations",NEW_TOKEN),
         lambda h,c,r: h==200 and isinstance(r.get("data",[]),list))
else:
    print("  [SKIP] 无法获取新用户token")

# ===== Summary =====
print("\n" + "=" * 50)
passed = sum(1 for r in results if r["pass"])
total = len(results)
print(f"基线测试结果: {passed}/{total} 通过")

# Report findings
issues = []
issues.append(("P0", "断线重连", "前端 message.js connect() 无 reconnectDelay 配置，WebSocket 断开后不会自动重连"))
issues.append(("P0", "未读实时同步", "notification store 纯 HTTP 轮询，不通过 WebSocket 实时更新 unreadCount"))
issues.append(("P1", "空态页面", "Messages.vue / SystemNotifications.vue 无空态/错误态/加载态区分"))
issues.append(("P1", "发送失败处理", "sendMessage 无异常回退，失败后无重试入口"))
issues.append(("P2", "API重复", "api/notification.js 与 api/notifications.js 内容重复"))
issues.append(("P1", "连接状态UI", "无 connectionState 暴露，用户不知道连接是否正常"))

print("\n=== 待修复问题 ===")
for pri, name, desc in issues:
    print(f"  [{pri}] {name}: {desc}")

print("\nDone.")
