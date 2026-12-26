"""Shared catalogue pricing for the web cart, WhatsApp orders and the counter."""
import uuid
from decimal import Decimal
from pydantic import BaseModel, ConfigDict, Field
from typing import Optional
from fastapi import HTTPException

MEMBER_DISCOUNT = 5
COMMISSION = 2


class Line(BaseModel):
    model_config = ConfigDict(extra="forbid")
    product_id: str = Field(min_length=1, max_length=128)
    variant_name: Optional[str] = Field(default=None, max_length=200)
    qty: int = Field(strict=True, ge=1, le=100000)


class Cart(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[Line] = Field(min_length=1, max_length=200)
    code: str = Field(default="", max_length=100)


class Draft(Cart):
    reference: str = Field(pattern="^WA-[A-F0-9]{16}$")


class ChooseCode(BaseModel):
    code: str = Field(min_length=3, max_length=20)


class Conversion(BaseModel):
    request_id: uuid.UUID
    amount: int = Field(strict=True, ge=1, le=1000000000)
    step: int = Field(strict=True, ge=1)
    password: str = Field(min_length=1, max_length=128)


class CounterAmounts(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subtotal: int = Field(strict=True, ge=0, le=10_000_000_000)
    excluded_subtotal: int = Field(strict=True, ge=0, le=10_000_000_000)


class OfflineReceipt(CounterAmounts):
    request_id: uuid.UUID
    receipt: str = Field(min_length=1, max_length=60)
    coupon_code: str = Field(min_length=3, max_length=20)
    member_username: str = Field(default="", max_length=30)
    total: int = Field(strict=True, ge=1, le=10_000_000_000)


class OfflineReturn(CounterAmounts):
    revision: int = Field(strict=True, ge=0)
    reason: str = Field(min_length=1, max_length=180)


def counter_price(body, rule, previous=None):
    """Reprice only the two remaining amounts, using the original programme terms."""
    excluded = body.excluded_subtotal
    eligible = body.subtotal - excluded
    if eligible < 0:
        raise HTTPException(400, "Nilai tanpa diskon melebihi subtotal nota.")
    if previous and (
        body.subtotal >= previous["subtotal"]
        or eligible > previous["eligible_subtotal"]
        or excluded > previous["excluded_subtotal"]
    ):
        raise HTTPException(400, "Retur harus mengurangi belanja tanpa menambah nilai di kelompok mana pun.")
    quote = _amounts(body.subtotal, eligible, rule, partial=previous is not None)
    if previous and quote["total"] > previous["total"]:
        raise HTTPException(400, "Periksa minimal belanja. Total setelah retur tidak boleh bertambah.")
    return {**quote, "items": [], "items_summary": "Nota affiliate offline", "manual": True}


def member_coupon(mid, code):
    return dict(code=code, member_id=mid, discount_percent=MEMBER_DISCOUNT,
                max_discount=0, min_purchase=0, usage_limit=0, expires_at="", active=True)


def identifiers(items):
    return [item.model_dump() if isinstance(item, Line) else {
        "product_id": item["product_id"], "qty": item["qty"], "variant_name": item.get("variant_name")
    } for item in items]


async def catalogue_lines(db, items):
    ids = list({i.product_id for i in items})
    products = {p["id"]: p async for p in db.products.find({"id": {"$in": ids}})}
    result, seen = [], set()
    for item in items:
        product = products.get(item.product_id)
        if not product:
            raise HTTPException(409, "Produk sudah tidak tersedia. Hapus barang tersebut dan periksa keranjang.")
        key = (item.product_id, item.variant_name)
        if key in seen:
            raise HTTPException(400, "Gabungkan jumlah barang yang sama dalam satu baris.")
        seen.add(key)
        v = product
        if product.get("variants") or item.variant_name is not None:
            choices = [x for x in product.get("variants", []) if x["name"] == item.variant_name]
            if len(choices) != 1:
                raise HTTPException(409, "Varian berubah atau tidak ditemukan. Pilih ulang di toko.")
            v = choices[0]
        price = Decimal(str(v["price"]))
        if not price.is_finite() or price < 0 or int(price) != price:
            raise HTTPException(400, "Harga jual harus dalam rupiah utuh. Periksa harga produk.")
        result.append({**item.model_dump(), "price": int(price), "name": product["name"],
                       "no_code_discount": bool(product.get("no_code_discount", False))})
    return result


def calculate(lines, rule=None, *, partial=False):
    """Use selling prices, never the crossed-out prices. Round only after summing."""
    subtotal = sum(i["price"] * i["qty"] for i in lines)
    eligible = sum(i["price"] * i["qty"] for i in lines if not i["no_code_discount"])
    return {
        **_amounts(subtotal, eligible, rule, partial=partial),
        "items": lines,
        "items_summary": "\n".join(
            f'{n}. {item["name"]}' + (f' [{item["variant_name"]}]' if item["variant_name"] else "")
            + f' x{item["qty"]}' for n, item in enumerate(lines, 1)
        )
    }


def _amounts(subtotal, eligible, rule, *, partial):
    if subtotal > 10_000_000_000:
        raise HTTPException(400, "Nilai transaksi terlalu besar.")
    discount = commission = 0
    capped = False
    if rule:
        minimum = Decimal(str(rule.get("min_purchase") or 0))
        raw = eligible * Decimal(str(rule["discount_percent"])) / 100
        cap = Decimal(str(rule.get("max_discount") or 0))
        if eligible < minimum or not eligible or raw < 1 or (0 < cap < 1):
            if not partial:
                if not eligible:
                    raise HTTPException(400, "Tidak ada barang yang bisa didiskon pakai kode.")
                if eligible < minimum:
                    text = f"{int(minimum):,}".replace(",", ".")
                    raise HTTPException(400, f"Minimal Rp{text} dari barang yang bisa didiskon.")
                raise HTTPException(400, "Potongan belum mencapai Rp1.")
        else:
            capped = bool(cap > 0 and raw > cap)
            discount = int(min(eligible, cap if capped else raw))
            if rule["kind"] == "affiliate":
                commission = (eligible - discount) * rule["commission_percent"] // 100
    return {
        "subtotal": subtotal, "eligible_subtotal": eligible,
        "excluded_subtotal": subtotal - eligible, "discount": discount, "total": subtotal - discount,
        "commission": commission, "capped": capped, "rule": rule,
    }


def reduce_order(saved, items):
    """For partial returns use the original prices, eligibility, percentages and cap."""
    remaining = {(it.product_id, it.variant_name): it.qty for it in items}
    lines = []
    if not items or len(remaining) != len(items):
        raise HTTPException(400, "Untuk retur penuh pilih status Dibatalkan.")
    for old in saved["items"]:
        qty = remaining.pop((old["product_id"], old.get("variant_name")), 0)
        if qty > old["qty"]:
            raise HTTPException(400, "Retur hanya bisa mengurangi jumlah barang.")
        if qty:
            lines.append({**old, "qty": qty})
    if remaining:
        raise HTTPException(400, "Barang retur tidak ditemukan di pesanan awal.")
    return calculate(lines, saved["rule"], partial=True)
