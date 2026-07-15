# TrueUsed 测试用例清单

> 基于 `docs/api.md` 接口口径，覆盖所有公开接口和需认证接口。
> 实际验证中确认收货端点为 `/api/orders/{id}/confirm-delivery`（文档中为 `/confirm`）、管理后台有 `/api/admin/users`。

## 1. 认证模块 (Auth)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| AUTH-001 | 认证 | `POST /api/auth/register` | 无 | 发送 `{"username":"newuser","email":"new@test.com","password":"123456"}` | `code=0`，返回用户信息含 `ROLE_USER` | P0 |
| AUTH-002 | 认证 | `POST /api/auth/register` | 已存在用户 `admin` | 用相同 `username:"admin"` 注册 | `code≠0`，提示"用户名已存在" | P1 |
| AUTH-003 | 认证 | `POST /api/auth/register` | 无 | 缺少 `email` 字段 | `code≠0`, HTTP 400 | P1 |
| AUTH-004 | 认证 | `POST /api/auth/register` | 无 | 密码长度不足（如 `"12"`) | `code≠0`, 校验失败 | P2 |
| AUTH-005 | 认证 | `POST /api/auth/login` | 已注册用户 `testuser/123456` | 发送正确凭证 | `code=0`，返回 `token`+`roles`，含 `ROLE_USER` | P0 |
| AUTH-006 | 认证 | `POST /api/auth/login` | 无 | 发送错误密码 | `code=401`，"用户名或密码错误" | P1 |
| AUTH-007 | 认证 | `POST /api/auth/login` | 无 | 发送不存在的用户名 | `code=401`，"用户名或密码错误" | P1 |
| AUTH-008 | 认证 | `POST /api/auth/login` | 无 | 请求体为空 `{}` | `code=401` 或 400 | P2 |
| AUTH-009 | 认证 | `POST /api/auth/refresh` | 已登录，Cookie 含 refresh token | 调用 refresh | `code=0`，返回新 access token | P1 |
| AUTH-010 | 认证 | `POST /api/auth/refresh` | 无 Cookie 或 Cookie 过期 | 调用 refresh | `code=401` | P1 |
| AUTH-011 | 认证 | `POST /api/auth/logout` | 已登录，携带有效 token | 调用 logout | `code=0`，token 被撤销 | P1 |
| AUTH-012 | 认证 | `POST /api/auth/logout` | 无 token | 调用 logout | `code=0`（幂等） | P2 |
| AUTH-013 | 认证 | `POST /api/auth/logout` | 已登出用户的旧 token | 用旧 token 访问 `/api/products/my` | `code=401`，token 已失效 | P1 |

