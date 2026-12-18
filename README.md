# Radar ogohlantirish — Toshkent

Yo'l kameralari va radarlariga yaqinlashganda ovoz bilan ogohlantiradigan veb-ilova (PWA).
GPS va kameralar bazasi asosida ishlaydi. Radar signalini bo'g'maydi, faqat ogohlantiradi.

## Imkoniyatlar
- Xaritada kameralar ko'rinadi (OpenStreetMap).
- Tezligingiz GPS orqali katta raqamda ko'rsatiladi.
- Kameraga yaqinlashganda signal chalinadi va ovozli xabar beriladi. Masofa tezlikka qarab 300–900 m oralig'ida bo'ladi.
- Cheklovdan oshib ketsangiz, tezlik qizil rangga kiradi va qo'shimcha signal chalinadi.
- Faqat oldingizdagi kameralar hisobga olinadi, orqada qolganlari e'tiborsiz qoldiriladi.
- Kamera qo'shish: "Shu yerda kamera" (turgan joyingizda) yoki "Xaritadan" (xaritani bosib).
- Menyu orqali OpenStreetMap'dan Toshkent kameralarini yuklash mumkin.
- Bazani JSON faylga saqlash yoki fayldan yuklash mumkin.
- Sinov rejimi: mashinada yurmasdan, xaritani bosib tekshirish uchun.
- Ilova ishlayotganda ekran o'chmaydi. Uni telefonga ilova sifatida o'rnatish ham mumkin.

## Telefonda ishga tushirish (GitHub Pages, bepul)
GPS faqat **https** manzilda ishlaydi, shuning uchun ilovani hostingga joylash kerak:
1. github.com'da yangi repozitoriy oching (masalan, `radar-tashkent`).
2. Shu papkadagi barcha fayllarni yuklang.
3. Settings → Pages → Branch: `main` → Save.
4. 1–2 daqiqadan keyin manzil tayyor bo'ladi: `https://elbekruzimatov5255-ship-it.github.io/radar-tashkent/`.
5. Telefonda Chrome yoki Safari'da oching. Menyudan "Bosh ekranga qo'shish"ni tanlang.

Kompyuterda sinab ko'rish uchun: `python3 -m http.server 8000`, keyin brauzerda `http://localhost:8000` ni oching.

## Muhim
- Baza bo'sh holda boshlanadi. Uni OSM'dan yuklang yoki kameralarni o'zingiz qo'shing. Ma'lumotlar telefon brauzerida saqlanadi.
- Ilova faqat yordamchi vosita. Tezlik cheklovlariga har doim rioya qiling.
