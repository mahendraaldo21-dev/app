"""Offline tests. Never read the store database or contact a provider."""

from concurrent.futures import ThreadPoolExecutor
import os
import sys
import secrets
from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.update(
    MONGO_URL="mongodb://127.0.0.1:27017",
    DB_NAME="test_only",
    INITIAL_ADMIN_PASSWORD=secrets.token_urlsafe(16),
    JWT_SECRET=secrets.token_urlsafe(48),
)
import server as s

PW = "DemoPassw0rd"


def key():
    return str(uuid4())


@pytest.fixture
def app(monkeypatch):
    db = AsyncMongoMockClient().loyalty_test
    monkeypatch.setattr(s, "db", db)
    monkeypatch.setattr(s, "points", s.lp.Points(db))
    monkeypatch.setattr(s, "init_storage", lambda: None)
    monkeypatch.setattr(s, "_rate_hits", {})
    original_hash = s.bcrypt.hashpw
    monkeypatch.setattr(s, "hash_password", lambda x: original_hash(x.encode(), s.bcrypt.gensalt(4)).decode())
    with TestClient(s.app) as client:

        def call(method, path, data=None, role="admin", status=200):
            auth = {"Authorization": "Bearer " + tokens[role]} if role else {}
            res = client.request(method, "/api/" + path, json=data, headers=auth)
            if status:
                assert res.status_code == status, (res.status_code, res.text[:300])
                return res.json()
            return res.status_code

        tokens = {}
        tokens["admin"] = call(
            "POST",
            "auth/login",
            {"username": "admin", "password": os.environ["INITIAL_ADMIN_PASSWORD"]},
            None,
        )["token"]
        mid = call("POST", "admin/members", {"name": "Budi S", "member_id": "budi123", "password": PW})["id"]
        tokens["member"] = call("POST", "member/login", {"member_id": "budi123", "password": PW}, None)[
            "token"
        ]
        call.mid, call.tokens, call.db = mid, tokens, db
        call.stats = lambda: call("GET", "member/me", role="member")["stats"]
        yield call


def sale(total=12000, receipt="", **kw):
    return dict(total=total, step=1000, receipt=receipt, member_username="buDi123", request_id=key(), **kw)


def order(total=400, user="budi123", **kw):
    return dict(
        total=total,
        customer_name="Example",
        items_summary="Botol",
        member_username=user,
        request_id=key(),
        **kw
    )


def gift(app, kind="pulsa", cost=10, quota=1):
    return app("POST", "admin/rewards", dict(name="Hadiah", kind=kind, cost=cost, quota=quota))


def redeem(r, target="081234567890"):
    return dict(request_id=key(), reward_id=r["id"], version=r["version"], target=target, password=PW)


def credit_fixture(app, role="member"):
    # Set up an earned balance through the same path a member uses.
    code = role.upper() + "REF"
    app("POST", "member/affiliate-code", {"code": code}, role)
    items = [product(app, 650000)]
    app("POST", "staff/sales", sale(617500, coupon_code=code, items=items))
    app("POST", "member/convert", dict(request_id=key(), amount=12, step=1000, password=PW), role)


def product(app, price, excluded=False, name="Sapu", **params):
    data = app("POST", "products", dict(name=name, stock=100, price=price, no_code_discount=excluded, **params))
    return dict(product_id=data["id"], qty=1)


def test_online_offline_and_retries(app):
    b = sale(600, "Kas-0001")
    a = app("POST", "staff/sales", b)
    assert a["balance"] == 0
    assert app("POST", "staff/sales", b) == a
    app("POST", "staff/sales", sale(600, "kas-0001"), status=409)
    app("GET", "orders/track/" + a["code"], role=None, status=404)
    o = order(receipt="WA-EXAMPLE")
    saved = app("POST", "admin/orders", o)
    assert app("POST", "admin/orders", o)["code"] == saved["code"]
    app("POST", "admin/orders", order(receipt="wa-example"), status=409)
    app("POST", "staff/sales", sale(600, saved["code"]), status=409)
    app("POST", "staff/sales", sale(600, "WA-TEST"), status=409)
    assert app.stats()["carry"] == 0
    p = "admin/orders/" + saved["id"]
    for _ in range(2):
        app("PUT", p, {"status": "Selesai"})
        assert app.stats()["balance"] == 0
    assert app.stats()["carry"] == 0
    assert "member_username" not in app("GET", "orders/track/" + saved["code"], role=None)
    app("PUT", p, {"total": 1500})
    assert app.stats()["balance"] == 0
    app("PUT", p, {"status": "Dibatalkan"})
    assert app.stats()["balance"] == 0
    app("DELETE", p, status=409)
    app("DELETE", "admin/members/" + app.mid, status=400)