## 2. 商品与分类 (Product & Category)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| PROD-001 | 商品 | `GET /api/categories` | 无 | 直接请求 | `code=0`，返回分类树（含父子层级） | P0 |
| PROD-002 | 商品 | `GET /api/products` | 无 | 直接请求 | `code=0`，分页返回上架商品列表 | P0 |
| PROD-003 | 商品 | `GET /api/products?keyword=iPhone&categoryId=1` | 有商品数据 | 带搜索条件请求 | `code=0`，返回匹配商品的过滤结果 | P1 |
| PROD-004 | 商品 | `GET /api/products?page=0&size=5` | 有多个商品 | 分页请求 | `code=0`，`numberOfElements≤5` | P2 |
| PROD-005 | 商品 | `GET /api/products/{id}` | 商品 ID=1 存在且上架 | 请求详情 | `code=0`，返回含卖家、分类、图片的完整信息 | P0 |
| PROD-006 | 商品 | `GET /api/products/{id}` | 商品 ID=99999 不存在 | 请求详情 | `code=404` | P1 |
| PROD-007 | 商品 | `POST /api/products` | 已登录，token 有效 | 发送完整字段：title, description, price, categoryId, condition | `code=0`，返回商品详情，status=`ON_SALE` | P0 |
| PROD-008 | 商品 | `POST /api/products` | 未登录 | 无 token 请求 | `code=401` | P1 |
| PROD-009 | 商品 | `POST /api/products` | 已登录 | 缺少必填字段 `title` | `code=400` 或 `code≠0` | P1 |
| PROD-010 | 商品 | `POST /api/products` | 已登录 | `condition` 填非法值如 `"USED"` | `code=500`（枚举非法） | P2 |
| PROD-011 | 商品 | `POST /api/products` | 已登录 | `price` 填负数 `-100` | `code≠0`，校验失败 | P2 |
| PROD-012 | 商品 | `GET /api/products/my` | 已登录，用户有发布过商品 | 请求我的商品 | `code=0`，只返回当前用户的商品 | P0 |
| PROD-013 | 商品 | `GET /api/products/my` | 未登录 | 无 token 请求 | `code=401` | P1 |
| PROD-014 | 商品 | `PUT /api/products/{id}` | 已登录，是该商品卖家 | 修改 `title` 为"二手iPhone 13 Pro" | `code=0`，title 更新成功 | P0 |
| PROD-015 | 商品 | `PUT /api/products/{id}` | 已登录，非卖家（另一个用户） | 修改他人商品 | `code=403` | P1 |
| PROD-016 | 商品 | `DELETE /api/products/{id}` | 已登录，是该商品卖家 | 删除自己商品 | `code=0`，商品删除 | P1 |
| PROD-017 | 商品 | `DELETE /api/products/{id}` | 已登录，非卖家 | 删除他人商品 | `code=403` | P1 |
| PROD-018 | 商品 | `PUT /api/products/{id}/publish` | 已登录，卖家，商品已隐藏 | 上架商品 | `code=0`，status→`ON_SALE` | P1 |
| PROD-019 | 商品 | `PUT /api/products/{id}/hide` | 已登录，卖家，商品在售 | 隐藏商品 | `code=0`，status→`HIDDEN` | P1 |
| PROD-020 | 商品 | `PUT /api/products/{id}/polish` | 已登录，卖家，商品在售 | 擦亮商品 | `code=0`，更新 `updatedAt` 时间戳 | P2 |
| PROD-021 | 商品 | `PUT /api/products/{id}/polish` | 已登录，非卖家 | 擦亮他人商品 | `code=403` | P2 |
| PROD-022 | 商品 | `PUT /api/products/{id}/publish` | 未登录 | 无 token 请求 | `code=401` | P1 |

## 3. 订单模块 (Order)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| ORD-001 | 订单 | `POST /api/orders` | 已登录买家，有商品、有地址 | 发送 `{"productId":1,"addressId":1}` | `code=0`，返回订单 status=`PENDING_PAYMENT` | P0 |
| ORD-002 | 订单 | `POST /api/orders` | 已登录，无收货地址 | 发送 `{"productId":1}` 不传 addressId | `code≠0`，提示地址必填 | P1 |
| ORD-003 | 订单 | `POST /api/orders` | 未登录 | 无 token 请求 | `code=401` | P1 |
| ORD-004 | 订单 | `POST /api/orders` | 已登录卖家，购买自己的商品 | 买家=卖家下单 | `code≠0`，提示不能购买自己商品 | P1 |
| ORD-005 | 订单 | `GET /api/orders` | 已登录，有历史订单 | 请求订单列表 | `code=0`，分页返回当前用户订单 | P0 |
| ORD-006 | 订单 | `GET /api/orders` | 未登录 | 无 token 请求 | `code=401` | P1 |
| ORD-007 | 订单 | `GET /api/orders/{id}` | 已登录买家，订单存在 | 查看订单详情 | `code=0`，含商品、地址、物流信息 | P0 |
| ORD-008 | 订单 | `GET /api/orders/{id}` | 已登录，非买家也非卖家 | 查看他人订单 | `code=403` | P1 |
| ORD-009 | 订单 | `PUT /api/orders/{id}/pay` | 已登录买家，订单 PENDING_PAYMENT | 直接支付 | `code=0`，status→`PAID` | P0 |
| ORD-010 | 订单 | `PUT /api/orders/{id}/pay` | 已登录，非买家本人 | 替他人支付 | `code=403` | P1 |
| ORD-011 | 订单 | `PUT /api/orders/{id}/pay-wallet` | 已登录买家，已设支付密码，余额≥订单金额 | 发送 `{"password":"123456"}` | `code=0`，status→`PAID`，余额扣减 | P0 |
| ORD-012 | 订单 | `PUT /api/orders/{id}/pay-wallet` | 买家钱包余额不足 | 支付金额 > 余额 | `code≠0`，提示余额不足 | P1 |
| ORD-013 | 订单 | `PUT /api/orders/{id}/pay-wallet` | 买家未设支付密码 | 发送 `{"password":"123456"}` | `code≠0`，提示先设置密码 | P1 |
| ORD-014 | 订单 | `PUT /api/orders/{id}/pay-wallet` | 支付密码错误 | 发送 `{"password":"wrongpass"}` | `code≠0`，提示密码错误 | P1 |
| ORD-015 | 订单 | `PUT /api/orders/{id}/ship` | 已登录卖家，订单已支付 | 发送快递信息 | `code=0`，status→`SHIPPED`，含物流单号 | P0 |
| ORD-016 | 订单 | `PUT /api/orders/{id}/ship` | 已登录，非卖家本人 | 发货他人订单 | `code=403` | P1 |
| ORD-017 | 订单 | `PUT /api/orders/{id}/ship` | 订单状态非 PAID（如 PENDING_PAYMENT） | 未支付就发货 | `code=409`，状态不允许 | P1 |
| ORD-018 | 订单 | `PUT /api/orders/{id}/confirm-delivery` | 已登录买家，订单已发货，物流≥DELIVERING | 确认收货 | `code=0`，status→`COMPLETED`，资金转给卖家 | P0 |
| ORD-019 | 订单 | `PUT /api/orders/{id}/confirm-delivery` | 物流状态为 PENDING/IN_TRANSIT | 提前确认收货 | `code=409`，"Package is not ready" | P1 |
| ORD-020 | 订单 | `PUT /api/orders/{id}/confirm-delivery` | 已登录，非买家本人 | 他人确认收货 | `code=403` | P1 |

