"""
TV ovozli e'lonlari: 1–100 gacha har bir raqam uchun tabiiy o'zbekcha ovoz.
Har bir fayl to'liq jumla: "Navbat raqami o'n uch. Iltimos, kiring."

Ishga tushirish (internet bor kompyuterda, loyiha papkasida):
    pip install edge-tts
    python scripts/tv-ovoz-yaratish.py

Natija: frontend/public/sounds/uz/1.mp3 ... 100.mp3
Ovozni almashtirish: --ovoz uz-UZ-SardorNeural (erkak) yoki uz-UZ-MadinaNeural (ayol, standart).
"""
import argparse
import asyncio
import pathlib

import edge_tts

BIRLIK = ["", "bir", "ikki", "uch", "toʻrt", "besh", "olti", "yetti", "sakkiz", "toʻqqiz"]
ONLIK = ["", "oʻn", "yigirma", "oʻttiz", "qirq", "ellik", "oltmish", "yetmish", "sakson", "toʻqson"]


def soz(n: int) -> str:
    """1..100 -> o'zbekcha so'z bilan (13 -> "oʻn uch")."""
    if n == 100:
        return "yuz"
    return " ".join(p for p in (ONLIK[n // 10], BIRLIK[n % 10]) if p)


async def yarat(papka: pathlib.Path, ovoz: str, tezlik: str) -> None:
    papka.mkdir(parents=True, exist_ok=True)
    for n in range(1, 101):
        matn = f"Navbat raqami {soz(n)}. Iltimos, kiring."
        fayl = papka / f"{n}.mp3"
        await edge_tts.Communicate(matn, ovoz, rate=tezlik).save(str(fayl))
        print(f"{n:>3}.mp3  —  {matn}")
    print(f"\nTayyor: {papka} (100 ta fayl). Endi git push qiling.")


def main() -> None:
    ap = argparse.ArgumentParser(description="TV navbat ovozlarini yaratish")
    ap.add_argument("--ovoz", default="uz-UZ-MadinaNeural", help="uz-UZ-MadinaNeural yoki uz-UZ-SardorNeural")
    ap.add_argument("--tezlik", default="-5%", help="Gapirish tezligi, masalan -10%% yoki +0%%")
    args = ap.parse_args()
    papka = pathlib.Path(__file__).resolve().parent.parent / "frontend" / "public" / "sounds" / "uz"
    asyncio.run(yarat(papka, args.ovoz, args.tezlik))


if __name__ == "__main__":
    main()