def test_redeem_refund_and_version(app):
    credit_fixture(app)
    r = gift(app)
    app("POST", "member/redeem", dict(redeem(r), password="wrong"), "member", 400)
    app("POST", "member/redeem", redeem(r, "x"), "member", 400)
    payload = redeem(r)
    a = app("POST", "member/redeem", payload, "member")
    assert app("POST", "member/redeem", payload, "member") == a
    assert app.stats()["held"] == 10 and app.stats()["balance"] == 2
    app("POST", "member/redeem", redeem(r), "member", 409)
    assert next(i for i in app("GET", "admin/points")["rewards"] if i["id"] == r["id"])["remaining"] == 0
    path = "admin/redemptions/" + a["id"]
    app("PATCH", path, {"status": "Ditolak", "note": "Stok habis"})
    app("PATCH", path, {"status": "Ditolak", "note": "Stok habis"}, status=409)
    assert app.stats()["balance"] == 12
    assert next(i for i in app("GET", "admin/points")["rewards"] if i["id"] == r["id"])["remaining"] == 1
    app("PUT", "admin/rewards/" + r["id"], dict(r, cost=15))
    app("POST", "member/redeem", redeem(r), "member", 409)
    expensive = app("GET", "admin/points")["rewards"][0]
    app("POST", "member/redeem", redeem(expensive), "member", 409)
    app("PUT", "admin/rewards/" + r["id"], dict(r, active=False))
    assert not app("GET", "member/me", role="member")["rewards"]


def test_pln_fulfill_and_order_protection(app):
    # Previous-version purchase points must still be protected.
    import asyncio
    o = app("POST", "admin/orders", order(10000, status="Selesai"))
    asyncio.run(app.db.orders.update_one({"id": o["id"]}, {"$set": {"points_step": 1000}, "$unset":{"earning_mode":""}}))
    gift1 = gift(app, "pln")
    app("POST", "member/redeem", redeem(gift1, "123"), "member", 400)
    r = app("POST", "member/redeem", redeem(gift1, "11234567890"), "member")
    path = "admin/redemptions/" + r["id"]
    app("PATCH", path, {"status": "Selesai", "note": "abc"}, status=409)
    app("PATCH", path, {"status": "Diproses"})
    app("PATCH", path, {"status": "Selesai"}, status=400)
    app("PATCH", path, {"status": "Selesai", "note": "Bukti simulasi"})
    me = app("GET", "member/me", role="member")
    assert me["stats"]["balance"] == 0 and me["stats"]["spent"] == 10 and me["stats"]["held"] == 0
    assert me["redemptions"][0]["note"] == "Bukti simulasi"
    app("PATCH", path, {"status": "Ditolak", "note": "no"}, status=409)
    app("PUT", "admin/orders/" + o["id"], {"status": "Dibatalkan"}, status=409)
    app("PUT", "admin/orders/" + o["id"], {"member_username": ""}, status=409)
    assert "Bukti simulasi" not in str(app("GET", "orders/track/" + o["code"], role=None))


