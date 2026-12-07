# TV ovozli e'lon fayllari (o'zbekcha)

Raqam chaqirilganda televizor: "ding-dong" (sintez) -> `<raqam>.mp3` (yoki `.wav`):

    23 -> "Yigirma uchinchi navbat egasi, qabulga keling."

Fayllarni UzbekVoice orqali yaratish (loyiha papkasida, PowerShell):

    $env:UZBEKVOICE_API_KEY="kalitingiz"
    python scripts/tv-ovoz-yaratish.py --faqat 23     # avval bittasini sinab, eshitib ko'ring
    python scripts/tv-ovoz-yaratish.py                # 1..100 hammasi

Ovoz: Lola (standart). Boshqasi: `--ovoz <model nomi>`.
Jumlalarni oldindan ko'rish: `python scripts/tv-ovoz-yaratish.py --korsat`

Fayl bo'lmasa — televizorning o'z ovozi bilan aytiladi (o'zbekcha bo'lmasa, ruscha).
