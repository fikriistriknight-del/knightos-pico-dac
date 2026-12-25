# Skema aman TDA1308 -> ADC Pico

## Komponen
- 2x kapasitor 1 uF (film atau keramik, tanpa polaritas)
- 2x resistor 47 k
- 4x resistor 100 k
- 2x kapasitor 220 pF

## Rangkaian (buat dua: KIRI ke GP26, KANAN ke GP27)

    Output TDA1308 --||---[47k]---+----------+----------+------ GP26 / GP27
    (paralel dgn      1uF         |          |          |
     jack headphone)            [100k]     [100k]    [220pF]
                                  |          |          |
                              3V3(OUT)     AGND       AGND
                              (pin 36)    (pin 33)   (pin 33)

- GP26 = pin fisik 31, GP27 = pin fisik 32.
- Tegangan (VSYS, GP29) sudah tersambung di dalam Pico. Tidak perlu kabel. Hanya Pico biasa, BUKAN Pico W.

## WAJIB dicek dengan multimeter SEBELUM menyambung ke GP26/GP27
1. **Ground modul TDA1308.** Mode beep, kabel dicabut: GND jack output harus nyambung ke GND catu daya modul.
   Kalau tidak nyambung (modul pakai "virtual ground"), JANGAN lanjut; skema ini tidak cocok.
2. Modul diberi daya 3,3-5 V saja, ground-nya disatukan dengan Pico.
3. Nyalakan, ukur titik sambungan (yang akan masuk GP26/GP27) ke GND: harus sekitar **1,6-1,7 V**.
4. Putar musik keras: tegangan DC tetap di sekitar itu, dan tidak pernah di atas 3,3 V.

## Cara pakai di web
1. Panel "Knight Audio Detection" -> Deteksi: ON.
2. Putar musik (biar stream aktif), volume HP sedang, Bit-Perfect mati, lalu tekan Kalibrasi.
   Lepas headphone dari telinga: nada uji terdengar.
3. Pengaturan disimpan di browser dan dikirim lagi saat tersambung. Tanpa web, setelah cabut-colok deteksi kembali MATI.

## Anti bunyi letup
Firmware hanya bisa menaikkan/menurunkan suara halus saat stream mulai dan berhenti. Letup saat **kabel dicabut**
terjadi karena daya hilang, jadi butuh hardware: pin **XSMT** PCM5102A dikendalikan dari VBUS 5 V lewat pembagi
tegangan (cara di datasheet PCM5102A, "external undervoltage protection"), atau relay mute dengan tunda di keluaran
TDA1308. Cek dulu jumper XSMT di modulmu sebelum mengubah apa pun.

## Pembatas kencang (otomatis turunkan gain)
1. Deteksi ON, putar musik, atur volume sampai terasa **nyaman**.
2. Tunggu 3 detik, tekan **Jadikan volume sekarang batas**.
3. Naikkan volume HP: dalam beberapa detik angka "gain diturunkan" muncul dan suara kembali turun.

Ini bukan pelindung instan (butuh beberapa detik) dan bukan pengukur dB di telinga. Ganti headphone = atur ulang batas.
Kalau modul TDA1308 punya potensio dan diputar setelah titik ukur, perubahannya tidak terbaca.