def test_legacy_net_balance_once(app):
    db = app.db
    import asyncio

    async def seed():
        await db.orders.insert_one(
            {
                "status": "Selesai",
                "commission_member_id": app.mid,
                "commission": 15000,
                "id": "old",
                "code": "LL-OLD",
            }
        )
        await db.member_ledger.insert_many(
            [
                {"member_id": app.mid, "amount": 5000, "kind": "payout"},
                {"member_id": app.mid, "amount": -1500, "kind": "adjustment"},
            ]
        )

    asyncio.run(seed())
    assert app.stats()["legacy_rupiah"] == 8500 and app.stats()["balance"] == 0
    path = "admin/members/" + app.mid + "/points"
    e = dict(kind="conversion", request_id=key(), amount=850, expected_rupiah=8500, note="Disepakati")
    app("POST", path, dict(e, expected_rupiah=15000), status=409)
    app("POST", path, e)
    app("POST", path, e)
    app("POST", path, dict(e, request_id=key()), status=409)
    assert app.stats()["balance"] == 850 and app.stats()["legacy_rupiah"] == 0
    app("PUT", "admin/orders/old", {"status": "Dibatalkan"}, status=409)
    app("DELETE", "admin/orders/old", status=409)
    app("POST", path, dict(kind="adjustment", request_id=key(), amount=-900, note="Uji"), status=400)
    app("POST", path, dict(kind="adjustment", request_id=key(), amount=-50, note="Uji"))
    assert app.stats()["balance"] == 800
    app("POST", "admin/members/" + app.mid + "/ledger", {}, status=404)


def test_cashier_and_account_isolation(app):
    app("PUT", "admin/points/cashier", dict(username="kios", password=PW))
    app.tokens["cashier"] = app("POST", "auth/login", dict(username="kios", password=PW), None)["token"]
    assert app("GET", "auth/me", role="cashier")["role"] == "cashier"
    assert app("GET", "staff/member?username=BUDI123", role="cashier")["username"] == "budi123"
    for role in ["cashier", "member", None]:
        for path in ["admin/members", "admin/orders", "admin/points"]:
            app("GET", path, role=role, status=401)
    app("POST", "staff/sales", sale(), role="member", status=401)
    app("POST", "staff/sales", sale(), role="cashier")
    app("PUT", "admin/points/cashier", dict(username="kios", active=False))
    app("POST", "staff/sales", sale(), role="cashier", status=401)
    app("PUT", "admin/members/" + app.mid, dict(active=False))
    app("POST", "staff/sales", sale(), status=404)
    app("GET", "member/me", role="member", status=403)


def test_referrer_is_not_the_buyer_and_conversion_rate_changes(app):
    coupon = app("POST", "admin/members", dict(name="Dian", member_id="dian", referral_code="DIAN1", password=PW))
    items = [product(app, 100000)]
    app("POST", "admin/orders", order(95000, status="Selesai", coupon_code="DIAN1", items=items))
    stats = app("GET", "admin/members/" + coupon["id"])["stats"]
    assert stats["balance"] == 0 and stats["affiliate_balance"] == 1900
    assert app.stats()["balance"] == 0 and app.stats()["affiliate_balance"] == 0
    app("PUT", "admin/points/rate", {"step": 5000})
    app("POST", "member/convert", dict(step=1000, request_id=key(),amount=1,password=PW), "member", 409)
    app("POST", "staff/sales", dict(sale(), total=-3), status=422)
    app("POST", "admin/orders", order(-1), status=422)
    app("POST", "admin/orders", order(user="unknown"), status=404)


def test_competing_redemptions(app):
    credit_fixture(app)
    r = gift(app, "barang", quota=None)
    with ThreadPoolExecutor(2) as pool:
        statuses = list(
            pool.map(lambda _: app("POST", "member/redeem", redeem(r, ""), "member", None), range(2))
        )
    assert sorted(statuses) == [200, 409]
    assert app.stats()["balance"] == 2


def test_history_limit_does_not_change_balance(app):
    import asyncio

    async def seed():
        await app.db.orders.insert_many(
            [
                dict(
                    id=str(i),
                    code=str(i),
                    created_at=str(i),
                    status="Selesai",
                    points_step=1000,
                    total=1000,
                    member_pk=app.mid,
                    channel="offline",
                )
                for i in range(1002)
            ]
        )

    asyncio.run(seed())
    d = app("GET", "member/me", role="member")
    assert d["stats"]["balance"] == 1002 and len(d["orders"]) == 200


def test_example_templates_stay_private_until_enabled(app):
    templates = app("GET", "admin/points")["rewards"]
    assert len(templates) == 2 and all(not t["active"] for t in templates)
    assert app("GET", "member/me", role="member")["rewards"] == []
    tpl = templates[0]
    app("PUT", "admin/rewards/" + tpl["id"], dict(tpl, active=True, cost=25))
    import asyncio

    asyncio.run(s.points.init())
    shown = app("GET", "member/me", role="member")["rewards"]
    assert len(shown) == 1 and shown[0]["cost"] == 25


