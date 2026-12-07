# TV ovozli e'lon fayllari (o'zbekcha)

Raqam chaqirilganda televizor: "ding-dong" (sintez, fayl kerak emas) -> `<raqam>.mp3`:
"Navbat raqami o'n uch. Iltimos, kiring."

Fayllarni yaratish (internet bor kompyuterda, loyiha papkasida):

    pip install edge-tts
    python scripts/tv-ovoz-yaratish.py

100 ta fayl (`1.mp3` … `100.mp3`) shu papkaga tushadi — keyin `git push`.
Erkak ovozi kerak bo'lsa: `python scripts/tv-ovoz-yaratish.py --ovoz uz-UZ-SardorNeural`

Fayl bo'lmasa — televizorning o'z ovozi bilan aytiladi (o'zbekcha ovoz bo'lmasa, ruscha).