## 4. 钱包模块 (Wallet)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| WAL-001 | 钱包 | `GET /api/wallet` | 已登录 | 请求钱包信息 | `code=0`，返回 balance, frozenAmount, hasPayPassword | P0 |
| WAL-002 | 钱包 | `GET /api/wallet` | 未登录 | 无 token 请求 | `code=401` | P1 |
| WAL-003 | 钱包 | `POST /api/wallet/set-password` | 已登录，未设过密码 | 发送 `{"password":"123456"}` | `code=0`，hasPayPassword→true | P0 |
| WAL-004 | 钱包 | `POST /api/wallet/set-password` | 已登录，已设过密码 | 重复设置密码 | `code≠0`，提示已设置 | P2 |
| WAL-005 | 钱包 | `POST /api/wallet/set-password` | 已登录 | 密码为空 `{"password":""}` | `code≠0`，校验失败 | P2 |
| WAL-006 | 钱包 | `POST /api/wallet/top-up` | 已登录 | 发送 `{"amount":5000}` | `code=0`，余额增加 5000 | P0 |
| WAL-007 | 钱包 | `POST /api/wallet/top-up` | 未登录 | 无 token 请求 | `code=401` | P1 |
| WAL-008 | 钱包 | `POST /api/wallet/top-up` | 已登录 | `amount` 填负数 `-100` | `code≠0`，校验失败 | P2 |
| WAL-009 | 钱包 | `POST /api/wallet/withdraw` | 已登录，已设密码，余额充足 | 发送 `{"amount":1000,"password":"123456"}` | `code=0`，余额减少 1000 | P1 |
| WAL-010 | 钱包 | `POST /api/wallet/withdraw` | 余额不足 | 提现金额 > 余额 | `code≠0`，提示余额不足 | P1 |
| WAL-011 | 钱包 | `POST /api/wallet/withdraw` | 密码错误 | 发送错误 `password` | `code≠0`，提示密码错误 | P1 |
| WAL-012 | 钱包 | `GET /api/wallet/transactions` | 已登录，有交易流水 | 请求交易记录 | `code=0`，分页返回流水列表 | P1 |
| WAL-013 | 钱包 | `GET /api/wallet/transactions` | 未登录 | 无 token 请求 | `code=401` | P1 |

