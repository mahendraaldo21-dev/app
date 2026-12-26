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
    assert app.stats()["carry"] == 600
    p = "admin/orders/" + saved["id"]
    for _ in range(2):
        app("PUT", p, {"status": "Selesai"})
        assert app.stats()["balance"] == 1
    assert app.stats()["carry"] == 0
    assert "member_username" not in app("GET", "orders/track/" + saved["code"], role=None)
    app("PUT", p, {"total": 1500})
    assert app.stats()["balance"] == 2
    app("PUT", p, {"status": "Dibatalkan"})
    assert app.stats()["balance"] == 0
    app("DELETE", p, status=409)
    app("DELETE", "admin/members/" + app.mid, status=400)


def test_redeem_refund_and_version(app):
    app("POST", "staff/sales", sale())
    r = gift(app)
    app("POST", "member/redeem", dict(redeem(r), password="wrong"), "member", 400)
    app("POST", "member/redeem", redeem(r, "x"), "member", 400)
    payload = redeem(r)
    a = app("POST", "member/redeem", payload, "member")
    assert app("POST", "member/redeem", payload, "member") == a
    assert app.stats()["held"] == 10 and app.stats()["balance"] == 2
    app("POST", "member/redeem", redeem(r), "member", 409)
    assert app("GET", "admin/points")["rewards"][0]["remaining"] == 0
    path = "admin/redemptions/" + a["id"]
    app("PATCH", path, {"status": "Ditolak", "note": "Stok habis"})
    app("PATCH", path, {"status": "Ditolak", "note": "Stok habis"}, status=409)
    assert app.stats()["balance"] == 12
    assert app("GET", "admin/points")["rewards"][0]["remaining"] == 1
    app("PUT", "admin/rewards/" + r["id"], dict(r, cost=15))
    app("POST", "member/redeem", redeem(r), "member", 409)
    expensive = app("GET", "admin/points")["rewards"][0]
    app("POST", "member/redeem", redeem(expensive), "member", 409)
    app("PUT", "admin/rewards/" + r["id"], dict(r, active=False))
    assert not app("GET", "member/me", role="member")["rewards"]


def test_pln_fulfill_and_order_protection(app):
    o = app("POST", "admin/orders", order(10000, status="Selesai"))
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


def test_ratings_and_discount_separate(app):
    coupon = app(
        "POST",
        "admin/members",
        dict(name="Dian", member_id="dian", referral_code="DIAN1", password=PW, discount_percent=5),
    )
    app("POST", "admin/orders", order(10000, status="Selesai", coupon_code="DIAN1"))
    assert app("GET", "admin/members/" + coupon["id"])["stats"]["balance"] == 0
    assert app.stats()["balance"] == 10
    app("PUT", "admin/points/rate", {"step": 5000})
    assert app.stats()["balance"] == 10
    app("POST", "staff/sales", sale(15000), status=409)
    app("POST", "staff/sales", dict(sale(15000), step=5000))
    assert app.stats()["balance"] == 13
    app("POST", "staff/sales", dict(sale(), total=-3), status=422)
    app("POST", "admin/orders", order(-1), status=422)
    app("POST", "admin/orders", order(user="unknown"), status=404)


def test_competing_redemptions(app):
    app("POST", "staff/sales", sale())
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
    app("POST", "staff/sales", sale())
    app("POST", "admin/members", dict(name="Dian", member_id="dian", password=PW))
    app.tokens["dian"] = app("POST", "member/login", {"member_id": "dian", "password": PW}, None)["token"]
    app("POST", "staff/sales", dict(sale(), member_username="dian"))
    r = gift(app, "barang", quota=1)
    a = app("POST", "member/redeem", redeem(r, ""), "member")
    app("POST", "member/redeem", redeem(r, ""), "dian", 409)
    assert not app("GET", "member/me", role="dian")["redemptions"]
    app("PATCH", "admin/redemptions/" + a["id"], {"status": "Ditolak", "note": "Uji retur"})
    app("POST", "member/redeem", redeem(r, ""), "dian")
    assert app.stats()["balance"] == 12 and app("GET", "member/me", role="dian")["stats"]["balance"] == 2
