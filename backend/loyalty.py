"""Loyalty for Lawanglimo. Only historical purchases grant direct points.
Each grant, reservation, refund or conversion changes just one document.
"""

import asyncio
import re
import uuid
from collections import defaultdict
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Literal, Optional

from fastapi import HTTPException
from pydantic import BaseModel, Field
from pymongo import timeout
from pymongo.errors import DuplicateKeyError


def now():
    return datetime.now(timezone.utc).isoformat()


def refuse(message, status=400):
    raise HTTPException(status, message)


class Rate(BaseModel):
    step: int = Field(ge=1, le=100000000, strict=True)


class Reward(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    kind: Literal["pulsa", "pln", "barang", "lainnya"]
    description: str = Field(default="", max_length=300)
    cost: int = Field(gt=0, le=1000000000, strict=True)
    quota: Optional[int] = Field(default=None, ge=0, le=100000000, strict=True)
    active: bool = True


class Redeem(BaseModel):
    request_id: uuid.UUID
    reward_id: str = Field(max_length=64)
    version: str = Field(max_length=64)
    target: str = Field(default="", max_length=80)
    password: str = Field(min_length=1, max_length=128)


class Decision(BaseModel):
    status: Literal["Diproses", "Selesai", "Ditolak"]
    note: str = Field(default="", max_length=300)


class PointEntry(BaseModel):
    request_id: uuid.UUID
    kind: Literal["adjustment", "conversion"]
    amount: int = Field(ge=-1000000000, le=1000000000, strict=True)
    note: str = Field(min_length=1, max_length=250)
    expected_rupiah: Optional[float] = None


if __package__:
    from .pricing import Line
else:
    from pricing import Line


class StoreSale(BaseModel):
    model_config = {"extra": "forbid"}
    items: list[Line] = Field(default_factory=list, max_length=200)
    coupon_code: str = Field(default="", max_length=100)
    request_id: uuid.UUID
    member_username: str = Field(default="", max_length=30)
    total: int = Field(ge=0, le=10000000000, strict=True)
    receipt: str = Field(default="", max_length=60)
    step: Optional[int] = None


class CounterAccount(BaseModel):
    username: str = Field(min_length=3, max_length=30)
    password: str = Field(default="", max_length=72)
    active: bool = True


def normalize_ref(value):
    value = value.strip().upper()
    if value and not re.fullmatch(r"[A-Z0-9][A-Z0-9._/-]{0,59}", value):
        refuse("Nomor nota hanya boleh berisi huruf, angka, titik, garis miring, strip, dan garis bawah.")
    return value


class Points:
    def __init__(self, db):
        self.db = db

    async def init(self):
        # Unique constraints must be in place before accepting member transactions.
        await self.db.orders.create_index("purchase_ref", unique=True, sparse=True)
        await self.db.orders.create_index("request_id", unique=True, sparse=True)
        await self.db.orders.create_index([("member_pk", 1), ("created_at", 1)])
        await self.db.orders.create_index("commission_member_id", sparse=True)
        await self.db.orders.create_index([("affiliate_member_id", 1), ("created_at", -1)])
        await self.db.member_ledger.create_index("member_id")
        await self.db.point_entries.create_index("member_pk")
        await self.db.redemptions.create_index([("member_pk", 1), ("created_at", -1)])
        await self.db.redemptions.create_index([("reward_id", 1), ("status", 1)])
        await self.db.redemptions.create_index("id", unique=True)
        await self.db.settings.update_one(
            {"_id": "affiliate-rate"}, {"$setOnInsert": {"step": 1000}}, upsert=True
        )

        # No promises to customers until the owner explicitly activates the examples.
        for kind, name, cost, text in (
            ("pulsa", "Pulsa Rp5.000", 8, "Isi ulang ke nomor HP pilihanmu."),
            ("pln", "Token listrik Rp20.000", 32, "Token dikirim ke riwayat penukaran."),
        ):
            rid = "sample-" + kind
            await self.db.rewards.update_one(
                {"_id": rid},
                {
                    "$setOnInsert": {
                        "id": rid,
                        "name": name,
                        "kind": kind,
                        "description": text,
                        "cost": cost,
                        "quota": None,
                        "active": False,
                        "version": str(uuid.uuid4()),
                        "updated_at": now(),
                    }
                },
                upsert=True,
            )

    @asynccontextmanager
    async def serial(self):
        """Serialize short read/check/write operations across workers, even on standalone Mongo.
        An abandoned lock expires. No external provider call runs inside this section.
        """
        token = str(uuid.uuid4())
        locks = self.db.point_locks
        for _ in range(60):
            clock = datetime.now(timezone.utc)
            try:
                await locks.insert_one(
                    {"_id": "checkout", "owner": token, "until": (clock + timedelta(seconds=90)).isoformat()}
                )
                break
            except DuplicateKeyError:
                await locks.delete_one({"_id": "checkout", "until": {"$lt": clock.isoformat()}})
                await asyncio.sleep(0.05)
        else:
            refuse("Ada transaksi yang sedang disimpan. Coba lagi sebentar.", 409)
        try:
            with timeout(20):
                yield
        finally:
            await locks.delete_one({"_id": "checkout", "owner": token})

    async def rate(self):
        return (await self.db.settings.find_one({"_id": "affiliate-rate"}))["step"]

    async def buyer(self, username):
        m = await self.db.members.find_one({"member_id": username.lower().strip()}, {"_id": 0})
        if not m or not m.get("active", True):
            refuse("Username member tidak ditemukan atau tidak aktif.", 404)
        return m

    async def legacy(self, mid):
        # Do not rewrite old commissions, adjustments or payouts.
        value = Decimal(0)
        async for order in self.db.orders.find(
            {"commission_member_id": mid, "status": "Selesai"}, {"commission": 1}
        ):
            value += Decimal(str(order.get("commission") or 0))
        async for item in self.db.member_ledger.find({"member_id": mid}):
            if item.get("kind") in ("adjustment", "payout"):
                value += Decimal(str(item["amount"])) * (-1 if item["kind"] == "payout" else 1)
        return float(value)

    async def overview(self, mid, step=None, replacement=None, admin=False):
        step = step or await self.rate()
        # Carry small purchases over within each saved earning rate.
        spend = defaultdict(int)
        orders = []
        earned = done = pending = cancelled = 0
        projection = {"status": 1, "total": 1, "channel": 1, "points_step": 1, "created_at": 1, "id": 1}
        async for o in self.db.orders.find({"member_pk": mid}, projection).sort(
            [("created_at", 1), ("id", 1)]
        ):
            if replacement and o["id"] == replacement["id"]:
                o = replacement
                if o.get("member_pk") != mid:
                    continue
            status = o["status"]
            unit = o.get("points_step")
            total = int(o["total"])
            gain = 0
            if status == "Selesai":
                done += 1
                if unit:
                    gain = (spend[unit] % unit + total) // unit
                    spend[unit] += total
                    earned += gain
            elif status == "Dibatalkan":
                cancelled += 1
            else:
                pending += 1
            orders.append(
                {
                    "date": o["created_at"],
                    "status": status,
                    "total": total,
                    "points": gain,
                    "channel": o.get("channel", "online"),
                }
            )
        entries = (
            await self.db.point_entries.find({"member_pk": mid}, {"_id": 0})
            .sort("created_at", -1)
            .to_list(None)
        )
        conversion = next((e for e in entries if e["kind"] == "conversion"), None)
        extra = sum(e["amount"] for e in entries)
        redemptions = (
            await self.db.redemptions.find({"member_pk": mid}, {"_id": 0})
            .sort("created_at", -1)
            .to_list(None)
        )
        held = sum(r["cost"] for r in redemptions if r["status"] in ("Menunggu", "Diproses"))
        used = sum(r["cost"] for r in redemptions if r["status"] == "Selesai")
        # No order IDs or buyer identities are exposed to the referrer.
        affiliate, gross, waiting = [], 0, 0
        async for sale in self.db.orders.find(
            {"affiliate_member_id": mid},
            {"pricing.commission": 1, "offline_initial.commission": 1, "status": 1, "created_at": 1, "channel": 1}
        ).sort("created_at", -1):
            commission = sale["pricing"]["commission"]
            if sale["status"] == "Selesai":
                gross += commission
            elif sale["status"] != "Dibatalkan":
                waiting += commission
            if len(affiliate) < 200:
                affiliate.append({"date": sale["created_at"], "status": sale["status"],
                                  "reversed": (sale.get("offline_initial") or {}).get("commission", commission) - commission,
                                  "amount": commission if sale["status"] != "Dibatalkan" else 0,
                                  "channel": sale["channel"]})
        converted = sum(e["rupiah"] for e in entries if e["kind"] == "affiliate")
        stats = {
            "affiliate_balance": gross - converted, "affiliate_pending": waiting,
            "affiliate_earned": gross, "affiliate_converted": converted,
            "balance": earned + extra - held - used,
            "earned": earned,
            "adjustments": extra,
            "held": held,
            "spent": used,
            "orders_completed": done,
            "orders_in_progress": pending,
            "orders_cancelled": cancelled,
            "step": step,
            "carry": spend[step] % step,
            "legacy_rupiah": 0 if conversion else await self.legacy(mid),
        }
        if not admin:
            for record in entries + redemptions:
                for key in ("actor", "member_pk", "username", "name_member"):
                    record.pop(key, None)
        return {
            "stats": stats,
            "affiliate": affiliate,
            "orders": orders[-200:][::-1],
            "ledger": entries[:200],
            "redemptions": redemptions[:200],
        }

    async def convert(self, member, body):
        mid = member["id"]
        key = "affiliate:" + mid + ":" + str(body.request_id)
        async with self.serial():
            live = await self.buyer(member["member_id"])
            if live["id"] != mid or live["password_hash"] != member["password_hash"]:
                refuse("Sesi berubah, silakan masuk lagi.", 401)
            old = await self.db.point_entries.find_one({"_id": key})
            if old:
                if old["amount"] != body.amount or old["step"] != body.step:
                    refuse("Nomor konversi sudah terpakai.", 409)
                return {"ok": True}
            stats = (await self.overview(mid))["stats"]
            value = body.amount * stats["step"]
            if body.step != stats["step"] or value > stats["affiliate_balance"]:
                refuse("Saldo tidak cukup atau kurs berubah. Perbarui halaman.", 409)
            # One append gives points and consumes rupiah in the same atomic write.
            await self.db.point_entries.insert_one({
                "_id": key, "kind": "affiliate", "member_pk": mid, "amount": body.amount,
                "step": body.step, "rupiah": value, "request_id": str(body.request_id),
                "created_at": now(), "note": "Konversi saldo affiliate Rp" + f"{value:,}".replace(",", ".")
            })
            return {"ok": True}

    async def edit_check(self, old, new):
        if old.get("commission_member_id") and any(
            new.get(k) != old.get(k) for k in ("status", "total", "coupon_code", "member_pk")
        ):
            refuse("Pesanan ini menyimpan komisi lama. Nilai dan statusnya dilindungi.", 409)
        if old.get("member_pk") and old["status"] == "Selesai":
            stats = (await self.overview(old["member_pk"], replacement=new))["stats"]
            if stats["balance"] < 0:
                refuse(
                    "Poin sudah ditukar atau sedang ditahan. Periksa penukaran dan lakukan koreksi dahulu.",
                    409,
                )

    async def add_entry(self, mid, body, actor):
        async with self.serial():
            if not await self.db.members.find_one({"id": mid}):
                refuse("Member tidak ditemukan.", 404)
            key = "conversion:" + mid if body.kind == "conversion" else "adjustment:" + str(body.request_id)
            previous = await self.db.point_entries.find_one({"_id": key})
            if previous:
                if (
                    previous["request_id"] == str(body.request_id)
                    and previous["member_pk"] == mid
                    and previous["amount"] == body.amount
                    and previous["note"] == body.note.strip()
                ):
                    return {"ok": True}
                refuse("Konversi atau koreksi ini sudah dicatat.", 409)
            stats = (await self.overview(mid))["stats"]
            if not body.note.strip() or not body.amount or stats["balance"] + body.amount < 0:
                refuse("Isi alasan dan poin yang valid. Saldo tidak boleh negatif.")
            if body.kind == "conversion":
                if (
                    stats["legacy_rupiah"] <= 0
                    or body.expected_rupiah != stats["legacy_rupiah"]
                    or body.amount <= 0
                ):
                    refuse("Saldo lama berubah atau tidak bisa dikonversi. Muat ulang.", 409)
            await self.db.point_entries.insert_one(
                {
                    "_id": key,
                    "member_pk": mid,
                    "actor": actor,
                    "created_at": now(),
                    "kind": body.kind,
                    "amount": body.amount,
                    "note": body.note.strip(),
                    "request_id": str(body.request_id),
                    "previous_rupiah": stats["legacy_rupiah"] if body.kind == "conversion" else None,
                }
            )
            return {"ok": True}

    async def quota_used(self, rid):
        return await self.db.redemptions.count_documents({"reward_id": rid, "status": {"$ne": "Ditolak"}})

    async def catalog(self, admin=False):
        items = (
            await self.db.rewards.find({} if admin else {"active": True}, {"_id": 0})
            .sort("cost", 1)
            .to_list(None)
        )
        for r in items:
            r["remaining"] = None if r["quota"] is None else r["quota"] - await self.quota_used(r["id"])
            if not admin:
                r.pop("actor", None)
        return items

    async def save_reward(self, rid, body, actor):
        if not body.name.strip():
            refuse("Nama hadiah wajib diisi.")
        async with self.serial():
            if rid and not await self.db.rewards.find_one({"id": rid}):
                refuse("Hadiah tidak ditemukan.", 404)
            if rid and body.quota is not None and body.quota < await self.quota_used(rid):
                refuse("Kuota total kurang dari jumlah yang sudah dipesan atau diambil.")
            item = {
                **body.model_dump(),
                "name": body.name.strip(),
                "id": rid or str(uuid.uuid4()),
                "version": str(uuid.uuid4()),
                "actor": actor,
                "updated_at": now(),
            }
            await self.db.rewards.replace_one({"id": item["id"]}, item.copy(), upsert=True)
            return item

    async def redeem(self, member, body):
        mid = member["id"]
        key = mid + ":" + str(body.request_id)
        async with self.serial():
            old = await self.db.redemptions.find_one({"_id": key})
            if old:
                if old["reward_id"] != body.reward_id or old["target"] != body.target.strip():
                    refuse("Nomor permintaan sudah digunakan.", 409)
                return {"id": old["id"], "status": old["status"]}
            live = await self.buyer(member["member_id"])
            if live["id"] != mid or live.get("password_hash") != member.get("password_hash"):
                refuse("Sesi telah berubah. Masuk lagi.", 401)
            r = await self.db.rewards.find_one({"id": body.reward_id, "active": True})
            if not r or r["version"] != body.version:
                refuse("Hadiah sudah berubah. Muat ulang dan periksa kembali.", 409)
            if r["quota"] is not None and await self.quota_used(r["id"]) >= r["quota"]:
                refuse("Kuota hadiah sudah habis.", 409)
            target = body.target.strip()
            if r["kind"] == "pulsa" and not re.fullmatch(r"(?:08|\+?628)\d{8,11}", target):
                refuse("Masukkan nomor HP yang benar, misalnya 081234567890.")
            if r["kind"] == "pln" and not re.fullmatch(r"\d{11,12}", target):
                refuse("Isi nomor meter atau ID pelanggan PLN dengan 11–12 angka.")
            if r["kind"] == "barang":
                target = ""
            stats = (await self.overview(mid))["stats"]
            if stats["affiliate_balance"] < 0:
                refuse("Ada selisih saldo dari retur. Tunggu saldo affiliate kembali cukup.", 409)
            if stats["balance"] < r["cost"]:
                refuse("Poin tersedia belum cukup.", 409)
            stamp = now()
            doc = {
                "_id": key,
                "id": str(uuid.uuid4()),
                "reward_id": r["id"],
                "member_pk": mid,
                "username": member["member_id"],
                "name_member": member["name"],
                "target": target,
                "name": r["name"],
                "kind": r["kind"],
                "cost": r["cost"],
                "created_at": stamp,
                "updated_at": stamp,
                "status": "Menunggu",
                "note": "",
            }
            await self.db.redemptions.insert_one(doc)
            return {"id": doc["id"], "status": doc["status"]}

    async def decide(self, rid, body, actor):
        allowed = {"Menunggu": ("Diproses", "Ditolak"), "Diproses": ("Selesai", "Ditolak")}
        async with self.serial():
            old = await self.db.redemptions.find_one({"id": rid})
            if not old:
                refuse("Penukaran tidak ditemukan.", 404)
            if body.status not in allowed.get(old["status"], ()):
                refuse("Status sudah berubah. Periksa daftar penukaran.", 409)
            note = body.note.strip()
            if body.status == "Ditolak" and not note:
                refuse("Masukkan alasan penolakan.")
            if body.status == "Selesai" and old["kind"] in ("pulsa", "pln") and not note:
                refuse("Masukkan token listrik atau bukti pengisian untuk member.")
            result = await self.db.redemptions.update_one(
                {"id": rid, "status": old["status"]},
                {"$set": {"status": body.status, "note": note, "actor": actor, "updated_at": now()}},
            )
            if not result.modified_count:
                refuse("Status berubah, muat ulang.", 409)
            return {"ok": True}