## 5. 售后退款模块 (Refund)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| RFD-001 | 退款 | `POST /api/refunds` | 已登录买家，订单已支付 | 发起退款申请 | `code=0`，创建退款记录 | P1 |
| RFD-002 | 退款 | `POST /api/refunds` | 未登录 | 无 token 请求 | `code=401` | P1 |
| RFD-003 | 退款 | `POST /api/refunds` | 非该订单买家 | 替他人发起退款 | `code=403` | P1 |
| RFD-004 | 退款 | `POST /api/refunds` | 订单状态为 PENDING_PAYMENT（未支付） | 对未支付订单退款 | `code≠0`，状态不允许 | P2 |
| RFD-005 | 退款 | `GET /api/refunds/{id}` | 已登录买家或卖家 | 查看退款详情 | `code=0`，返回退款状态 | P1 |
| RFD-006 | 退款 | `GET /api/refunds/{id}` | 已登录，非买家也非卖家 | 查看他人退款 | `code=403` | P2 |
| RFD-007 | 退款 | `PUT /api/refunds/{id}/approve` | 已登录卖家，退款待处理 | 同意退款 | `code=0`，退款状态→`APPROVED`，资金退回买家 | P1 |
| RFD-008 | 退款 | `PUT /api/refunds/{id}/approve` | 已登录，非卖家本人 | 他人审批退款 | `code=403` | P1 |
| RFD-009 | 退款 | `PUT /api/refunds/{id}/reject` | 已登录卖家，退款待处理 | 拒绝退款 | `code=0`，退款状态→`REJECTED` | P1 |
| RFD-010 | 退款 | `PUT /api/refunds/{id}/complete-return` | 已登录卖家，退款已同意 | mock 完成退货 | `code=0`，退款完成 | P2 |

## 6. 验货与物流模块 (Inspection & Shipping)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| INS-001 | 验货 | `GET /api/inspections` | 已登录 | 请求验货报告列表 | `code=0`，返回报告列表 | P2 |
| INS-002 | 验货 | `GET /api/inspections` | 未登录 | 无 token 请求 | `code=401` | P2 |
| INS-003 | 验货 | `GET /api/inspections/{id}` | 已登录，报告存在 | 查看报告详情 | `code=0`，含检测项结果 | P2 |
| INS-004 | 验货 | `GET /api/inspections/{id}` | 报告 ID 不存在 | 访问不存在的报告 | `code=404` | P2 |
| INS-005 | 物流 | `GET /api/orders/{id}/shipping` | 已登录，订单已发货 | 查看物流轨迹 | `code=0`，含 trackingEvents 数组 | P1 |
| INS-006 | 物流 | `GET /api/orders/{id}/shipping` | 已登录，订单未发货 | 查看物流 | `code≠0` 或返回空物流 | P2 |
| INS-007 | 物流 | `GET /api/orders/{id}/shipping` | 已登录，非买家也非卖家 | 查看他人物流 | `code=403` | P2 |

## 7. 管理后台模块 (Admin)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| ADM-001 | 管理 | `GET /api/admin/users` | 已登录管理员（ROLE_ADMIN） | 请求用户列表 | `code=0`，返回所有用户信息 | P1 |
| ADM-002 | 管理 | `GET /api/admin/users` | 已登录普通用户（ROLE_USER） | 普通用户访问 | `code=403` | P1 |
| ADM-003 | 管理 | `GET /api/admin/users` | 未登录 | 无 token 请求 | `code=401` | P1 |
| ADM-004 | 管理 | `POST /api/admin/wallet/*` | 已登录管理员 | 管理员修改用户钱包 | `code=0` | P2 |
| ADM-005 | 管理 | `POST /api/admin/wallet/*` | 已登录普通用户 | 普通用户访问管理员接口 | `code=403` | P2 |

## 8. 文件上传模块 (Upload)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| UPL-001 | 文件 | `POST /api/cloudinary/upload` | 已登录 | 上传合法图片（jpg, <10MB） | `code=0`，返回图片 URL | P1 |
| UPL-002 | 文件 | `POST /api/cloudinary/upload` | 未登录 | 无 token 上传 | `code=401` | P1 |
| UPL-003 | 文件 | `POST /api/cloudinary/upload` | 已登录 | 上传超大文件（>10MB） | `code≠0`，拒绝 | P2 |
| UPL-004 | 文件 | `POST /api/cloudinary/upload` | 已登录 | 上传非图片文件（如 .exe） | `code≠0`，类型不允许 | P2 |

