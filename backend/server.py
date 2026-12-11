from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Header, Response, Query, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import asyncio
import logging
import uuid
import secrets
import time
import re
import bcrypt
import jwt
import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
from datetime import datetime, timezone, timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

JWT_SECRET = os.environ.get('JWT_SECRET', 'secret')
JWT_ALGO = "HS256"
APP_NAME = os.environ.get('APP_NAME', 'lawanglimo')
SITE_URL = os.environ.get('SITE_URL', 'https://lawanglimo.shop').rstrip('/')
R2_ACCOUNT_ID = os.environ.get('R2_ACCOUNT_ID', '').strip()
R2_ENDPOINT_URL = (
    os.environ.get('R2_ENDPOINT_URL', '').strip()
    or os.environ.get('S3_ENDPOINT_URL', '').strip()
    or (f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com" if R2_ACCOUNT_ID else "")
)
R2_ACCESS_KEY_ID = (
    os.environ.get('R2_ACCESS_KEY_ID', '').strip()
    or os.environ.get('S3_ACCESS_KEY_ID', '').strip()
)
R2_SECRET_ACCESS_KEY = (
    os.environ.get('R2_SECRET_ACCESS_KEY', '').strip()
    or os.environ.get('S3_SECRET_ACCESS_KEY', '').strip()
)
R2_BUCKET_NAME = (
    os.environ.get('R2_BUCKET_NAME', '').strip()
    or os.environ.get('S3_BUCKET_NAME', '').strip()
)
R2_REGION = os.environ.get('R2_REGION', 'auto').strip() or 'auto'

app = FastAPI()
api_router = APIRouter(prefix="/api")
logger = logging.getLogger(__name__)

# ============ Storage (Cloudflare R2 / S3) ============
_s3_client = None


def get_s3_client():
    """Return a cached boto3 S3 client configured for Cloudflare R2."""
    global _s3_client
    if _s3_client is not None:
        return _s3_client
    if not all([R2_ENDPOINT_URL, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME]):
        raise RuntimeError(
            "Konfigurasi R2 belum lengkap. Pastikan R2_ENDPOINT_URL (atau R2_ACCOUNT_ID), "
            "R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, dan R2_BUCKET_NAME sudah diset."
        )
    _s3_client = boto3.client(
        "s3",
        endpoint_url=R2_ENDPOINT_URL,
        aws_access_key_id=R2_ACCESS_KEY_ID,
        aws_secret_access_key=R2_SECRET_ACCESS_KEY,
        region_name=R2_REGION,
        config=Config(signature_version="s3v4"),
    )
    return _s3_client


def init_storage():
    """Verify Cloudflare R2 bucket access on startup."""
    s3 = get_s3_client()
    s3.head_bucket(Bucket=R2_BUCKET_NAME)
    return True


def put_object(path: str, data: bytes, content_type: str) -> dict:
    """Upload object bytes to Cloudflare R2 and return storage metadata."""
    s3 = get_s3_client()
    s3.put_object(
        Bucket=R2_BUCKET_NAME,
        Key=path,
        Body=data,
        ContentType=content_type or "application/octet-stream",
    )
    return {"path": path, "size": len(data)}


def get_object(path: str):
    """Fetch object bytes and content type from Cloudflare R2."""
    s3 = get_s3_client()
    resp = s3.get_object(Bucket=R2_BUCKET_NAME, Key=path)
    return resp["Body"].read(), resp.get("ContentType", "application/octet-stream")

# ============ Models ============
class LoginRequest(BaseModel):
    username: str
    password: str

class ChangeCredentialsRequest(BaseModel):
    current_password: str
    new_username: Optional[str] = None
    new_password: Optional[str] = None

class RecoveryResetRequest(BaseModel):
    recovery_key: str
    new_password: str

class ProductVariant(BaseModel):
    name: str
    price: float
    original_price: float = 0   # harga asli yang dicoret, 0 = tanpa diskon
    stock: int = 0

class ProductIn(BaseModel):
    name: str
    description: str = ""
    price: float
    original_price: float = 0   # harga asli yang dicoret, 0 = tanpa diskon
    category: str = ""
    image_url: str = ""
    image_url_2: str = ""
    is_pinned: bool = False
    stock: int = 0
    variant_label: str = ""
    variants: List[ProductVariant] = []

class ProductPinUpdate(BaseModel):
    is_pinned: Optional[bool] = None

class CategoryIn(BaseModel):
    name: str

class CouponIn(BaseModel):
    code: str
    discount_percent: float
    max_discount: float = 0      # batas maksimal potongan (Rp), 0 = tanpa batas
    min_purchase: float = 0      # minimal belanja (Rp), 0 = tanpa minimal
    expires_at: str = ""         # berlaku sampai tanggal (YYYY-MM-DD), kosong = tanpa batas waktu
    usage_limit: int = 0         # kuota pemakaian, 0 = tanpa batas
    reset_daily: bool = False    # True = kuota reset setiap hari (00:00 WIB)
    active: bool = True

class CouponUpdate(BaseModel):
    discount_percent: Optional[float] = None
    max_discount: Optional[float] = None
    min_purchase: Optional[float] = None
    expires_at: Optional[str] = None
    usage_limit: Optional[int] = None
    reset_daily: Optional[bool] = None
    active: Optional[bool] = None

class SlidesIn(BaseModel):
    images: List[str]

class MapsIn(BaseModel):
    embed_url: str
    link_url: str = ""

class DiscountCheckRequest(BaseModel):
    code: str
    subtotal: Optional[float] = None

class PublicReviewIn(BaseModel):
    product_id: str
    order_code: str
    reviewer_name: str = ""
    rating: int
    comment: str = ""

class AdminReviewIn(BaseModel):
    product_id: str
    reviewer_name: str
    rating: int
    comment: str = ""
    verified: bool = True
    is_visible: bool = True

class AdminReviewUpdate(BaseModel):
    is_visible: Optional[bool] = None
    verified: Optional[bool] = None
    rating: Optional[int] = None
    comment: Optional[str] = None

# ============ Helpers ============
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode('utf-8'), hashed.encode('utf-8'))
    except Exception:
        return False