def test_search_and_inactive_user(app):
    app("POST", "staff/sales", sale(1200, "KAS-2026-31"))
    assert len(app("GET", "admin/orders?q=kas-2026-31")) == 1
    assert len(app("GET", "admin/orders?q=unknown")) == 0
    assert len(app("GET", "admin/members?q=BuDi")) == 1
    assert len(app("GET", "admin/members?q=unknown")) == 0
    app("PUT", "admin/members/" + app.mid, {"new_password": "demo-Password2"})
    app("GET", "member/me", role="member", status=401)


def test_quota_across_members_and_rejection(app):
    credit_fixture(app)
    app("POST", "admin/members", dict(name="Dian", member_id="dian", password=PW))
    app.tokens["dian"] = app("POST", "member/login", {"member_id": "dian", "password": PW}, None)["token"]
    credit_fixture(app, "dian")
    r = gift(app, "barang", quota=1)
    a = app("POST", "member/redeem", redeem(r, ""), "member")
    app("POST", "member/redeem", redeem(r, ""), "dian", 409)
    assert not app("GET", "member/me", role="dian")["redemptions"]
    app("PATCH", "admin/redemptions/" + a["id"], {"status": "Ditolak", "note": "Uji retur"})
    app("POST", "member/redeem", redeem(r, ""), "dian")
    assert app.stats()["balance"] == 12 and app("GET", "member/me", role="dian")["stats"]["balance"] == 2


def test_product_flag_and_original_prices(app):
    row = product(app, 30000, name="Beras", original_price=35000)
    path = "products/" + row["product_id"]
    assert not app("GET", path, role=None)["no_code_discount"]
    edited = dict(name="Beras", price=30000, original_price=35000, no_code_discount=True)
    app("PUT", path, edited)
    outdated = edited.copy()
    outdated.pop("no_code_discount")
    app("PUT", path, outdated)
    for item in [app("GET", path, role=None), app("GET", "products", role=None)[0], app("GET", "admin/products")[0]]:
        assert item["no_code_discount"] and item["original_price"] == 35000
    app("PUT", path, dict(edited, no_code_discount=False))
    assert not app("GET", path)["no_code_discount"]


