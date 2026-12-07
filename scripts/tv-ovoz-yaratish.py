"""
TV ovozli e'lonlari: 1–100 gacha har bir raqam uchun o'zbekcha jumla.
    23 -> "Yigirma uchinchi navbat egasi, qabulga keling."

Asosiy xizmat — UzbekVoice (uzbekvoice.ai) TTS API. Zaxira — bepul Edge TTS.

Ishga tushirish (internet bor kompyuterda, loyiha papkasida, PowerShell):
    $env:UZBEKVOICE_API_KEY="kalitingiz"
    python scripts/tv-ovoz-yaratish.py --faqat 23        # avval bitta fayl bilan sinab ko'ring
    python scripts/tv-ovoz-yaratish.py                   # hammasi: 1..100

Ovoz: Lola (standart). Boshqasi kerak bo'lsa: --ovoz <UzbekVoice model nomi>
Zaxira (UzbekVoice'siz):  pip install edge-tts  ->  python scripts/tv-ovoz-yaratish.py --xizmat edge

Natija: frontend/public/sounds/uz/<raqam>.mp3 (yoki .wav — TV ikkalasini ham o'ynaydi)
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import pathlib
import sys
import urllib.error
import urllib.request

BIRLIK = ["", "bir", "ikki", "uch", "toʻrt", "besh", "olti", "yetti", "sakkiz", "toʻqqiz"]
ONLIK = ["", "oʻn", "yigirma", "oʻttiz", "qirq", "ellik", "oltmish", "yetmish", "sakson", "toʻqson"]
UNLILAR = "aeiouʻ"


def soz(n: int) -> str:
    """1..100 -> so'z bilan: 87 -> "sakson yetti"."""
    if n == 100:
        return "yuz"
    return " ".join(p for p in (ONLIK[n // 10], BIRLIK[n % 10]) if p)


def tartib(n: int) -> str:
    """Tartib son: 1 -> "birinchi", 2 -> "ikkinchi", 50 -> "elliginchi", 87 -> "sakson yettinchi"."""
    words = soz(n).split()
    last = words[-1]
    if last == "ellik":
        last = "ellig"  # ellik + inchi -> elliginchi
    words[-1] = last + ("nchi" if last[-1] in UNLILAR else "inchi")
    return " ".join(words)


def jumla(n: int) -> str:
    text = f"{tartib(n)} navbat egasi, qabulga keling."
    return text[0].upper() + text[1:]


# ─── UzbekVoice ─────────────────────────────────────────

def _http(url: str, data: bytes | None = None, headers: dict | None = None, timeout: int = 120):
    req = urllib.request.Request(url, data=data, headers=headers or {}, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.headers.get("Content-Type", ""), r.read()


def _find_url(obj) -> str | None:
    """Javobdan audio havolasini topadi (result.url, url, audio_url, file ...)."""
    if isinstance(obj, str) and obj.startswith("http"):
        return obj
    if isinstance(obj, dict):
        for key in ("url", "audio_url", "audio", "file", "file_url", "link", "result", "data"):
            if key in obj:
                found = _find_url(obj[key])
                if found:
                    return found
        for value in obj.values():
            found = _find_url(value)
            if found:
                return found
    if isinstance(obj, list):
        for value in obj:
            found = _find_url(value)
            if found:
                return found
    return None


def uzbekvoice(text: str, out_base: pathlib.Path, key: str, model: str, endpoint: str) -> pathlib.Path:
    body = json.dumps({"text": text, "model": model, "blocking": "true", "webhook_notification_url": ""}).encode()
    try:
        ctype, raw = _http(endpoint, body, {"Authorization": key, "Content-Type": "application/json"})
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"HTTP {e.code}: {e.read()[:500].decode(errors='replace')}") from None
    if ctype.startswith("audio/"):
        ext = "wav" if "wav" in ctype else "mp3"
        audio = raw
    else:
        try:
            payload = json.loads(raw)
        except ValueError:
            raise RuntimeError(f"Kutilmagan javob ({ctype}): {raw[:300]!r}") from None
        url = _find_url(payload)
        if not url:
            raise RuntimeError(f"Javobda audio havolasi topilmadi: {json.dumps(payload, ensure_ascii=False)[:500]}")
        _, audio = _http(url)
        ext = "wav" if url.split("?")[0].lower().endswith(".wav") else "mp3"
    out = out_base.with_suffix(f".{ext}")
    out.write_bytes(audio)
    # Eski boshqa formatdagi faylni o'chiramiz (TV avval .mp3 ni o'ynaydi)
    other = out_base.with_suffix(".wav" if ext == "mp3" else ".mp3")
    if other.exists():
        other.unlink()
    return out


# ─── Edge TTS (zaxira, bepul) ───────────────────────────

async def edge(text: str, out_base: pathlib.Path, voice: str) -> pathlib.Path:
    import edge_tts  # pip install edge-tts

    out = out_base.with_suffix(".mp3")
    await edge_tts.Communicate(text, voice, rate="-5%").save(str(out))
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description="TV navbat ovozlarini yaratish")
    ap.add_argument("--xizmat", choices=["uzbekvoice", "edge"], default="uzbekvoice")
    ap.add_argument("--kalit", default=os.environ.get("UZBEKVOICE_API_KEY", ""), help="UzbekVoice API kaliti (yoki UZBEKVOICE_API_KEY)")
    ap.add_argument("--ovoz", default=None, help="UzbekVoice: model nomi (standart: lola). Edge: uz-UZ-MadinaNeural / uz-UZ-SardorNeural")
    ap.add_argument("--endpoint", default="https://uzbekvoice.ai/api/v1/tts", help="UzbekVoice TTS manzili")
    ap.add_argument("--faqat", type=int, default=None, help="Faqat bitta raqam (sinash uchun), masalan --faqat 23")
    ap.add_argument("--korsat", action="store_true", help="Faqat jumlalarni ko'rsatish (API chaqirilmaydi)")
    args = ap.parse_args()

    papka = pathlib.Path(__file__).resolve().parent.parent / "frontend" / "public" / "sounds" / "uz"
    papka.mkdir(parents=True, exist_ok=True)
    raqamlar = [args.faqat] if args.faqat else list(range(1, 101))

    if args.korsat:
        for n in raqamlar:
            print(f"{n:>3}  {jumla(n)}")
        return

    if args.xizmat == "uzbekvoice" and not args.kalit:
        sys.exit('API kalit yo\'q. PowerShell: $env:UZBEKVOICE_API_KEY="kalitingiz"  yoki  --kalit KALIT')

    xatolar = 0
    for n in raqamlar:
        text = jumla(n)
        try:
            if args.xizmat == "uzbekvoice":
                out = uzbekvoice(text, papka / str(n), args.kalit, args.ovoz or "lola", args.endpoint)
            else:
                out = asyncio.run(edge(text, papka / str(n), args.ovoz or "uz-UZ-MadinaNeural"))
            print(f"{n:>3}  {out.name:<8} {text}")
        except Exception as e:  # noqa: BLE001
            xatolar += 1
            print(f"{n:>3}  XATO: {e}")
            if args.faqat or xatolar >= 3:
                sys.exit("To'xtatildi. Yuqoridagi xatoni tekshiring (kalit, --ovoz nomi yoki --endpoint).")
    print(f"\nTayyor: {papka}. Endi: git add frontend/public/sounds/uz && git commit -m \"TV ovozlari\" && git push")


if __name__ == "__main__":
    main()