def create_token(username: str) -> str:
    payload = {
        "sub": username,
        "exp": datetime.now(timezone.utc) + timedelta(days=7)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_admin(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Tidak terotorisasi")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        username = payload.get("sub")
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token tidak valid")
    if payload.get("role") == "member":
        # Token member tidak boleh dipakai untuk fitur admin
        raise HTTPException(status_code=401, detail="Token tidak valid")
    admin = await db.admins.find_one({"username": username}, {"_id": 0})
    if not admin:
        raise HTTPException(status_code=401, detail="Admin tidak ditemukan")
    return admin

def clean_doc(doc):
    if doc and "_id" in doc:
        del doc["_id"]
    return doc

# ============ Startup ============
@app.on_event("startup")
async def startup():
    # Seed admin
    admin = await db.admins.find_one({})
    if not admin:
        await db.admins.insert_one({
            "id": str(uuid.uuid4()),
            "username": "admin",
            "password_hash": hash_password("admin123"),
            "created_at": datetime.now(timezone.utc).isoformat()
        })
        logger.info("Seeded default admin: admin / admin123")
    # Seed settings (slides) with design defaults
    settings = await db.settings.find_one({"key": "carousel"})
    if not settings:
        await db.settings.insert_one({
            "key": "carousel",
            "images": [
                "https://images.pexels.com/photos/7996793/pexels-photo-7996793.jpeg",
                "https://images.unsplash.com/photo-1604719312566-8912e9227c6a",
                "https://images.pexels.com/photos/27088193/pexels-photo-27088193.jpeg"
            ]
        })
    # Index kode pesanan (harus unik)
    try:
        await db.orders.create_index("code", unique=True)
        await db.members.create_index("member_id", unique=True)
        await db.members.create_index("referral_code", unique=True)
        await db.reviews.create_index([("product_id", 1), ("created_at", -1)])
    except Exception as e:
        logger.warning(f"Gagal membuat index: {e}")
    # Init storage (non-blocking)
    try:
        init_storage()
        logger.info("Cloudflare R2 storage initialized")
    except Exception as e:
        logger.warning(f"R2 storage init failed (will retry on request): {e}")

# ============ Auth Routes ============
@api_router.post("/auth/login")
async def login(req: LoginRequest):
    admin = await db.admins.find_one({"username": req.username})
    if not admin or not verify_password(req.password, admin["password_hash"]):
        raise HTTPException(status_code=401, detail="Username atau password salah")
    token = create_token(req.username)
    return {"token": token, "username": req.username}

@api_router.get("/auth/me")
async def me(admin = Depends(get_current_admin)):
    return {
        "username": admin["username"],
        "recovery_key_set": bool(admin.get("recovery_key_hash")),
    }

@api_router.post("/auth/generate-recovery")
async def generate_recovery(admin = Depends(get_current_admin)):
    # Generate a 16-char alphanumeric key, grouped XXXX-XXXX-XXXX-XXXX
    raw = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(16))
    formatted = "-".join([raw[i:i+4] for i in range(0, 16, 4)])
    key_hash = hash_password(formatted)
    await db.admins.update_one(
        {"username": admin["username"]},
        {"$set": {"recovery_key_hash": key_hash}}
    )
    return {"recovery_key": formatted}

@api_router.post("/auth/reset-with-recovery")
async def reset_with_recovery(req: RecoveryResetRequest):
    key = req.recovery_key.strip().upper()
    new_pw = req.new_password.strip()
    if len(new_pw) < 6:
        raise HTTPException(status_code=400, detail="Password minimal 6 karakter")
    if not key:
        raise HTTPException(status_code=400, detail="Kode pemulihan kosong")
    # Find any admin whose recovery key matches
    cursor = db.admins.find({"recovery_key_hash": {"$exists": True, "$ne": None}})
    async for adm in cursor:
        if verify_password(key, adm.get("recovery_key_hash", "")):
            await db.admins.update_one(
                {"id": adm["id"]},
                {
                    "$set": {"password_hash": hash_password(new_pw)},
                    "$unset": {"recovery_key_hash": ""},
                }
            )
            token = create_token(adm["username"])
            return {"token": token, "username": adm["username"]}
    raise HTTPException(status_code=401, detail="Kode pemulihan tidak valid")

@api_router.post("/auth/change-credentials")
async def change_credentials(req: ChangeCredentialsRequest, admin = Depends(get_current_admin)):
    full = await db.admins.find_one({"username": admin["username"]})
    if not verify_password(req.current_password, full["password_hash"]):
        raise HTTPException(status_code=400, detail="Password lama salah")
    update = {}
    if req.new_username and req.new_username.strip():
        # Ensure unique
        exists = await db.admins.find_one({"username": req.new_username, "id": {"$ne": full["id"]}})
        if exists:
            raise HTTPException(status_code=400, detail="Username sudah dipakai")
        update["username"] = req.new_username.strip()
    if req.new_password and req.new_password.strip():
        update["password_hash"] = hash_password(req.new_password)
    if update:
        await db.admins.update_one({"id": full["id"]}, {"$set": update})
    new_username = update.get("username", full["username"])
    token = create_token(new_username)
    return {"token": token, "username": new_username}

# ============ Upload Routes ============
@api_router.post("/upload")
async def upload(file: UploadFile = File(...), admin = Depends(get_current_admin)):
    ext = file.filename.split(".")[-1].lower() if "." in file.filename else "bin"
    file_id = str(uuid.uuid4())
    path = f"{APP_NAME}/uploads/{file_id}.{ext}"
    data = await file.read()
    try:
        # Dijalankan di thread terpisah supaya server tidak macet selama menunggu penyimpanan
        result = await asyncio.to_thread(put_object, path, data, file.content_type or "application/octet-stream")
    except (BotoCoreError, ClientError, RuntimeError) as e:
        logger.error(f"Gagal menyimpan gambar: {e}")
        raise HTTPException(status_code=502, detail="Penyimpanan gambar sedang bermasalah. Coba lagi nanti.")
    await db.files.insert_one({
        "id": file_id,
        "storage_path": result["path"],
        "original_filename": file.filename,
        "content_type": file.content_type,
        "size": result.get("size"),
        "is_deleted": False,
        "created_at": datetime.now(timezone.utc).isoformat()
    })
    # Public URL via our backend
    return {"id": file_id, "url": f"/api/files/{result['path']}"}

@api_router.get("/files/{path:path}")
async def download(path: str):
    record = await db.files.find_one({"storage_path": path, "is_deleted": False})
    if not record:
        raise HTTPException(status_code=404, detail="File tidak ditemukan")
    try:
        data, content_type = await asyncio.to_thread(get_object, path)
    except ClientError as e:
        error_code = e.response.get("Error", {}).get("Code", "")
        if error_code in ("NoSuchKey", "404", "NotFound"):
            logger.warning(f"File tidak ditemukan di R2: {path}")
            raise HTTPException(status_code=404, detail="File tidak ditemukan di penyimpanan")
        logger.error(f"Gagal mengambil gambar {path}: {e}")
        raise HTTPException(status_code=502, detail="Penyimpanan gambar sedang bermasalah")
    except (BotoCoreError, RuntimeError) as e:
        logger.error(f"Gagal mengambil gambar {path}: {e}")
        raise HTTPException(status_code=502, detail="Penyimpanan gambar sedang bermasalah")
    return Response(
        content=data,
        media_type=record.get("content_type") or content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )

# ============ Products ============
def check_product_prices(payload: ProductIn):
    # Harga asli opsional. Kalau diisi, harus lebih besar dari harga jual supaya coretannya masuk akal.
    if payload.original_price < 0:
        raise HTTPException(status_code=400, detail="Harga asli tidak boleh negatif")
    if payload.original_price > 0 and payload.original_price <= payload.price:
        raise HTTPException(status_code=400, detail="Harga asli harus lebih besar dari harga jual, atau kosongkan")
    for v in payload.variants:
        if v.original_price < 0:
            raise HTTPException(status_code=400, detail=f"Harga asli varian {v.name} tidak boleh negatif")
        if v.original_price > 0 and v.original_price <= v.price:
            raise HTTPException(
                status_code=400,
                detail=f"Harga asli varian {v.name} harus lebih besar dari harganya, atau kosongkan",
            )

def extract_product_id(product_id: str) -> str:
    return product_id.split("--")[-1] if "--" in product_id else product_id

async def product_rating_map(product_ids: List[str]) -> dict:
    if not product_ids:
        return {}
    pipeline = [
        {"$match": {"product_id": {"$in": product_ids}, "is_visible": True}},
        {"$group": {"_id": "$product_id", "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ]
    rows = await db.reviews.aggregate(pipeline).to_list(len(product_ids))
    return {
        row["_id"]: {"rating_avg": round(float(row["avg"] or 0), 1), "review_count": int(row["count"] or 0)}
        for row in rows
    }

@api_router.get("/products")
async def list_products(category: Optional[str] = None):
    q = {}
    if category:
        q["category"] = category
    products = await db.products.find(q, {"_id": 0}).sort([("is_pinned", -1), ("created_at", -1)]).to_list(1000)
    ratings = await product_rating_map([p["id"] for p in products if p.get("id")])
    for p in products:
        stat = ratings.get(p.get("id"), {})
        p["rating_avg"] = stat.get("rating_avg", 0)
        p["review_count"] = stat.get("review_count", 0)
    return products

def product_slug(name: str, product_id: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return f"{slug}--{product_id}" if slug else product_id

@api_router.get("/products/{product_id}")
async def get_product(product_id: str):
    pid = extract_product_id(product_id)
    p = await db.products.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    stat = (await product_rating_map([pid])).get(pid, {})
    p["rating_avg"] = stat.get("rating_avg", 0)
    p["review_count"] = stat.get("review_count", 0)
    return p

@api_router.post("/products")
async def create_product(payload: ProductIn, admin = Depends(get_current_admin)):
    check_product_prices(payload)
    doc = payload.model_dump()
    doc["id"] = str(uuid.uuid4())
    doc["created_at"] = datetime.now(timezone.utc).isoformat()
    await db.products.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.put("/products/{product_id}")
async def update_product(product_id: str, payload: ProductIn, admin = Depends(get_current_admin)):
    check_product_prices(payload)
    update = payload.model_dump()
    res = await db.products.update_one({"id": product_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    doc = await db.products.find_one({"id": product_id}, {"_id": 0})
    return doc

@api_router.patch("/products/{product_id}/pin")
async def toggle_product_pin(
    product_id: str,
    payload: Optional[ProductPinUpdate] = None,
    admin = Depends(get_current_admin),
):
    existing = await db.products.find_one({"id": product_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    next_pinned = payload.is_pinned if payload and payload.is_pinned is not None else not bool(existing.get("is_pinned", False))
    await db.products.update_one({"id": product_id}, {"$set": {"is_pinned": bool(next_pinned)}})
    doc = await db.products.find_one({"id": product_id}, {"_id": 0})
    return doc

@api_router.delete("/products/{product_id}")
async def delete_product(product_id: str, admin = Depends(get_current_admin)):
    res = await db.products.delete_one({"id": product_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    return {"ok": True}

@api_router.get("/admin/products")
async def admin_list_products(admin = Depends(get_current_admin)):
    products = await db.products.find({}, {"_id": 0}).sort([("is_pinned", -1), ("created_at", -1)]).to_list(1000)
    return products

# ============ Categories ============
@api_router.get("/categories")
async def list_categories():
    cats = await db.categories.find({}, {"_id": 0}).sort("name", 1).to_list(1000)
    return cats

@api_router.post("/categories")
async def create_category(payload: CategoryIn, admin = Depends(get_current_admin)):
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Nama kategori kosong")
    exists = await db.categories.find_one({"name": name})
    if exists:
        raise HTTPException(status_code=400, detail="Kategori sudah ada")
    doc = {"id": str(uuid.uuid4()), "name": name}
    await db.categories.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.delete("/categories/{category_id}")
async def delete_category(category_id: str, admin = Depends(get_current_admin)):
    res = await db.categories.delete_one({"id": category_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Kategori tidak ditemukan")
    return {"ok": True}

# ============ Carousel/Slides ============
@api_router.get("/slides")
async def get_slides():
    s = await db.settings.find_one({"key": "carousel"}, {"_id": 0})
    return {"images": s.get("images", []) if s else []}

@api_router.put("/slides")
async def update_slides(payload: SlidesIn, admin = Depends(get_current_admin)):
    images = [i for i in payload.images if i][:3]
    while len(images) < 3:
        images.append("")
    await db.settings.update_one(
        {"key": "carousel"},
        {"$set": {"images": images}},
        upsert=True
    )
    return {"images": images}

# ============ Maps ============
DEFAULT_MAPS_EMBED = "https://www.google.com/maps?q=Lawanglimo&output=embed"
DEFAULT_MAPS_LINK = "https://maps.app.goo.gl/ujmyhaeKVCEXRX717"

@api_router.get("/maps")
async def get_maps():
    s = await db.settings.find_one({"key": "maps"}, {"_id": 0})
    if not s:
        return {"embed_url": DEFAULT_MAPS_EMBED, "link_url": DEFAULT_MAPS_LINK}
    return {
        "embed_url": s.get("embed_url") or DEFAULT_MAPS_EMBED,
        "link_url": s.get("link_url") or DEFAULT_MAPS_LINK,
    }

@api_router.put("/maps")
async def update_maps(payload: MapsIn, admin = Depends(get_current_admin)):
    embed = payload.embed_url.strip()
    link = payload.link_url.strip()
    if not embed:
        raise HTTPException(status_code=400, detail="URL embed kosong")
    await db.settings.update_one(
        {"key": "maps"},
        {"$set": {"embed_url": embed, "link_url": link}},
        upsert=True
    )
    return {"embed_url": embed, "link_url": link}

# ============ Discount ============
WIB = timezone(timedelta(hours=7))

def today_wib() -> str:
    return datetime.now(WIB).date().isoformat()

def wib_day_utc_bounds() -> tuple[str, str]:
    start_wib = datetime.now(WIB).replace(hour=0, minute=0, second=0, microsecond=0)
    start_utc = start_wib.astimezone(timezone.utc).isoformat()
    end_utc = (start_wib + timedelta(days=1)).astimezone(timezone.utc).isoformat()
    return start_utc, end_utc

async def coupon_used_count(code: str, reset_daily: bool = False) -> int:
    # Pemakaian dihitung dari pesanan yang mencantumkan kode ini, kecuali yang dibatalkan.
    # Dihitung langsung (bukan disimpan), jadi otomatis benar saat pesanan dibatalkan atau dihapus.
    query = {"coupon_code": code, "status": {"$ne": "Dibatalkan"}}
    if reset_daily:
        start_utc, end_utc = wib_day_utc_bounds()
        query["created_at"] = {"$gte": start_utc, "$lt": end_utc}
    return await db.orders.count_documents(query)

def coupon_public(coupon: dict) -> dict:
    return {
        "code": coupon["code"],
        "discount_percent": coupon.get("discount_percent", 0),
        "max_discount": coupon.get("max_discount", 0),
        "min_purchase": coupon.get("min_purchase", 0),
        "expires_at": coupon.get("expires_at", ""),
    }

def rupiah_text(n) -> str:
    return "Rp " + f"{int(n):,}".replace(",", ".")

@api_router.post("/discounts/validate")
async def validate_discount(req: DiscountCheckRequest, request: Request):
    check_rate_limit("coupon", client_ip(request), 30, 600)
    code = req.code.strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Kode kupon kosong")
    coupon = await db.coupons.find_one({"code": code}, {"_id": 0})
    if not coupon:
        raise HTTPException(status_code=404, detail="Kode kupon tidak valid")
    if coupon.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Kupon ini sedang tidak aktif")
    expires = coupon.get("expires_at") or ""
    if expires and today_wib() > expires:
        raise HTTPException(status_code=400, detail="Kupon ini sudah kedaluwarsa")
    limit = int(coupon.get("usage_limit") or 0)
    reset_daily = bool(coupon.get("reset_daily", False))
    if limit > 0 and await coupon_used_count(code, reset_daily=reset_daily) >= limit:
        detail = (
            "Kuota kupon hari ini sudah habis. Coba lagi besok!"
            if reset_daily
            else "Kuota kupon ini sudah habis"
        )
        raise HTTPException(status_code=400, detail=detail)
    minimum = float(coupon.get("min_purchase") or 0)
    if req.subtotal is not None and minimum > 0 and req.subtotal < minimum:
        raise HTTPException(
            status_code=400,
            detail=f"Belanja minimal {rupiah_text(minimum)} untuk memakai kupon ini",
        )
    return coupon_public(coupon)

# ============ Coupons (admin) ============
def check_coupon_fields(percent, max_discount, min_purchase, usage_limit, expires_at):
    if percent <= 0 or percent > 100:
        raise HTTPException(status_code=400, detail="Persen diskon harus 1-100")
    if max_discount < 0:
        raise HTTPException(status_code=400, detail="Maksimal potongan tidak boleh negatif")
    if min_purchase < 0:
        raise HTTPException(status_code=400, detail="Minimal belanja tidak boleh negatif")
    if usage_limit < 0:
        raise HTTPException(status_code=400, detail="Kuota pemakaian tidak boleh negatif")
    if expires_at:
        try:
            datetime.strptime(expires_at, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(status_code=400, detail="Format tanggal berlaku sampai harus YYYY-MM-DD")

@api_router.get("/coupons")
async def list_coupons(admin = Depends(get_current_admin)):
    coupons = await db.coupons.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    for c in coupons:
        c["used_count"] = await coupon_used_count(c["code"], reset_daily=bool(c.get("reset_daily", False)))
    return coupons

@api_router.post("/coupons")
async def create_coupon(payload: CouponIn, admin = Depends(get_current_admin)):
    code = payload.code.strip().upper()
    if not code:
        raise HTTPException(status_code=400, detail="Kode kupon kosong")
    expires_at = (payload.expires_at or "").strip()
    check_coupon_fields(
        payload.discount_percent, payload.max_discount, payload.min_purchase,
        payload.usage_limit, expires_at,
    )
    exists = await db.coupons.find_one({"code": code})
    if exists:
        raise HTTPException(status_code=400, detail="Kode kupon sudah ada")
    doc = {
        "id": str(uuid.uuid4()),
        "code": code,
        "discount_percent": float(payload.discount_percent),
        "max_discount": float(payload.max_discount),
        "min_purchase": float(payload.min_purchase),
        "expires_at": expires_at,
        "usage_limit": int(payload.usage_limit),
        "reset_daily": bool(payload.reset_daily),
        "active": bool(payload.active),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.coupons.insert_one(doc)
    doc.pop("_id", None)
    doc["used_count"] = 0
    return doc

@api_router.put("/coupons/{coupon_id}")
async def update_coupon(coupon_id: str, payload: CouponUpdate, admin = Depends(get_current_admin)):
    coupon = await db.coupons.find_one({"id": coupon_id}, {"_id": 0})
    if not coupon:
        raise HTTPException(status_code=404, detail="Kupon tidak ditemukan")

    def pick(new, key, default):
        return new if new is not None else coupon.get(key, default)

    merged = {
        "discount_percent": float(pick(payload.discount_percent, "discount_percent", 0)),
        "max_discount": float(pick(payload.max_discount, "max_discount", 0)),
        "min_purchase": float(pick(payload.min_purchase, "min_purchase", 0)),
        "expires_at": (pick(payload.expires_at, "expires_at", "") or "").strip(),
        "usage_limit": int(pick(payload.usage_limit, "usage_limit", 0)),
        "reset_daily": bool(pick(payload.reset_daily, "reset_daily", False)),
        "active": bool(pick(payload.active, "active", True)),
    }
    check_coupon_fields(
        merged["discount_percent"], merged["max_discount"], merged["min_purchase"],
        merged["usage_limit"], merged["expires_at"],
    )
    await db.coupons.update_one({"id": coupon_id}, {"$set": merged})
    result = await db.coupons.find_one({"id": coupon_id}, {"_id": 0})
    result["used_count"] = await coupon_used_count(
        result["code"], reset_daily=bool(result.get("reset_daily", False))
    )
    return result

@api_router.delete("/coupons/{coupon_id}")
async def delete_coupon(coupon_id: str, admin = Depends(get_current_admin)):
    existing = await db.coupons.find_one({"id": coupon_id}, {"_id": 0})
    if existing and existing.get("member_id"):
        raise HTTPException(status_code=400, detail="Kupon ini milik member. Kelola lewat tab Member.")
    res = await db.coupons.delete_one({"id": coupon_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Kupon tidak ditemukan")
    return {"ok": True}

# ============ Orders (cek pesanan) ============
ORDER_STATUSES = ["Diterima", "Diproses", "Dikemas", "Dikirim", "Siap diambil", "Selesai", "Dibatalkan"]
ORDER_METHODS = ("pickup", "delivery")
ORDER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

class OrderIn(BaseModel):
    customer_name: str
    items_summary: str
    total: float = 0
    delivery_method: str = "pickup"
    status: str = "Diterima"
    note: str = ""
    coupon_code: str = ""

class OrderUpdate(BaseModel):
    customer_name: Optional[str] = None
    items_summary: Optional[str] = None
    total: Optional[float] = None
    delivery_method: Optional[str] = None
    status: Optional[str] = None
    note: Optional[str] = None
    coupon_code: Optional[str] = None

def generate_order_code() -> str:
    return "LL-" + "".join(secrets.choice(ORDER_CODE_ALPHABET) for _ in range(8))

def check_order_status(value: str) -> str:
    if value not in ORDER_STATUSES:
        raise HTTPException(status_code=400, detail="Status pesanan tidak valid")
    return value

# Pembatasan sederhana agar kode pesanan tidak bisa ditebak lewat percobaan massal.
# Disimpan di memori server, jadi ter-reset kalau server restart.
_rate_hits = {}

def client_ip(request: Request) -> str:
    cf = request.headers.get("cf-connecting-ip")
    if cf:
        return cf.strip()
    fwd = request.headers.get("x-forwarded-for", "")
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"

def check_rate_limit(bucket: str, ip: str, limit: int, window: int):
    now = time.time()
    if len(_rate_hits) > 5000:
        _rate_hits.clear()
    key = (bucket, ip)
    hits = [t for t in _rate_hits.get(key, []) if now - t < window]
    if len(hits) >= limit:
        raise HTTPException(
            status_code=429,
            detail="Terlalu banyak percobaan. Coba lagi beberapa menit lagi.",
        )
    hits.append(now)
    _rate_hits[key] = hits

def check_track_limit(ip: str, limit: int = 20, window: int = 600):
    check_rate_limit("track", ip, limit, window)

# --- Publik: pembeli cek progres lewat kode ---
@api_router.get("/orders/track/{code}")
async def track_order(code: str, request: Request):
    check_track_limit(client_ip(request))
    code = code.strip().upper()[:40]
    order = await db.orders.find_one({"code": code}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Kode pesanan tidak ditemukan")
    name_parts = (order.get("customer_name") or "").strip().split(" ")
    reviewed_product_ids = []
    if order.get("status") == "Selesai":
        reviewed_docs = await db.reviews.find(
            {"order_code": code}, {"_id": 0, "product_id": 1}
        ).to_list(100)
        reviewed_product_ids = [r["product_id"] for r in reviewed_docs if r.get("product_id")]
    return {
        "code": order["code"],
        "customer_first_name": name_parts[0] if name_parts else "",
        "items_summary": order.get("items_summary", ""),
        "total": order.get("total", 0),
        "delivery_method": order.get("delivery_method", "pickup"),
        "status": order.get("status"),
        "note": order.get("note", ""),
        "reviewed_product_ids": reviewed_product_ids,
        "history": [
            {"status": h.get("status"), "at": h.get("at")}
            for h in (order.get("history") or [])
        ],
        "created_at": order.get("created_at"),
        "updated_at": order.get("updated_at"),
    }

# --- Admin: kelola pesanan ---
@api_router.get("/admin/orders")
async def admin_list_orders(admin = Depends(get_current_admin)):
    return await db.orders.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)

@api_router.post("/admin/orders")
async def admin_create_order(payload: OrderIn, admin = Depends(get_current_admin)):
    name = payload.customer_name.strip()
    items = payload.items_summary.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Nama pelanggan kosong")
    if not items:
        raise HTTPException(status_code=400, detail="Ringkasan barang kosong")
    status = check_order_status(payload.status)
    coupon_code = (payload.coupon_code or "").strip().upper()
    if coupon_code and not await db.coupons.find_one({"code": coupon_code}):
        raise HTTPException(status_code=400, detail="Kode kupon tidak ditemukan")
    now = datetime.now(timezone.utc).isoformat()
    code = generate_order_code()
    while await db.orders.find_one({"code": code}):
        code = generate_order_code()
    doc = {
        "id": str(uuid.uuid4()),
        "code": code,
        "customer_name": name,
        "items_summary": items,
        "total": float(payload.total),
        "delivery_method": payload.delivery_method if payload.delivery_method in ORDER_METHODS else "pickup",
        "status": status,
        "note": payload.note.strip(),
        "coupon_code": coupon_code,
        "history": [{"status": status, "at": now}],
        "created_at": now,
        "updated_at": now,
    }
    doc.update(await commission_fields(coupon_code, status, doc["total"]))
    await db.orders.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.put("/admin/orders/{order_id}")
async def admin_update_order(order_id: str, payload: OrderUpdate, admin = Depends(get_current_admin)):
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    now = datetime.now(timezone.utc).isoformat()
    update = {"updated_at": now}
    if payload.customer_name is not None:
        if not payload.customer_name.strip():
            raise HTTPException(status_code=400, detail="Nama pelanggan kosong")
        update["customer_name"] = payload.customer_name.strip()
    if payload.items_summary is not None:
        if not payload.items_summary.strip():
            raise HTTPException(status_code=400, detail="Ringkasan barang kosong")
        update["items_summary"] = payload.items_summary.strip()
    if payload.total is not None:
        update["total"] = float(payload.total)
    if payload.delivery_method is not None and payload.delivery_method in ORDER_METHODS:
        update["delivery_method"] = payload.delivery_method
    if payload.note is not None:
        update["note"] = payload.note.strip()
    if payload.coupon_code is not None:
        new_coupon = payload.coupon_code.strip().upper()
        if new_coupon and not await db.coupons.find_one({"code": new_coupon}):
            raise HTTPException(status_code=400, detail="Kode kupon tidak ditemukan")
        update["coupon_code"] = new_coupon
    if payload.status is not None:
        new_status = check_order_status(payload.status)
        if new_status != order.get("status"):
            update["status"] = new_status
            update["history"] = (order.get("history") or []) + [{"status": new_status, "at": now}]
    # Komisi afiliasi: dicatat saat pesanan Selesai, dan dihapus kalau status bukan Selesai
    final_status = update.get("status", order.get("status"))
    final_total = update.get("total", order.get("total", 0))
    final_coupon = update.get("coupon_code", order.get("coupon_code", ""))
    if final_status != "Selesai":
        update["commission"] = 0.0
        update["commission_member_id"] = ""
    else:
        became_done = order.get("status") != "Selesai"
        basis_changed = (
            final_total != order.get("total", 0)
            or final_coupon != order.get("coupon_code", "")
        )
        if became_done or basis_changed or not order.get("commission_member_id"):
            update.update(await commission_fields(final_coupon, final_status, final_total))
    await db.orders.update_one({"id": order_id}, {"$set": update})
    return await db.orders.find_one({"id": order_id}, {"_id": 0})

@api_router.delete("/admin/orders/{order_id}")
async def admin_delete_order(order_id: str, admin = Depends(get_current_admin)):
    res = await db.orders.delete_one({"id": order_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    return {"ok": True}

# ============ Members (afiliasi) ============
MEMBER_ID_RE = re.compile(r"^[a-z0-9._-]{3,30}$")
REFERRAL_RE = re.compile(r"^[A-Z0-9]{3,20}$")
COMMISSION_TYPES = ("percent", "fixed")
# Hash tiruan agar waktu login sama, baik ID-nya ada maupun tidak
DUMMY_HASH = hash_password("tidak-dipakai")

class MemberLoginRequest(BaseModel):
    member_id: str
    password: str

class MemberPasswordChange(BaseModel):
    current_password: str
    new_password: str

class MemberIn(BaseModel):
    member_id: str
    name: str
    password: str
    referral_code: str
    discount_percent: float
    max_discount: float = 0
    min_purchase: float = 0
    commission_type: str = "percent"
    commission_value: float = 5
    commission_cap: float = 0
    min_payout: float = 50000

class MemberUpdate(BaseModel):
    name: Optional[str] = None
    active: Optional[bool] = None
    discount_percent: Optional[float] = None
    max_discount: Optional[float] = None
    min_purchase: Optional[float] = None
    commission_type: Optional[str] = None
    commission_value: Optional[float] = None
    commission_cap: Optional[float] = None
    min_payout: Optional[float] = None
    new_password: Optional[str] = None

class LedgerIn(BaseModel):
    kind: str
    amount: float
    note: str = ""

def create_member_token(member: dict) -> str:
    payload = {
        "sub": member["id"],
        "role": "member",
        "iat": int(time.time()),
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)

async def get_current_member(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Silakan login dulu")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Sesi berakhir, silakan login lagi")
    if payload.get("role") != "member":
        raise HTTPException(status_code=401, detail="Token tidak valid")
    member = await db.members.find_one({"id": payload.get("sub")}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=401, detail="Member tidak ditemukan")
    if not member.get("active", True):
        raise HTTPException(status_code=403, detail="Akun member ini dinonaktifkan. Hubungi admin.")
    # Token yang diterbitkan sebelum password diganti atau di-reset tidak berlaku lagi
    if int(payload.get("iat", 0)) < int(member.get("token_valid_after", 0)):
        raise HTTPException(status_code=401, detail="Sesi berakhir, silakan login lagi")
    return member

def member_public(m: dict) -> dict:
    return {k: v for k, v in m.items() if k not in ("password_hash", "token_valid_after")}

def compute_commission(member: dict, total) -> float:
    total = float(total or 0)
    if total <= 0:
        return 0.0
    value = float(member.get("commission_value") or 0)
    if member.get("commission_type", "percent") == "percent":
        amount = total * value / 100.0
    else:
        amount = value
    cap = float(member.get("commission_cap") or 0)
    if cap > 0:
        amount = min(amount, cap)
    return float(int(amount))  # dibulatkan ke bawah, rupiah utuh

async def commission_fields(coupon_code: str, status: str, total) -> dict:
    none = {"commission": 0.0, "commission_member_id": ""}
    if status != "Selesai" or not coupon_code:
        return none
    member = await db.members.find_one({"referral_code": coupon_code}, {"_id": 0})
    if not member:
        return none
    return {
        "commission": compute_commission(member, total),
        "commission_member_id": member["id"],
    }

def check_commission_fields(ctype, value, cap, min_payout):
    if ctype not in COMMISSION_TYPES:
        raise HTTPException(status_code=400, detail="Jenis komisi harus persen atau nominal tetap")
    if ctype == "percent" and not (0 < value <= 100):
        raise HTTPException(status_code=400, detail="Komisi persen harus lebih dari 0 dan paling besar 100")
    if ctype == "fixed" and value <= 0:
        raise HTTPException(status_code=400, detail="Komisi nominal harus lebih dari 0")
    if cap < 0:
        raise HTTPException(status_code=400, detail="Batas maksimal komisi tidak boleh negatif")
    if min_payout < 0:
        raise HTTPException(status_code=400, detail="Minimal pencairan tidak boleh negatif")

def check_new_password(pw: str):
    if len(pw) < 8:
        raise HTTPException(status_code=400, detail="Password minimal 8 karakter")

async def member_overview(member: dict) -> dict:
    mid = member["id"]
    orders = await db.orders.find({"coupon_code": member["referral_code"]}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    ledger = await db.member_ledger.find({"member_id": mid}, {"_id": 0}).sort("created_at", -1).to_list(1000)
    earned = 0.0
    pending = 0.0
    counts = {"in_progress": 0, "completed": 0, "cancelled": 0}
    rows = []
    for o in orders:
        status = o.get("status")
        if status == "Selesai":
            counts["completed"] += 1
            c = float(o.get("commission", 0)) if o.get("commission_member_id") == mid else 0.0
            earned += c
            rows.append({"date": o.get("created_at"), "status": status, "commission": c, "is_estimate": False})
        elif status == "Dibatalkan":
            counts["cancelled"] += 1
            rows.append({"date": o.get("created_at"), "status": status, "commission": 0.0, "is_estimate": False})
        else:
            counts["in_progress"] += 1
            c = compute_commission(member, o.get("total", 0))
            pending += c
            rows.append({"date": o.get("created_at"), "status": status, "commission": c, "is_estimate": True})
    paid = sum(e["amount"] for e in ledger if e["kind"] == "payout")
    adjustments = sum(e["amount"] for e in ledger if e["kind"] == "adjustment")
    balance = earned + adjustments - paid
    min_payout = float(member.get("min_payout") or 0)
    return {
        "stats": {
            "orders_in_progress": counts["in_progress"],
            "orders_completed": counts["completed"],
            "orders_cancelled": counts["cancelled"],
            "commission_pending": pending,
            "commission_earned": earned,
            "adjustments": adjustments,
            "paid": paid,
            "balance": balance,
            "min_payout": min_payout,
            "can_withdraw": balance > 0 and balance >= min_payout,
        },
        # Kode pesanan sengaja tidak dikirim ke member, karena kode itu membuka halaman cek pesanan pembeli
        "orders": rows[:200],
        "ledger": [
            {"kind": e["kind"], "amount": e["amount"], "note": e.get("note", ""), "created_at": e.get("created_at")}
            for e in ledger[:200]
        ],
    }

async def member_coupon_info(member: dict) -> dict:
    c = await db.coupons.find_one({"member_id": member["id"]}, {"_id": 0}) or {}
    return {
        "discount_percent": c.get("discount_percent", 0),
        "max_discount": c.get("max_discount", 0),
        "min_purchase": c.get("min_purchase", 0),
        "active": c.get("active", True),
    }

def commission_rule(member: dict) -> dict:
    return {
        "type": member.get("commission_type", "percent"),
        "value": member.get("commission_value", 0),
        "cap": member.get("commission_cap", 0),
    }

# --- Member: login, data saya, ganti password ---
@api_router.post("/member/login")
async def member_login(req: MemberLoginRequest, request: Request):
    check_rate_limit("member-login", client_ip(request), 10, 600)
    member = await db.members.find_one({"member_id": req.member_id.strip().lower()})
    if not member:
        verify_password(req.password, DUMMY_HASH)
        raise HTTPException(status_code=401, detail="ID atau password salah")
    if not verify_password(req.password, member["password_hash"]):
        raise HTTPException(status_code=401, detail="ID atau password salah")
    if not member.get("active", True):
        raise HTTPException(status_code=403, detail="Akun member ini dinonaktifkan. Hubungi admin.")
    return {"token": create_member_token(member), "name": member.get("name", "")}

@api_router.get("/member/me")
async def member_me(member = Depends(get_current_member)):
    overview = await member_overview(member)
    return {
        "member": {
            "member_id": member["member_id"],
            "name": member.get("name", ""),
            "referral_code": member["referral_code"],
        },
        "coupon": await member_coupon_info(member),
        "commission_rule": commission_rule(member),
        **overview,
    }

@api_router.post("/member/change-password")
async def member_change_password(req: MemberPasswordChange, request: Request, member = Depends(get_current_member)):
    check_rate_limit("member-pw", client_ip(request), 10, 600)
    if not verify_password(req.current_password, member["password_hash"]):
        raise HTTPException(status_code=400, detail="Password saat ini salah")
    check_new_password(req.new_password)
    await db.members.update_one(
        {"id": member["id"]},
        {"$set": {"password_hash": hash_password(req.new_password), "token_valid_after": time.time()}},
    )
    fresh = await db.members.find_one({"id": member["id"]}, {"_id": 0})
    return {"token": create_member_token(fresh)}

# --- Admin: kelola member ---
async def admin_member_row(member: dict) -> dict:
    overview = await member_overview(member)
    return {
        **member_public(member),
        "coupon": await member_coupon_info(member),
        "stats": overview["stats"],
    }

@api_router.get("/admin/members")
async def admin_list_members(admin = Depends(get_current_admin)):
    members = await db.members.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return [await admin_member_row(m) for m in members]

@api_router.get("/admin/members/{member_pk}")
async def admin_member_detail(member_pk: str, admin = Depends(get_current_admin)):
    member = await db.members.find_one({"id": member_pk}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Member tidak ditemukan")
    overview = await member_overview(member)
    ledger = await db.member_ledger.find({"member_id": member_pk}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return {
        **member_public(member),
        "coupon": await member_coupon_info(member),
        "stats": overview["stats"],
        "orders": overview["orders"],
        "ledger": ledger,
    }

@api_router.post("/admin/members")
async def admin_create_member(payload: MemberIn, admin = Depends(get_current_admin)):
    login_id = payload.member_id.strip().lower()
    if not MEMBER_ID_RE.match(login_id):
        raise HTTPException(status_code=400, detail="ID member 3-30 karakter: huruf kecil, angka, titik, garis bawah, atau strip")
    name = payload.name.strip()
    if not name or len(name) > 60:
        raise HTTPException(status_code=400, detail="Nama member wajib diisi (maksimal 60 karakter)")
    check_new_password(payload.password)
    code = payload.referral_code.strip().upper()
    if not REFERRAL_RE.match(code):
        raise HTTPException(status_code=400, detail="Kode afiliasi 3-20 karakter, huruf besar atau angka")
    check_coupon_fields(payload.discount_percent, payload.max_discount, payload.min_purchase, 0, "")
    check_commission_fields(payload.commission_type, payload.commission_value, payload.commission_cap, payload.min_payout)
    if await db.members.find_one({"member_id": login_id}):
        raise HTTPException(status_code=400, detail="ID member sudah dipakai")
    if await db.coupons.find_one({"code": code}) or await db.members.find_one({"referral_code": code}):
        raise HTTPException(status_code=400, detail="Kode afiliasi sudah dipakai")
    now = datetime.now(timezone.utc).isoformat()
    member_doc = {
        "id": str(uuid.uuid4()),
        "member_id": login_id,
        "name": name,
        "password_hash": hash_password(payload.password),
        "referral_code": code,
        "commission_type": payload.commission_type,
        "commission_value": float(payload.commission_value),
        "commission_cap": float(payload.commission_cap),
        "min_payout": float(payload.min_payout),
        "active": True,
        "token_valid_after": 0,
        "created_at": now,
    }
    coupon_doc = {
        "id": str(uuid.uuid4()),
        "code": code,
        "discount_percent": float(payload.discount_percent),
        "max_discount": float(payload.max_discount),
        "min_purchase": float(payload.min_purchase),
        "expires_at": "",
        "usage_limit": 0,
        "active": True,
        "member_id": member_doc["id"],
        "created_at": now,
    }
    await db.coupons.insert_one(coupon_doc)
    try:
        await db.members.insert_one(member_doc)
    except Exception:
        await db.coupons.delete_one({"id": coupon_doc["id"]})
        raise
    return await admin_member_row(member_doc)

@api_router.put("/admin/members/{member_pk}")
async def admin_update_member(member_pk: str, payload: MemberUpdate, admin = Depends(get_current_admin)):
    member = await db.members.find_one({"id": member_pk}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Member tidak ditemukan")
    coupon = await db.coupons.find_one({"member_id": member_pk}, {"_id": 0}) or {}

    def pick(new, current):
        return new if new is not None else current

    update = {}
    if payload.name is not None:
        name = payload.name.strip()
        if not name or len(name) > 60:
            raise HTTPException(status_code=400, detail="Nama member wajib diisi (maksimal 60 karakter)")
        update["name"] = name
    commission = {
        "commission_type": pick(payload.commission_type, member.get("commission_type", "percent")),
        "commission_value": float(pick(payload.commission_value, member.get("commission_value", 0))),
        "commission_cap": float(pick(payload.commission_cap, member.get("commission_cap", 0))),
        "min_payout": float(pick(payload.min_payout, member.get("min_payout", 0))),
    }
    check_commission_fields(
        commission["commission_type"], commission["commission_value"],
        commission["commission_cap"], commission["min_payout"],
    )
    update.update(commission)
    discount = {
        "discount_percent": float(pick(payload.discount_percent, coupon.get("discount_percent", 0))),
        "max_discount": float(pick(payload.max_discount, coupon.get("max_discount", 0))),
        "min_purchase": float(pick(payload.min_purchase, coupon.get("min_purchase", 0))),
    }
    check_coupon_fields(discount["discount_percent"], discount["max_discount"], discount["min_purchase"], 0, "")
    active = bool(pick(payload.active, member.get("active", True)))
    update["active"] = active
    if payload.new_password is not None:
        check_new_password(payload.new_password)
        update["password_hash"] = hash_password(payload.new_password)
        update["token_valid_after"] = time.time()
    if not active and member.get("active", True):
        update["token_valid_after"] = time.time()
    await db.members.update_one({"id": member_pk}, {"$set": update})
    # Aturan diskon pembeli dan status aktif disinkronkan ke kupon milik member
    await db.coupons.update_one({"member_id": member_pk}, {"$set": {**discount, "active": active}})
    fresh = await db.members.find_one({"id": member_pk}, {"_id": 0})
    return await admin_member_row(fresh)

@api_router.delete("/admin/members/{member_pk}")
async def admin_delete_member(member_pk: str, admin = Depends(get_current_admin)):
    member = await db.members.find_one({"id": member_pk}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Member tidak ditemukan")
    has_orders = await db.orders.count_documents({"coupon_code": member["referral_code"]})
    has_ledger = await db.member_ledger.count_documents({"member_id": member_pk})
    if has_orders or has_ledger:
        raise HTTPException(status_code=400, detail="Member ini punya riwayat pesanan atau saldo. Nonaktifkan saja, jangan dihapus.")
    await db.members.delete_one({"id": member_pk})
    await db.coupons.delete_one({"member_id": member_pk})
    return {"ok": True}

@api_router.post("/admin/members/{member_pk}/ledger")
async def admin_add_ledger(member_pk: str, payload: LedgerIn, admin = Depends(get_current_admin)):
    member = await db.members.find_one({"id": member_pk}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Member tidak ditemukan")
    if payload.kind not in ("payout", "adjustment"):
        raise HTTPException(status_code=400, detail="Jenis catatan harus pencairan atau penyesuaian")
    amount = float(payload.amount)
    note = payload.note.strip()
    overview = await member_overview(member)
    balance = overview["stats"]["balance"]
    if payload.kind == "payout":
        if amount <= 0:
            raise HTTPException(status_code=400, detail="Jumlah pencairan harus lebih dari 0")
        if amount > balance:
            raise HTTPException(
                status_code=400,
                detail=f"Pencairan ({rupiah_text(amount)}) melebihi saldo ({rupiah_text(max(balance, 0))})",
            )
    else:
        if amount == 0:
            raise HTTPException(status_code=400, detail="Jumlah penyesuaian tidak boleh 0")
        if not note:
            raise HTTPException(status_code=400, detail="Catatan wajib diisi untuk penyesuaian")
    entry = {
        "id": str(uuid.uuid4()),
        "member_id": member_pk,
        "kind": payload.kind,
        "amount": amount,
        "note": note,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.member_ledger.insert_one(entry)
    entry.pop("_id", None)
    return entry

@api_router.delete("/admin/members/{member_pk}/ledger/{entry_id}")
async def admin_delete_ledger(member_pk: str, entry_id: str, admin = Depends(get_current_admin)):
    res = await db.member_ledger.delete_one({"id": entry_id, "member_id": member_pk})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Catatan tidak ditemukan")
    return {"ok": True}

# ============ Product Reviews ============
def review_public(r: dict) -> dict:
    return {
        "id": r.get("id"),
        "product_id": r.get("product_id"),
        "reviewer_name": r.get("reviewer_name", "Pembeli"),
        "rating": int(r.get("rating") or 5),
        "comment": r.get("comment", ""),
        "verified": bool(r.get("verified", False)),
        "source": r.get("source", "order_code"),
        "created_at": r.get("created_at", ""),
    }

def check_review_fields(rating: int, comment: str) -> tuple[int, str]:
    if rating < 1 or rating > 5:
        raise HTTPException(status_code=400, detail="Rating harus 1 sampai 5 bintang")
    text = (comment or "").strip()
    if len(text) < 3:
        raise HTTPException(status_code=400, detail="Tulis ulasan minimal 3 karakter")
    if len(text) > 800:
        raise HTTPException(status_code=400, detail="Ulasan maksimal 800 karakter")
    return int(rating), text

@api_router.get("/products/{product_id}/reviews")
async def list_product_reviews(product_id: str):
    pid = extract_product_id(product_id)
    rows = await db.reviews.find(
        {"product_id": pid, "is_visible": True}, {"_id": 0}
    ).sort("created_at", -1).to_list(200)
    public_rows = [review_public(r) for r in rows]
    count = len(public_rows)
    avg = round(sum(r["rating"] for r in public_rows) / count, 1) if count else 0
    return {"reviews": public_rows, "rating_avg": avg, "review_count": count}

@api_router.post("/reviews")
async def create_public_review(payload: PublicReviewIn, request: Request):
    check_rate_limit("review", client_ip(request), 15, 600)
    pid = extract_product_id(payload.product_id.strip())
    if not pid:
        raise HTTPException(status_code=400, detail="Produk tidak valid")
    product = await db.products.find_one({"id": pid}, {"_id": 0, "id": 1, "name": 1})
    if not product:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")

    order_code = payload.order_code.strip().upper()[:40]
    if not order_code:
        raise HTTPException(status_code=400, detail="Masukkan kode pesananmu dulu")
    order = await db.orders.find_one({"code": order_code}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Kode pesanan tidak ditemukan")
    if order.get("status") != "Selesai":
        raise HTTPException(
            status_code=400,
            detail="Ulasan hanya bisa dikirim setelah pesanan berstatus Selesai",
        )

    existing = await db.reviews.find_one({"product_id": pid, "order_code": order_code})
    if existing:
        raise HTTPException(
            status_code=400,
            detail="Kode pesanan ini sudah memberi ulasan untuk produk ini",
        )

    rating, comment = check_review_fields(payload.rating, payload.comment)
    first_name = (order.get("customer_name") or "").strip().split(" ")[0] or "Pembeli"
    reviewer_name = (payload.reviewer_name or "").strip()[:60] or first_name

    doc = {
        "id": str(uuid.uuid4()),
        "product_id": pid,
        "product_name": product.get("name", ""),
        "reviewer_name": reviewer_name,
        "rating": rating,
        "comment": comment,
        "order_code": order_code,
        "source": "order_code",
        "verified": True,
        "is_visible": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.reviews.insert_one(doc)
    return review_public(doc)

@api_router.get("/admin/reviews")
async def admin_list_reviews(admin = Depends(get_current_admin)):
    rows = await db.reviews.find({}, {"_id": 0}).sort("created_at", -1).to_list(500)
    products = await db.products.find({}, {"_id": 0, "id": 1, "name": 1}).to_list(1000)
    names = {p["id"]: p.get("name", "") for p in products if p.get("id")}
    for r in rows:
        if r.get("product_id") in names:
            r["product_name"] = names[r["product_id"]]
    return rows

@api_router.post("/admin/reviews")
async def admin_create_review(payload: AdminReviewIn, admin = Depends(get_current_admin)):
    pid = extract_product_id(payload.product_id.strip())
    product = await db.products.find_one({"id": pid}, {"_id": 0, "id": 1, "name": 1})
    if not product:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    reviewer_name = payload.reviewer_name.strip()[:60]
    if not reviewer_name:
        raise HTTPException(status_code=400, detail="Nama pembeli wajib diisi")
    rating, comment = check_review_fields(payload.rating, payload.comment)

    doc = {
        "id": str(uuid.uuid4()),
        "product_id": pid,
        "product_name": product.get("name", ""),
        "reviewer_name": reviewer_name,
        "rating": rating,
        "comment": comment,
        "order_code": "",
        "source": "admin",
        "verified": bool(payload.verified),
        "is_visible": bool(payload.is_visible),
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.reviews.insert_one(doc)
    doc.pop("_id", None)
    return doc

@api_router.put("/admin/reviews/{review_id}")
async def admin_update_review(review_id: str, payload: AdminReviewUpdate, admin = Depends(get_current_admin)):
    existing = await db.reviews.find_one({"id": review_id}, {"_id": 0})
    if not existing:
        raise HTTPException(status_code=404, detail="Ulasan tidak ditemukan")
    update = {}
    if payload.is_visible is not None:
        update["is_visible"] = bool(payload.is_visible)
    if payload.verified is not None:
        update["verified"] = bool(payload.verified)
    if payload.rating is not None or payload.comment is not None:
        new_rating = payload.rating if payload.rating is not None else int(existing.get("rating") or 5)
        new_comment = payload.comment if payload.comment is not None else existing.get("comment", "")
        r, c = check_review_fields(new_rating, new_comment)
        update["rating"] = r
        update["comment"] = c
    if update:
        await db.reviews.update_one({"id": review_id}, {"$set": update})
    return await db.reviews.find_one({"id": review_id}, {"_id": 0})

@api_router.delete("/admin/reviews/{review_id}")
async def admin_delete_review(review_id: str, admin = Depends(get_current_admin)):
    res = await db.reviews.delete_one({"id": review_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Ulasan tidak ditemukan")
    return {"ok": True}

# ============ Health & SEO Sitemap ============
@api_router.get("/")
async def root():
    return {"message": "Toko Lawanglimo API"}

async def build_sitemap_xml() -> str:
    static_pages = [
        ("/", "daily", "1.0"),
        ("/shop", "daily", "0.9"),
        ("/cek-pesanan", "weekly", "0.5"),
        ("/download", "monthly", "0.4"),
    ]
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    for path, freq, priority in static_pages:
        lines.append(
            f"  <url><loc>{xml_escape(SITE_URL + path)}</loc>"
            f"<changefreq>{freq}</changefreq><priority>{priority}</priority></url>"
        )
    products = await db.products.find(
        {}, {"_id": 0, "id": 1, "name": 1, "created_at": 1}
    ).sort([("is_pinned", -1), ("created_at", -1)]).to_list(1000)
    for p in products:
        pid = p.get("id")
        if not pid:
            continue
        loc = f"{SITE_URL}/produk/{product_slug(p.get('name', ''), pid)}"
        lastmod = str(p.get("created_at") or "")[:10]
        lastmod_tag = f"<lastmod>{xml_escape(lastmod)}</lastmod>" if len(lastmod) == 10 else ""
        lines.append(
            f"  <url><loc>{xml_escape(loc)}</loc>{lastmod_tag}"
            f"<changefreq>weekly</changefreq><priority>0.8</priority></url>"
        )
    lines.append("</urlset>")
    return "\n".join(lines)

@api_router.get("/sitemap.xml")
@app.get("/sitemap.xml")
async def sitemap_xml():
    xml = await build_sitemap_xml()
    return Response(
        content=xml,
        media_type="application/xml; charset=utf-8",
        headers={"Cache-Control": "public, max-age=3600"},
    )

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