def test_mixed_baskets_whatsapp_and_caps(app):
    app("POST", "member/affiliate-code", {"code":"budi"}, "member")
    app("POST", "coupons", dict(code="HEMAT", discount_percent=90, max_discount=10000))
    a = product(app, 140000, True, "Sembako", original_price=180000)
    b = product(app, 100000, False, "Panci", original_price=125000)
    for eligible, store, affiliate in [(100000,10000,5000),(200000,10000,10000),(300000,10000,15000)]:
        items = [a,dict(b,qty=eligible//100000)]
        for code, expected in [("HEMAT",store),("BUDI",affiliate)]:
            q = app("POST", "discounts/validate", dict(code=code,items=items), None)
            assert q["discount"] == expected and q["total"] == eligible + 140000 - expected
            assert q["eligible_subtotal"] == eligible and q["excluded_subtotal"] == 140000
            assert q["commission"] == (0 if code=="HEMAT" else (eligible-expected)*2//100)
            assert "member_id" not in str(q)
    for code in ["BUDI","HEMAT"]:
        app("POST", "discounts/validate", dict(code=code,items=[a]), None, 400)
    q = app("POST", "checkout/prepare", dict(code="",items=[a],reference="WA-EEA1222211112222"),None)
    assert q["total"] == 140000 and q["commission"] == q["discount"] == 0
    ref="WA-F0123456789ABCDE"
    req = dict(code="BUDI",items=[a,b],reference=ref)
    q = app("POST","checkout/prepare",req,None)
    assert q["total"] == 235000 and q["commission"] == 1900
    assert app("GET","admin/checkout/"+ref)==q
    app("GET","admin/checkout/"+ref,role="member",status=401)
    assert app.stats()["affiliate_balance"] == app.stats()["affiliate_pending"] == 0
    data = order(235000, receipt=ref,coupon_code="BUDI")
    app("POST","admin/orders",dict(data,total=223250),status=409)
    app("POST","admin/orders",dict(data,coupon_code="HEMAT"),status=409)
    o = app("POST","admin/orders",data)
    assert o["pricing"]==q and app.stats()["affiliate_pending"]==1900
    assert app.stats()["affiliate_balance"]==0
    path="admin/orders/"+o["id"]
    for _ in range(2):
        app("PUT",path,dict(status="Selesai"))
    assert app.stats()["affiliate_balance"]==1900 and app.stats()["balance"] == 0
    app("PUT",path,dict(coupon_code="HEMAT"),status=409)
    app("PUT",path,dict(total=500000),status=409)
    app("DELETE",path,status=409)
    app("POST","admin/orders",dict(data, request_id=key()),status=409)
    app("PUT",path,dict(status="Dibatalkan"))
    assert app.stats()["affiliate_balance"]==0 and app.stats()["affiliate_pending"]==0


def test_one_code_no_forged_bases_or_commissions(app):
    app("POST", "coupons", dict(code="TOKO", discount_percent=90, max_discount=10000, usage_limit=1))
    app("POST","member/affiliate-code",dict(code="TOKO"),"member",409)
    app("POST","member/affiliate-code",dict(code="ALDO"),"member")
    app("POST","member/affiliate-code",dict(code="ALDO2"),"member",409)
    app("POST","coupons",dict(code="ALDO",discount_percent=10),status=400)
    it=product(app,20000)
    app("POST","discounts/validate",dict(code="TOKO",subtotal=900000),None,422)
    app("POST","discounts/validate",dict(code="TOKO",items=[dict(it,price=5)]),None,422)
    app("POST","discounts/validate",dict(code="TOKO",items=[it],affiliate_code="ALDO"),None,422)
    app("POST","admin/orders",order(10000,coupon_code="TOKO",affiliate_code="ALDO", items=[it]), status=422)
    app("POST","admin/orders",order(10000,coupon_code="ALDO"),status=400)
    app("POST","staff/sales",sale(10000,coupon_code="TOKO",items=[it],commission=8000),status=422)
    app("POST","staff/sales",sale(10000,coupon_code="TOKO",items=[it]))
    app("POST","staff/sales",sale(10000,coupon_code="TOKO",items=[it]),status=400)
    assert app.stats()["affiliate_balance"] == app.stats()["balance"] == 0
    app("PUT","admin/members/"+app.mid,dict(active=False))
    app("POST","discounts/validate",dict(code="ALDO",items=[it]),None,400)


def test_variants_and_minimum(app):
    app("POST","coupons",dict(code="PROMO",discount_percent=90,max_discount=10000,min_purchase=5000))
    v=product(app,1000,True,variants=[dict(name="A",price=8000,original_price=9000)])
    it=product(app,4000)
    app("POST","discounts/validate",dict(code="PROMO",items=[it,dict(v,variant_name="A")]),None,400)
    app("POST","discounts/validate",dict(code="PROMO",items=[v]),None,409)
    q=app("POST","discounts/validate",dict(code="PROMO",items=[dict(it,qty=2),dict(v,variant_name="A")]),None)
    assert q["discount"]==7200 and q["total"]==8800
    app("POST","discounts/validate",dict(code="PROMO",items=[dict(it,qty=0)]),None,422)


def test_conversion_partial_return_and_self_use(app):
    app("POST","member/affiliate-code",dict(code="BUDI"),"member")
    a=product(app,50000,True)
    b=product(app,100000)
    sale1=sale(525000,items=[a,dict(b,qty=5)], coupon_code="BUDI")
    record=app("POST","staff/sales",sale1)
    assert app("POST","staff/sales",sale1)==record
    assert app.stats()["affiliate_balance"]==9500
    req=dict(amount=8,step=1000,request_id=key(),password=PW)
    app("POST","member/convert",dict(req,amount=10),"member",409)
    app("POST","member/convert",dict(req,password="wrong"),"member",400)
    app("POST","member/convert",dict(req,amount=1.5),"member",422)
    app("POST","member/convert",req,"member")
    app("POST","member/convert",req,"member")
    assert app.stats()["balance"]==8 and app.stats()["affiliate_balance"]==1500
    r=gift(app,cost=8)
    app("POST","member/redeem",redeem(r),"member")
    assert app.stats()["held"]==8 and app.stats()["balance"]==0
    o=app("GET","admin/orders")[0]
    path="admin/orders/"+o["id"]
    app("PUT","products/"+b["product_id"],dict(name="Sapu",price=200000,no_code_discount=True))
    q=app("POST",path+"/return-quote",dict(items=[dict(b,qty=5)]))
    assert q["total"] == 475000 and q["commission"]==9500
    app("PUT",path,dict(items=[dict(b,qty=5)]))
    assert app.stats()["affiliate_balance"]==1500
    app("PUT",path,dict(items=[dict(b,qty=6)]),status=400)
    app("PUT",path,dict(items=[dict(b,qty=4)]))
    assert app.stats()["affiliate_balance"]==-400
    app("POST","member/convert",dict(req,request_id=key(),amount=1),"member",409)


def test_competing_conversions(app):
    app("POST","member/affiliate-code",dict(code="ABC"),"member")
    app("POST","staff/sales",sale(95000,items=[product(app,100000)],coupon_code="ABC"))
    with ThreadPoolExecutor(2) as pool:
        result=list(pool.map(lambda _: app("POST","member/convert",
            dict(request_id=key(),amount=1,step=1000,password=PW),"member",None),range(2)))
    assert sorted(result)==[200,409]
    assert app.stats()["affiliate_balance"]==900 and app.stats()["balance"]==1


def test_offline_no_catalogue_immediate_credit_and_negative_balance(app):
    app("POST", "member/affiliate-code", {"code": "BUDI"}, "member")
    route = "admin/offline-affiliate"
    form = dict(request_id=key(), receipt="trx-20261226-0001", coupon_code="budi",
                subtotal=600000, excluded_subtotal=100000, total=575000)
    preview = app("POST",route+"/check",form)
    assert preview["owner"] == "budi123" and preview["pricing"]["commission"] == 9500
    assert app.stats()["affiliate_balance"] == 0
    first = app("POST", route, form)
    app("POST",route+"/check",form,status=409)
    assert first["status"] == "Selesai" and first["pricing"]["commission"] == 9500
    assert first["purchase_ref"] == form["receipt"].upper()
    assert app("POST", route, form)["id"] == first["id"]
    app("POST", route, dict(form, request_id=key()), status=409)
    app("POST", route, dict(form, subtotal=600001), status=409)
    app("POST", "staff/sales", sale(1, form["receipt"]), status=409)
    assert app.stats()["affiliate_balance"] == 9500
    app("POST", "member/convert", dict(step=1000, request_id=key(), amount=9, password=PW), "member")
    gift1 = gift(app, cost=8, quota=2)
    request = app("POST", "member/redeem", redeem(gift1), "member")
    app("PATCH","admin/redemptions/"+request["id"],dict(status="Diproses"))
    app("PATCH","admin/redemptions/"+request["id"],dict(status="Selesai",note="Uji pulsa"))
    assert app.stats()["spent"] == 8
    path = route + "/" + first["id"] + "/return"
    data = dict(revision=0, subtotal=500000, excluded_subtotal=0, reason="Kembali barang tanpa diskon")
    result = app("POST", path, data)
    assert result["total"] == 475000 and app.stats()["affiliate_balance"] == 500
    app("POST", path, data, status=409)
    app("POST", path, dict(data, revision=1, subtotal=250000, excluded_subtotal=1), status=400)
    result = app("POST", path, dict(data, revision=1, subtotal=200000))
    assert result["pricing"]["commission"] == 3800
    assert result["offline_returns"][-1]["refund"] == 285000
    assert app.stats()["affiliate_balance"] == -5200
    assert app("GET","member/me",role="member")["affiliate"][0]["reversed"] == 5700
    app("POST","member/redeem",redeem(gift(app, cost=1)), "member",409)
    result = app("POST", path, dict(data, revision=2, subtotal=0))
    assert result["status"] == "Dibatalkan" and app.stats()["affiliate_balance"] == -9000
    assert result["offline_initial"]["total"] == 575000
    app("POST", path, dict(data, revision=3, subtotal=0), status=409)
    app("POST", route, dict(form, request_id=key(), receipt="T2"))
    assert app.stats()["affiliate_balance"] == 500


def test_offline_receipt_guards_and_rounding(app):
    app("POST", "member/affiliate-code", {"code":"BUDI"}, "member")
    app("POST", "coupons", dict(code="TOKO", discount_percent=10))
    route = "admin/offline-affiliate"
    sale = dict(request_id=key(), receipt="ABC", member_username="budi123", coupon_code="BUDI",
                subtotal=100019, excluded_subtotal=0, total=95019)
    for bad in (dict(receipt="   "), dict(coupon_code="TOKO"), dict(excluded_subtotal=100020),
                dict(excluded_subtotal=100019), dict(receipt="@@@")):
        app("POST",route,dict(sale, **bad),status=400)
    for bad in (dict(total=95018),dict(receipt="WA-A"),dict(receipt="LL-B")):
        app("POST",route,dict(sale, **bad),status=409)
    app("POST",route,dict(sale,commission=50000),status=422)
    app("POST",route,dict(sale,coupon_code="XXXX"),status=404)
    app("POST",route,dict(sale,member_username="wrong"),status=404)
    for role in ("member", None):
        assert app("POST",route,sale,role,None) in (401,403)
    doc=app("POST",route,sale)
    assert doc["pricing"]["commission"] == 1900 and doc["pricing"]["discount"] == 5000
    app("PUT","admin/orders/"+doc["id"],dict(status="Dibatalkan"),status=409)
    app("DELETE","admin/orders/"+doc["id"],status=409)
    path=route+"/"+doc["id"]+"/return"
    correction=dict(revision=0,subtotal=0,excluded_subtotal=0,reason="Batal")
    assert app("POST",path,correction,"member",None) in (401,403)
    assert app("POST",path,correction)["pricing"]["commission"] == 0
    assert app.stats()["affiliate_balance"] == 0


def test_admin_shortcut_and_stale_draft(app):
    prod=product(app,100000,original_price=130000)
    path="products/"+prod["product_id"]
    app("POST","member/affiliate-code",dict(code="AFF1"),"member")
    draft = dict(code="AFF1",items=[prod],reference="WA-1111111188888888")
    q = app("POST","checkout/prepare",draft,None)
    assert q["discount"] == 5000
    mark = dict(no_code_discount=True)
    app("PATCH",path+"/code-eligibility",mark,role="member",status=401)
    app("PATCH",path+"/code-eligibility",dict(mark,price=2),status=422)
    app("PATCH",path+"/code-eligibility",mark)
    p=app("GET",path,role=None)
    assert p["no_code_discount"] and p["price"]==100000 and p["original_price"]==130000
    app("POST","admin/orders",order(95000,receipt=draft["reference"],coupon_code="AFF1"),status=400)
    app("POST","staff/sales",sale(95000,coupon_code="AFF1",items=[prod]),status=400)
    app("PATCH",path+"/code-eligibility",dict(no_code_discount=False))
    assert app("POST","checkout/prepare",draft,None)==q


def test_legacy_affiliate_no_ceiling_and_general_campaign_unchanged(app):
    import asyncio
    app("POST","member/affiliate-code",dict(code="RANI"),"member")
    asyncio.run(app.db.coupons.update_one({"code":"RANI"},{"$set":{"discount_percent":3,"max_discount":1500}}))
    app("POST","coupons",dict(code="TOKO90",discount_percent=90,max_discount=10000))
    pro=product(app,500000)
    q=app("POST","discounts/validate",dict(code="RANI",items=[pro]),None)
    assert q["discount"]==25000 and q["commission"]==9500
    assert q["max_discount"]==0
    coupons=app("GET","coupons")
    assert len(coupons)==1 and coupons[0]["code"]=="TOKO90" and coupons[0]["max_discount"]==10000
    app("POST","admin/orders",order(490000,status="Selesai",coupon_code="TOKO90", items=[pro]))
    assert app.stats()["balance"] == app.stats()["affiliate_balance"] == 0