## 9. 支付宝回调模块 (Alipay)

| 用例编号 | 模块 | 接口路径 | 前置条件 | 测试步骤 | 预期结果 | 优先级 |
|----------|------|----------|----------|----------|----------|--------|
| ALI-001 | 支付 | `POST /api/alipay/notify` | mock 环境，有效签名 | 发送合法回调 | `code=0`，订单状态更新 | P2 |
| ALI-002 | 支付 | `POST /api/alipay/notify` | 无签名或签名非法 | 发送非法回调 | `code≠0`，校验失败 | P2 |

---

## 10. 端到端场景用例 (E2E Scenario)

### E2E-001：核心交易链路 — 商品发布→下单→钱包支付→发货→确认收货

| 步骤 | 操作 | 执行者 | 接口 | 关键参数 | 预期 `code=0` | 状态流转 |
|------|------|--------|------|----------|---------------|----------|
| 1 | 注册买家 | — | `POST /api/auth/register` | username=buyer1, password=123456 | ✅ | — |
| 2 | 注册卖家 | — | `POST /api/auth/register` | username=seller1, password=123456 | ✅ | — |
| 3 | 赋予卖家角色 | 管理员 | SQL: `INSERT INTO user_roles` | role_id=2 (ROLE_ADMIN 或仅 ROLE_USER) | ✅ | — |
| 4 | 卖家登录 | seller1 | `POST /api/auth/login` | username=seller1 | ✅ token | — |
| 5 | 买家登录 | buyer1 | `POST /api/auth/login` | username=buyer1 | ✅ token | — |
| 6 | 买家设置支付密码 | buyer1 | `POST /api/wallet/set-password` | password=123456 | ✅ | — |
| 7 | 买家充值 | buyer1 | `POST /api/wallet/top-up` | amount=5000 | ✅ | 余额 5000 |
| 8 | 买家创建地址 | buyer1 | `POST /api/addresses` | 完整地址信息 | ✅ | addressId=1 |
| 9 | 卖家发布商品 | seller1 | `POST /api/products` | title="测试商品", price=2999, condition=GOOD | ✅ | productId=1, ON_SALE |
| 10 | 买家下单 | buyer1 | `POST /api/orders` | productId=1, addressId=1 | ✅ | orderId=1, PENDING_PAYMENT |
| 11 | 买家钱包支付 | buyer1 | `PUT /api/orders/1/pay-wallet` | password=123456 | ✅ | PAID，买家余额 2001 |
| 12 | 卖家发货 | seller1 | `PUT /api/orders/1/ship` | expressCompany="顺丰速运" | ✅ | SHIPPED |
| 13 | 等待物流推进 | — | `GET /api/orders/1/shipping` | 等待 ≥60s | ✅ | shippingStatus→DELIVERING |
| 14 | 买家确认收货 | buyer1 | `PUT /api/orders/1/confirm-delivery` | — | ✅ | COMPLETED，卖家余额 2999 |
| 15 | 验证资金 | — | `GET /api/wallet` ×2 | 买卖家分别查 | ✅ | 买家 2001 / 卖家 2999 |

**断言清单：**
- 步骤 6-8 准备就绪
- 步骤 10 订单创建后 `status = PENDING_PAYMENT`
- 步骤 11 支付后 `status = PAID`，买家余额扣减
- 步骤 12 发货后 `status = SHIPPED`，含 trackingNumber
- 步骤 14 完成后 `status = COMPLETED`
- 步骤 15 卖家余额 = 2999（平台已到账）

**边界覆盖：**
- 买自己商品应失败（ORD-004）
- 支付密码错误应失败（WAL-011）
- 物流未到 DELIVERING 确认收货应失败（ORD-019）
- 非买家确认收货应拒绝（ORD-020）

## 11. 优先级统计

| 优先级 | 含义 | 数量 |
|--------|------|------|
| **P0** | 核心交易链路，阻塞即不可上线 | 18 |
| **P1** | 常用功能，影响用户体验 | 30 |
| **P2** | 辅助功能、边界场景 | 17 |
| **E2E** | 端到端场景 | 1 |

> 总计：**66 条测试用例**（含 1 条 E2E 场景用例，覆盖 15 个步骤）
