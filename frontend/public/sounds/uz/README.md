# TV ovozli e'lon fayllari (o'zbekcha)

Televizor raqam chaqirilganda avval "ding-dong" chaladi (fayl kerak emas — brauzerda sintez qilinadi),
keyin shu papkadagi fayllarni ketma-ket o'ynaydi:

    navbat.mp3   ->   <raqam>.mp3   ->   kiring.mp3
    "Navbat raqami"   "o'n uch"         "Iltimos, kiring"

Kerakli fayllar (jami 102 ta, MP3, mono, 44.1 kHz, har biri 0.5–1.5 soniya, boshida/oxirida jimlik qoldirmang):

| Fayl          | Aytiladigan matn            |
|---------------|-----------------------------|
| navbat.mp3    | Navbat raqami               |
| 1.mp3         | bir                         |
| 2.mp3         | ikki                        |
| …             | …                           |
| 13.mp3        | o'n uch                     |
| …             | …                           |
| 100.mp3       | yuz                         |
| kiring.mp3    | Iltimos, shifokor xonasiga kiring |

Fayl bo'lmasa — xato bermaydi, faqat "ding-dong" chalinadi.
Fayllarni shu papkaga qo'yib, `main` ga push qilsangiz yetarli (frontend qayta quriladi).
