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

from pymongo.errors import DuplicateKeyError
if __package__:
    from . import loyalty as lp
    from . import pricing as pr
else:
    import loyalty as lp
    import pricing as pr

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

points = lp.Points(db)
JWT_SECRET = os.environ.get("JWT_SECRET") or secrets.token_urlsafe(48)
if JWT_SECRET == "secret":
    JWT_SECRET = secrets.token_urlsafe(48)
    logging.warning("JWT_SECRET bawaan diganti dengan kunci sementara. Tetapkan kunci unik pada server.")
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
    no_code_discount: bool = Field(default=False, strict=True)
    stock: int = 0
    variant_label: str = ""
    variants: List[ProductVariant] = []

class CodeEligibility(BaseModel):
    model_config = ConfigDict(extra="forbid")
    no_code_discount: bool = Field(strict=True)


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
        return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_token(username: str) -> str:
    payload = {"sub": username, "exp": datetime.now(timezone.utc) + timedelta(days=7)}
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
    if payload.get("role", "admin") != "admin":
        # Token member maupun kasir tidak memiliki hak akses admin.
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
    await points.init()
    await db.coupons.create_index("code", unique=True)
    await db.order_drafts.create_index("expires", expireAfterSeconds=0)
    # Seed admin
    admin = await db.admins.find_one({})
    if not admin:
        initial = os.environ.get("INITIAL_ADMIN_PASSWORD", "")
        if len(initial) < 8:
            raise RuntimeError("Database baru membutuhkan INITIAL_ADMIN_PASSWORD (minimal 8 karakter).")
        await db.admins.insert_one(
            {
                "id": str(uuid.uuid4()),
                "username": "admin",
                "password_hash": hash_password(initial),
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        logger.info("Akun admin pertama dibuat.")
    # Seed settings (slides) with design defaults
    settings = await db.settings.find_one({"key": "carousel"})
    if not settings:
        await db.settings.insert_one(
            {
                "key": "carousel",
                "images": [
                    "https://images.pexels.com/photos/7996793/pexels-photo-7996793.jpeg",
                    "https://images.unsplash.com/photo-1604719312566-8912e9227c6a",
                    "https://images.pexels.com/photos/27088193/pexels-photo-27088193.jpeg",
                ],
            }
        )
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
async def login(req: LoginRequest, request: Request):
    check_rate_limit("staff-login", client_ip(request), 20, 600)
    admin = await db.admins.find_one({"username": req.username})
    if admin and verify_password(req.password, admin["password_hash"]):
        return {"token": create_token(req.username), "username": req.username, "role": "admin"}
    account = await db.settings.find_one({"_id": "cashier", "username": req.username, "active": True})
    if not account or not verify_password(req.password, account["password_hash"]):
        raise HTTPException(401, "Username atau password salah")
    token = jwt.encode(
        {
            "sub": req.username,
            "role": "cashier",
            "version": account["version"],
            "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        },
        JWT_SECRET,
        algorithm=JWT_ALGO,
    )
    return {"token": token, "username": req.username, "role": "cashier"}


async def get_staff(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Silakan masuk lagi.")
    try:
        claims = jwt.decode(authorization.split(" ", 1)[1], JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        raise HTTPException(401, "Silakan masuk lagi.")
    if claims.get("role") == "cashier":
        record = await db.settings.find_one(
            {"_id": "cashier", "active": True, "username": claims["sub"], "version": claims.get("version")}
        )
        if not record:
            raise HTTPException(401, "Akses kasir berubah. Silakan masuk lagi.")
        return {"username": record["username"], "role": "cashier"}
    return await get_current_admin(authorization)


@api_router.get("/auth/me")
async def me(admin=Depends(get_staff)):
    return {
        "username": admin["username"],
        "recovery_key_set": bool(admin.get("recovery_key_hash")),
        "role": admin.get("role", "admin"),
    }


@api_router.post("/auth/generate-recovery")
async def generate_recovery(admin=Depends(get_current_admin)):
    # Generate a 16-char alphanumeric key, grouped XXXX-XXXX-XXXX-XXXX
    raw = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(16))
    formatted = "-".join([raw[i : i + 4] for i in range(0, 16, 4)])
    key_hash = hash_password(formatted)
    await db.admins.update_one({"username": admin["username"]}, {"$set": {"recovery_key_hash": key_hash}})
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
        if exists or await db.settings.find_one({"_id":"cashier", "username":req.new_username.strip()}):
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
    if any(not (0 <= v.price <= 10_000_000_000) or not v.price.is_integer() for v in [payload, *payload.variants]):
        raise HTTPException(400, "Masukkan harga jual dalam rupiah utuh.")
    if len({v.name for v in payload.variants}) != len(payload.variants):
        raise HTTPException(400, "Nama varian harus berbeda.")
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
    if "no_code_discount" not in payload.model_fields_set:
        update.pop("no_code_discount")
    res = await db.products.update_one({"id": product_id}, {"$set": update})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Produk tidak ditemukan")
    doc = await db.products.find_one({"id": product_id}, {"_id": 0})
    return doc

@api_router.patch("/products/{product_id}/code-eligibility")
async def update_eligibility(product_id: str, body: CodeEligibility, admin=Depends(get_current_admin)):
    # This shortcut must never overwrite prices, variants or unrelated product edits.
    result = await db.products.update_one({"id": product_id}, {"$set": body.model_dump()})
    if not result.matched_count:
        raise HTTPException(404, "Produk tidak ditemukan.")
    return body.model_dump()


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

async def resolve_coupon(code):
    if not code:
        raise HTTPException(status_code=400, detail="Kode kupon kosong")
    coupon = await db.coupons.find_one({"code": code}, {"_id": 0})
    if not coupon:
        raise HTTPException(status_code=404, detail="Kode kupon tidak valid")
    if coupon.get("active", True) is False:
        raise HTTPException(status_code=400, detail="Kupon ini sedang tidak aktif")
    owner = coupon.get("member_id")
    if owner:
        member = await db.members.find_one({"id": owner, "referral_code": code})
        if not member or not member.get("active", True):
            raise HTTPException(400, "Kode affiliate tidak aktif.")
        # A member code always uses the programme rate. Store coupons keep their own rules.
        coupon = {**coupon, "discount_percent": pr.MEMBER_DISCOUNT, "max_discount": 0}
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
    return {**coupon_public(coupon), "kind": "affiliate" if owner else "store",
            "commission_percent": pr.COMMISSION if owner else 0}, owner


async def price_cart(items, code):
    lines = await pr.catalogue_lines(db, items)
    rule, owner = await resolve_coupon(code) if code else (None, None)
    return pr.calculate(lines, rule), owner


@api_router.post("/discounts/validate")
async def validate_discount(req: pr.Cart, request: Request):
    check_rate_limit("coupon", client_ip(request), 60, 600)
    code = req.code.strip().upper()
    if not code:
        raise HTTPException(400, "Masukkan satu kode kupon atau affiliate.")
    quote, _ = await price_cart(req.items, code)
    return {**quote["rule"], **quote}


@api_router.post("/checkout/prepare")
async def prepare_checkout(req: pr.Draft, request: Request):
    check_rate_limit("prepare", client_ip(request), 60, 600)
    code = req.code.strip().upper()
    quote, owner = await price_cart(req.items, code)
    # Only basket details. No name, address, contact, password or reservation of quota.
    doc = {"_id": req.reference, "quote": quote, "owner": owner,
           "expires": datetime.now(timezone.utc) + timedelta(days=7)}
    try:
        await db.order_drafts.insert_one(doc)
    except DuplicateKeyError:
        old = await db.order_drafts.find_one({"_id": req.reference})
        if not old or old["quote"] != quote or old["owner"] != owner:
            raise HTTPException(409, "Keranjang berubah. Cek ulang rincian lalu tekan Pesan lagi.")
    return quote


@api_router.get("/admin/checkout/{reference}")
async def fetch_checkout(reference: str, admin=Depends(get_current_admin)):
    draft = await db.order_drafts.find_one({"_id": reference, "expires": {"$gt": datetime.now(timezone.utc)}})
    if not draft:
        raise HTTPException(404, "Referensi tidak ditemukan atau sudah lewat 7 hari. Periksa barang secara manual.")
    return draft["quote"]


@api_router.post("/staff/quote")
async def staff_quote(body: pr.Cart, staff=Depends(get_staff)):
    quote, _ = await price_cart(body.items, body.code.strip().upper())
    return quote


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
    coupons = await db.coupons.find({"member_id": {"$in": [None, ""]}}, {"_id": 0}).sort("created_at", -1).to_list(500)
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
    if exists or await db.members.find_one({"referral_code": code}):
        raise HTTPException(400, "Kode sudah dipakai oleh kupon atau member.")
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
    try:
        await db.coupons.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "Kode sudah dipakai.")
    doc.pop("_id", None)
    doc["used_count"] = 0
    return doc

@api_router.put("/coupons/{coupon_id}")
async def update_coupon(coupon_id: str, payload: CouponUpdate, admin = Depends(get_current_admin)):
    coupon = await db.coupons.find_one({"id": coupon_id}, {"_id": 0})
    if not coupon:
        raise HTTPException(status_code=404, detail="Kupon tidak ditemukan")

    if coupon.get("member_id"):
        raise HTTPException(400, "Kelola kode affiliate melalui tab Member.")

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
    model_config = ConfigDict(extra="forbid")
    items: list[pr.Line] = Field(default_factory=list, max_length=200)
    customer_name: str
    items_summary: str
    total: int = Field(default=0, ge=0, le=10000000000)
    member_username: str = Field(default="", max_length=30)
    receipt: str = Field(default="", max_length=60)
    request_id: uuid.UUID = Field(default_factory=uuid.uuid4)
    delivery_method: str = "pickup"
    status: str = "Diterima"
    note: str = ""
    coupon_code: str = ""


class OrderUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    # Accepted from the existing shared form. Neither identifier can be changed here.
    receipt: Optional[str] = None
    request_id: Optional[uuid.UUID] = None
    items: Optional[list[pr.Line]] = Field(default=None, max_length=200)
    customer_name: Optional[str] = None
    items_summary: Optional[str] = None
    total: Optional[int] = Field(default=None, ge=0, le=10000000000)
    member_username: Optional[str] = Field(default=None, max_length=30)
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
    if not order or order.get("channel") == "offline":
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
        "history": [{"status": h.get("status"), "at": h.get("at")} for h in (order.get("history") or [])],
        "created_at": order.get("created_at"),
        "updated_at": order.get("updated_at"),
    }


# --- Admin: kelola pesanan ---
@api_router.get("/admin/orders")
async def admin_list_orders(q: str = "", admin=Depends(get_current_admin)):
    query = {}
    if q.strip():
        term = re.compile(re.escape(q.strip()[:80]), re.I)
        query = {
            "$or": [{field: term} for field in ("code", "purchase_ref", "member_username", "customer_name")]
        }
    return await db.orders.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)


@api_router.post("/admin/orders")
async def admin_create_order(payload: OrderIn, admin=Depends(get_current_admin)):
    async with points.serial():
        return await record_order(payload, admin, "online")


async def record_order(payload, actor, channel, *, manual=None):
    receipt = lp.normalize_ref(payload.receipt)
    request_id = str(payload.request_id)
    prior = await db.orders.find_one({"request_id": request_id}, {"_id": 0})
    username = payload.member_username.strip().lower()
    coupon_code = (payload.coupon_code or "").strip().upper()
    if prior:
        if (
            bool(prior.get("offline_initial")) != (manual is not None)
            or (manual and any(prior["offline_initial"][k] != getattr(manual, k)
                               for k in ("subtotal", "excluded_subtotal")))
            or prior.get("coupon_code", "") != coupon_code
            or (payload.items and pr.identifiers(payload.items) != pr.identifiers((prior.get("pricing") or {}).get("items", [])))
            or prior["total"] != payload.total
            or prior.get("member_username") != username
            or prior["channel"] != channel
            or (receipt and prior.get("purchase_ref") != receipt)
        ):
            raise HTTPException(409, "Percobaan sebelumnya berhasil. Periksa pesanan yang sudah tercatat.")
        return prior
    if receipt and (
        await db.orders.find_one({"purchase_ref": receipt}) or await db.orders.find_one({"code": receipt})
    ):
        raise HTTPException(409, "Nomor nota sudah dicatat. Cari di Pesanan agar poin tidak ganda.")
    if receipt.startswith("LL-") or (channel == "offline" and receipt.startswith("WA-")):
        raise HTTPException(409, "Pesanan online harus diselesaikan lewat tab Pesanan.")
    m = await points.buyer(username) if username else None
    name = payload.customer_name.strip()
    items = payload.items_summary.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Nama pelanggan kosong")
    if not items:
        raise HTTPException(status_code=400, detail="Ringkasan barang kosong")
    status = check_order_status(payload.status)
    draft = None
    if receipt.startswith("WA-"):
        draft = await db.order_drafts.find_one({"_id": receipt})
        if draft and not payload.items:
            payload.items = [pr.Line(**i) for i in pr.identifiers(draft["quote"]["items"])]
    priced, owner = None, None
    if manual is not None:
        rule, owner = await resolve_coupon(coupon_code)
        if rule["kind"] != "affiliate" or not owner:
            raise HTTPException(400, "Gunakan kode affiliate member aktif, bukan kupon toko.")
        priced = pr.counter_price(manual, rule)
        if priced["total"] != payload.total:
            raise HTTPException(409, "Total berbeda. Periksa kembali nominal di nota kasir.")
        items = priced["items_summary"]
    elif payload.items:
        priced, owner = await price_cart(payload.items, coupon_code)
        if draft and (priced != draft["quote"] or owner != draft["owner"]):
            raise HTTPException(409, "Rincian berbeda dari referensi WA. Minta keranjang terbaru atau buat pesanan manual tanpa referensi lama.")
        if priced["total"] != payload.total:
            raise HTTPException(409, "Total berubah. Hitung ulang dari katalog dan konfirmasi ke pembeli.")
        items = priced["items_summary"]
    elif coupon_code:
        raise HTTPException(400, "Pilih produk dan jumlahnya untuk memakai kode. Total manual saja tidak cukup.")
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
    doc.update(
        {
            "channel": channel,
            "member_username": username,
            "member_pk": m["id"] if m else "",
            "earning_mode": "affiliate_only",
            "pricing": priced,
            "affiliate_member_id": owner or "",
            "actor": actor["username"],
            "request_id": request_id,
            "purchase_ref": receipt or code,
        }
    )
    if manual is not None:
        doc.update(offline_initial=priced, offline_revision=0, offline_returns=[])
    try:
        await db.orders.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(409, "Transaksi sudah dicatat. Periksa daftar pesanan.")
    doc.pop("_id", None)
    return doc


def offline_identifiers(body):
    receipt = lp.normalize_ref(body.receipt)
    code = body.coupon_code.strip().upper()
    if not receipt or receipt.startswith(("WA-", "LL-")):
        raise HTTPException(409 if receipt else 400, "Isi nomor nota kasir. Referensi WA dan LL diproses di Pesanan.")
    if not REFERRAL_RE.fullmatch(code):
        raise HTTPException(400, "Isi nomor nota unik dan kode affiliate yang benar.")
    return receipt, code


@api_router.post("/admin/offline-affiliate/check")
async def check_offline_receipt(body: pr.OfflineReceipt, admin=Depends(get_current_admin)):
    receipt, code = offline_identifiers(body)
    if await db.orders.find_one({"$or": [{"purchase_ref": receipt}, {"code": receipt}]}):
        raise HTTPException(409, "Nomor nota sudah tercatat. Cari di Pesanan.")
    rule, owner = await resolve_coupon(code)
    if not owner or rule["kind"] != "affiliate":
        raise HTTPException(400, "Kode ini bukan kode affiliate member.")
    quoted = pr.counter_price(body, rule)
    if quoted["total"] != body.total:
        raise HTTPException(409, "Total berbeda. Periksa kembali nominal nota.")
    member = await db.members.find_one({"id": owner}, {"member_id": 1})
    if not member:
        raise HTTPException(409, "Pemilik kode tidak ditemukan.")
    return {"owner": member["member_id"], "pricing": quoted}


@api_router.post("/admin/offline-affiliate")
async def offline_affiliate(body: pr.OfflineReceipt, admin=Depends(get_current_admin)):
    receipt, code = offline_identifiers(body)
    async with points.serial():
        member = await points.buyer(body.member_username) if body.member_username.strip() else None
        sale = OrderIn(request_id=body.request_id, receipt=receipt, coupon_code=code,
                       customer_name=member["name"] if member else "Pembeli toko",
                       member_username=member["member_id"] if member else "",
                       items_summary="Nota affiliate offline", total=body.total, status="Selesai")
        return await record_order(sale, admin, "offline", manual=body)


@api_router.post("/admin/offline-affiliate/{order_id}/return")
async def offline_return(order_id: str, body: pr.OfflineReturn, admin=Depends(get_current_admin)):
    reason = body.reason.strip()
    if not reason:
        raise HTTPException(400, "Isi alasan retur.")
    async with points.serial():
        old = await db.orders.find_one({"id": order_id}, {"_id": 0})
        if not old or not old.get("offline_initial"):
            raise HTTPException(404, "Nota affiliate offline tidak ditemukan.")
        if old["status"] != "Selesai" or old["offline_revision"] != body.revision:
            raise HTTPException(409, "Nota sudah berubah. Buka kembali sebelum memproses retur.")
        prev = old["pricing"]
        priced = pr.counter_price(body, prev["rule"], prev)
        stamp = lp.now()
        log = {"at": stamp, "actor": admin["username"], "reason": reason,
               "subtotal": body.subtotal, "excluded_subtotal": body.excluded_subtotal,
               "refund": prev["total"] - priced["total"],
               "commission_reversed": prev["commission"] - priced["commission"]}
        changes = dict(pricing=priced, total=priced["total"], updated_at=stamp, updated_by=admin["username"])
        history = {"offline_returns": log}
        if not body.subtotal:
            changes["status"] = "Dibatalkan"
            history["history"] = {"status": "Dibatalkan", "at": stamp}
        result = await db.orders.update_one(
            {"id": order_id, "offline_revision": body.revision, "status": "Selesai"},
            {"$set": changes, "$inc": {"offline_revision": 1}, "$push": history},
        )
        if not result.modified_count:
            raise HTTPException(409, "Retur sudah berubah. Muat ulang nota.")
        return await db.orders.find_one({"id": order_id}, {"_id": 0})


@api_router.post("/admin/orders/{order_id}/return-quote")
async def preview_return(order_id: str, body: pr.Cart, admin=Depends(get_current_admin)):
    order = await db.orders.find_one({"id": order_id})
    if not order or not order.get("pricing") or order.get("offline_initial"):
        raise HTTPException(404, "Rincian transaksi tidak ditemukan.")
    return pr.reduce_order(order["pricing"], body.items)


@api_router.put("/admin/orders/{order_id}")
async def admin_update_order(order_id: str, payload: OrderUpdate, admin=Depends(get_current_admin)):
    async with points.serial():
        return await edit_order(order_id, payload, admin)


async def edit_order(order_id, payload, actor):
    order = await db.orders.find_one({"id": order_id}, {"_id": 0})
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan")
    if order.get("offline_initial"):
        raise HTTPException(409, "Gunakan Retur nota untuk mengoreksi transaksi affiliate offline.")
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
        if new_coupon != order.get("coupon_code", ""):
            raise HTTPException(409, "Kode pesanan terkunci. Batalkan dan catat ulang untuk mengganti kode.")
        update["coupon_code"] = new_coupon
    if payload.status is not None:
        new_status = check_order_status(payload.status)
        if new_status != order.get("status"):
            update["status"] = new_status
            update["history"] = (order.get("history") or []) + [{"status": new_status, "at": now}]
    update["updated_by"] = actor["username"]
    username = (
        order.get("member_username", "")
        if payload.member_username is None
        else payload.member_username.strip().lower()
    )
    member = None
    if username != order.get("member_username", ""):
        member = await points.buyer(username) if username else None
        update["member_pk"] = member["id"] if member else ""
        update["member_username"] = username
        if "points_step" not in order:
            update["earning_mode"] = "affiliate_only"
        update["channel"] = order.get("channel", "online")
    if order.get("channel") == "offline" and username != order.get("member_username", "") and member:
        update["customer_name"] = member["name"]
    if username and update.get("status") == "Selesai":
        await points.buyer(username)
    if order.get("channel") == "offline" and (
        (not username and not order.get("earning_mode")) or update.get("status", order["status"]) not in ("Selesai", "Dibatalkan")
    ):
        raise HTTPException(
            400, "Transaksi kasir harus memiliki member dan berstatus Selesai atau Dibatalkan."
        )
    if order.get("pricing"):
        if payload.items is not None:
            priced = pr.reduce_order(order["pricing"], payload.items)
            if payload.total is not None and payload.total != priced["total"]:
                raise HTTPException(409, "Nominal retur tidak sesuai rincian produk.")
            update.update(pricing=priced, total=priced["total"], items_summary=priced["items_summary"])
        elif (update.get("total", order["total"]) != order["total"]
              or update.get("items_summary", order["items_summary"]) != order["items_summary"]):
            raise HTTPException(409, "Ubah jumlah barang untuk retur. Nilai transaksi dihitung otomatis.")
        if order["status"] == "Dibatalkan" and update.get("status", order["status"]) != "Dibatalkan":
            raise HTTPException(409, "Pesanan ini dibatalkan. Catat transaksi baru untuk mengecek kode kembali.")
    elif payload.items is not None:
        raise HTTPException(409, "Retur item hanya untuk pesanan yang memiliki rincian harga.")
    elif order.get("channel") == "offline" and update.get("total", order["total"]) <= 0:
        raise HTTPException(400, "Jumlah belanja kasir harus positif.")
    await points.edit_check(order, {**order, **update})
    if order.get("member_pk") or update.get("member_pk"):
        update["points_history"] = True
    await db.orders.update_one({"id": order_id}, {"$set": update})
    return await db.orders.find_one({"id": order_id}, {"_id": 0})


@api_router.delete("/admin/orders/{order_id}")
async def admin_delete_order(order_id: str, admin=Depends(get_current_admin)):
    async with points.serial():
        order = await db.orders.find_one({"id": order_id})
        if not order:
            raise HTTPException(404, "Pesanan tidak ditemukan")
        if (
            order.get("commission_member_id")
            or order.get("pricing")
            or order.get("member_pk")
            or order.get("points_history")
            or order.get("channel") == "offline"
        ):
            raise HTTPException(
                409, "Riwayat member dilindungi. Gunakan status Dibatalkan untuk transaksi poin."
            )
        await db.orders.delete_one({"id": order_id})
        return {"ok": True}


# ============ Members (afiliasi) ============
MEMBER_ID_RE = re.compile(r"^[a-z0-9._-]{3,30}$")
REFERRAL_RE = re.compile(r"^[A-Z0-9]{3,20}$")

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
    referral_code: str = ""


class MemberUpdate(BaseModel):
    name: Optional[str] = None
    active: Optional[bool] = None
    new_password: Optional[str] = None


def create_member_token(member: dict) -> str:
    payload = {
        "sub": member["id"],
        "role": "member",
        "iat": int(time.time()),
        "member_version": member.get("token_valid_after", 0),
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
    if payload.get("member_version", member.get("token_valid_after", 0)) != member.get(
        "token_valid_after", 0
    ) or int(payload.get("iat", 0)) < int(member.get("token_valid_after", 0)):
        raise HTTPException(status_code=401, detail="Sesi berakhir, silakan login lagi")
    return member


def member_public(m: dict) -> dict:
    return {
        k: v
        for k, v in m.items()
        if k
        not in (
            "_id",
            "password_hash",
            "token_valid_after",
            "commission_type",
            "commission_value",
            "commission_cap",
            "min_payout",
        )
    }


def check_new_password(pw: str):
    if len(pw.encode()) > 72:
        raise HTTPException(400, "Password maksimal 72 byte.")
    if len(pw) < 8:
        raise HTTPException(status_code=400, detail="Password minimal 8 karakter")


async def member_coupon_info(member: dict) -> dict:
    c = await db.coupons.find_one({"member_id": member["id"]}, {"_id": 0}) or {}
    return {
        "discount_percent": pr.MEMBER_DISCOUNT if c else 0,
        "max_discount": 0, "min_purchase": c.get("min_purchase", 0),
        "active": bool(c and c.get("active", True) and member.get("active", True)),
        "can_choose": not c,
    }


@api_router.post("/member/affiliate-code")
async def choose_code(body: pr.ChooseCode, member=Depends(get_current_member)):
    code = body.code.strip().upper()
    if not REFERRAL_RE.fullmatch(code):
        raise HTTPException(400, "Gunakan 3–20 huruf atau angka tanpa spasi.")
    async with points.serial():
        current = await points.buyer(member["member_id"])
        if current["id"] != member["id"]:
            raise HTTPException(401, "Masuk lagi ke akun member.")
        existed = await db.coupons.find_one({"member_id": current["id"]})
        if existed:
            if existed["code"] == code:
                return {"code": code}
            raise HTTPException(409, "Kode affiliate sudah dibuat. Muat ulang halaman.")
        if await db.members.find_one({"referral_code": code, "id": {"$ne": current["id"]}}):
            raise HTTPException(409, "Kode ini sudah digunakan. Pilih kode lain.")
        doc = {**pr.member_coupon(current["id"], code), "id": str(uuid.uuid4()), "created_at": lp.now()}
        try:
            await db.coupons.insert_one(doc.copy())
        except DuplicateKeyError:
            raise HTTPException(409, "Kode ini sudah digunakan. Pilih kode lain.")
        try:
            result = await db.members.update_one({"id": current["id"]}, {"$set": {"referral_code": code}})
            if not result.matched_count:
                raise HTTPException(409, "Akun berubah. Muat ulang.")
        except Exception:
            await db.coupons.delete_one({"id": doc["id"]})
            raise
    return {"code": code}


@api_router.post("/member/convert")
async def convert_funds(body: pr.Conversion, member=Depends(get_current_member)):
    check_rate_limit("convert", member["id"], 12, 600)
    if not verify_password(body.password, member["password_hash"]):
        raise HTTPException(400, "Password member salah.")
    return await points.convert(member, body)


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
async def member_me(member=Depends(get_current_member)):
    overview = await points.overview(member["id"])
    return {
        "member": {
            "member_id": member["member_id"],
            "name": member.get("name", ""),
            "referral_code": member["referral_code"],
        },
        "coupon": await member_coupon_info(member),
        "rewards": await points.catalog(),
        **overview,
    }


@api_router.post("/member/change-password")
async def member_change_password(
    req: MemberPasswordChange, request: Request, member=Depends(get_current_member)
):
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
    overview = await points.overview(member["id"], admin=True)
    return {
        **member_public(member),
        "coupon": await member_coupon_info(member),
        "stats": overview["stats"],
    }


@api_router.get("/admin/members")
async def admin_list_members(q: str = "", admin=Depends(get_current_admin)):
    query = {}
    if q.strip():
        term = re.compile(re.escape(q.strip()[:60]), re.I)
        query = {"$or": [{"member_id": term}, {"name": term}]}
    members = await db.members.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    output = []
    for start in range(0, len(members), 10):
        output.extend(await asyncio.gather(*(admin_member_row(m) for m in members[start : start + 10])))
    return output


@api_router.get("/admin/members/{member_pk}")
async def admin_member_detail(member_pk: str, admin=Depends(get_current_admin)):
    member = await db.members.find_one({"id": member_pk}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Member tidak ditemukan")
    overview = await points.overview(member_pk, admin=True)
    previous = (
        await db.member_ledger.find(
            {"member_id": member_pk}, {"_id": 0, "kind": 1, "note": 1, "amount": 1, "created_at": 1}
        )
        .sort("created_at", -1)
        .to_list(200)
    )
    return {
        "legacy_ledger": previous,
        **member_public(member),
        "coupon": await member_coupon_info(member),
        **overview,
    }


@api_router.post("/admin/members")
async def admin_create_member(payload: MemberIn, admin=Depends(get_current_admin)):
    login_id = payload.member_id.strip().lower()
    if not MEMBER_ID_RE.match(login_id):
        raise HTTPException(
            status_code=400,
            detail="ID member 3-30 karakter: huruf kecil, angka, titik, garis bawah, atau strip",
        )
    name = payload.name.strip()
    if not name or len(name) > 60:
        raise HTTPException(status_code=400, detail="Nama member wajib diisi (maksimal 60 karakter)")
    check_new_password(payload.password)
    code = payload.referral_code.strip().upper() or "M" + secrets.token_hex(5).upper()
    if not REFERRAL_RE.match(code):
        raise HTTPException(status_code=400, detail="Kode afiliasi 3-20 karakter, huruf besar atau angka")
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
        "active": True,
        "token_valid_after": 0,
        "created_at": now,
    }
    coupon_doc = {**pr.member_coupon(member_doc["id"], code), "id": str(uuid.uuid4()), "created_at": now}
    # With no admin-assigned code, a member picks their own in the dashboard.
    if payload.referral_code.strip():
        try:
            await db.coupons.insert_one(coupon_doc)
        except DuplicateKeyError:
            raise HTTPException(409, "Kode sudah terpakai.")
    try:
        await db.members.insert_one(member_doc)
    except Exception:
        await db.coupons.delete_one({"id": coupon_doc["id"]})
        raise
    return await admin_member_row(member_doc)


@api_router.put("/admin/members/{member_pk}")
async def admin_update_member(member_pk: str, payload: MemberUpdate, admin=Depends(get_current_admin)):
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
    active = bool(pick(payload.active, member.get("active", True)))
    update["active"] = active
    if payload.new_password is not None:
        check_new_password(payload.new_password)
        update["password_hash"] = hash_password(payload.new_password)
        update["token_valid_after"] = time.time()
    if not active and member.get("active", True):
        update["token_valid_after"] = time.time()
    await db.members.update_one({"id": member_pk}, {"$set": update})
    if coupon and payload.active is not None:
        await db.coupons.update_one({"member_id": member_pk}, {"$set": {"active": active}})
    fresh = await db.members.find_one({"id": member_pk}, {"_id": 0})
    return await admin_member_row(fresh)


@api_router.delete("/admin/members/{member_pk}")
async def admin_delete_member(member_pk: str, admin=Depends(get_current_admin)):
    async with points.serial():
        return await remove_member(member_pk)


async def remove_member(member_pk):
    member = await db.members.find_one({"id": member_pk}, {"_id": 0})
    if not member:
        raise HTTPException(status_code=404, detail="Member tidak ditemukan")
    has_orders = await db.orders.count_documents({"coupon_code": member["referral_code"]})
    has_ledger = await db.member_ledger.count_documents({"member_id": member_pk})
    if (
        has_orders
        or has_ledger
        or await db.orders.find_one({"affiliate_member_id": member_pk})
        or await db.orders.find_one({"member_pk": member_pk})
        or await db.point_entries.find_one({"member_pk": member_pk})
        or await db.redemptions.find_one({"member_pk": member_pk})
    ):
        raise HTTPException(
            status_code=400,
            detail="Member ini punya riwayat pesanan atau saldo. Nonaktifkan saja, jangan dihapus.",
        )
    await db.members.delete_one({"id": member_pk})
    await db.coupons.delete_one({"member_id": member_pk})
    return {"ok": True}


# The previous cash payout endpoints are deliberately retired.
@api_router.get("/member/identity")
async def member_identity(member=Depends(get_current_member)):
    return {"member_id": member["member_id"], "step": await points.rate()}


@api_router.get("/staff/member")
async def preview_member(username: str, staff=Depends(get_staff)):
    m = await points.buyer(username)
    stats = (await points.overview(m["id"]))["stats"]
    return {
        "name": m["name"],
        "username": m["member_id"],
        "balance": stats["balance"],
        "carry": stats["carry"],
        "step": stats["step"],
    }


@api_router.post("/staff/sales")
async def store_sale(body: lp.StoreSale, staff=Depends(get_staff)):
    async with points.serial():
        m = await points.buyer(body.member_username) if body.member_username else None
        if not body.items and not body.total:
            raise HTTPException(400, "Isi transaksi sebelum menyimpan.")
        sale = OrderIn(
            request_id=body.request_id,
            customer_name=m["name"] if m else "Pembeli toko",
            items_summary="Belanja langsung di toko",
            total=body.total, items=body.items, coupon_code=body.coupon_code,
            status="Selesai", member_username=m["member_id"] if m else "", receipt=body.receipt,
        )
        record = await record_order(sale, staff, "offline")
        return {
            "code": record["code"],
            "balance": (await points.overview(m["id"]))["stats"]["balance"] if m else 0,
            "status": record["status"], "receipt": record["purchase_ref"],
            "username": record["member_username"], "total": record["total"],
            "coupon_code": record["coupon_code"], "pricing": record.get("pricing"),
        }


@api_router.post("/admin/members/{member_pk}/points")
async def member_adjust(member_pk: str, body: lp.PointEntry, admin=Depends(get_current_admin)):
    return await points.add_entry(member_pk, body, admin["username"])


@api_router.get("/admin/points")
async def points_panel(admin=Depends(get_current_admin)):
    cashier = await db.settings.find_one({"_id": "cashier"}, {"_id": 0, "username": 1, "active": 1})
    waiting = (
        await db.redemptions.find({"status": {"$in": ["Menunggu", "Diproses"]}}, {"_id": 0})
        .sort("created_at", 1)
        .to_list(None)
    )
    closed = (
        await db.redemptions.find({"status": {"$in": ["Selesai", "Ditolak"]}}, {"_id": 0})
        .sort("updated_at", -1)
        .to_list(100)
    )
    return {
        "step": await points.rate(),
        "cashier": cashier,
        "rewards": await points.catalog(admin=True),
        "redemptions": waiting + closed,
    }


@api_router.put("/admin/points/rate")
async def set_rate(body: lp.Rate, admin=Depends(get_current_admin)):
    async with points.serial():
        await db.settings.update_one(
            {"_id": "affiliate-rate"},
            {"$set": {"step": body.step, "actor": admin["username"], "updated_at": lp.now()}},
        )
        return {"step": body.step}


@api_router.put("/admin/points/cashier")
async def set_cashier(body: lp.CounterAccount, admin=Depends(get_current_admin)):
    username = body.username.strip().lower()
    if not MEMBER_ID_RE.fullmatch(username) or await db.admins.find_one({"username": username}):
        raise HTTPException(400, "Pilih username kasir yang berbeda dari admin.")
    info = await db.settings.find_one({"_id": "cashier"})
    if not info or info["username"] != username or body.password:
        check_new_password(body.password)
        if len(body.password.encode()) > 72:
            raise HTTPException(400, "Password terlalu panjang.")
        hashed = hash_password(body.password)
    else:
        hashed = info["password_hash"]
    await db.settings.update_one(
        {"_id": "cashier"},
        {
            "$set": {
                "username": username,
                "password_hash": hashed,
                "active": body.active,
                "version": str(uuid.uuid4()),
            }
        },
        upsert=True,
    )
    return {"ok": True}


@api_router.post("/admin/rewards")
async def create_reward(body: lp.Reward, admin=Depends(get_current_admin)):
    return await points.save_reward(None, body, admin["username"])


@api_router.put("/admin/rewards/{rid}")
async def edit_reward(rid: str, body: lp.Reward, admin=Depends(get_current_admin)):
    return await points.save_reward(rid, body, admin["username"])


@api_router.post("/member/redeem")
async def request_reward(body: lp.Redeem, request: Request, member=Depends(get_current_member)):
    check_rate_limit("redeem", member["id"], 12, 600)
    if not verify_password(body.password, member["password_hash"]):
        raise HTTPException(400,"Password member salah.")
    return await points.redeem(member, body)


@api_router.patch("/admin/redemptions/{rid}")
async def change_redemption(rid:str, body:lp.Decision, admin=Depends(get_current_admin)):
    return await points.decide(rid, body, admin["username"])


# ============ Reviews ============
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
    if not order or order.get("channel")=="offline":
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
