# Dokumentasi Project Musang 3D

## A. Nama Kelompok
| Nama | NRP |
|------|-----|
| Muhammad Farhan Nugroho | 5022531192 |
| Muhammad Daffa Rizky Sutrisno | 5025231207 |

## B. Objek yang Dibuat
Model 3D Musang (Asian Palm Civet) yang dapat dianimasikan dengan kontrol interaktif untuk berbagai bagian tubuhnya.

## C. Foto Objek Asli
![Musang Asli](doksli.jpeg)
<!-- Tambahkan foto musang asli di sini -->

## D. Video Objek Asli
<!-- Tambahkan link video musang di sini -->
[Link Video Musang](https://drive.google.com/file/d/125njXPqOuflgXP6WwTAyerFB3Sw5OIuy/view?usp=sharing)

## E. Halaman Canvas Aplikasi

### Perbandingan Model 3D dengan Objek Asli
| Model 3D | Musang Asli |
|----------|-------------|
| <img src="TampilanAplikasi.png" width="400" height="300" alt="Model 3D"> | <img src="doksli.jpeg" width="400" height="300" alt="Musang Asli"> |

## F. Desain Tree Hubungan Antar Objek
```
torso (ID: 0)
├── head (ID: 1)
├── frontLeftUpperLeg (ID: 2)
│   └── frontLeftLowerLeg (ID: 3)
├── frontRightUpperLeg (ID: 4)
│   └── frontRightLowerLeg (ID: 5)
├── backLeftUpperLeg (ID: 6)
│   └── backLeftLowerLeg (ID: 7)
├── backRightUpperLeg (ID: 8)
│   └── backRightLowerLeg (ID: 9)
└── tailBase (ID: 10)
    └── tailMid (ID: 11)
        └── tailTip (ID: 13)
```

### Penjelasan Struktur:
- Torso adalah parent utama yang menjadi pusat gerakan seluruh model
- Head terhubung langsung ke torso dan memiliki kontrol rotasi independen
- Setiap kaki terdiri dari dua segmen (upper dan lower) yang terhubung
- Ekor memiliki tiga segmen yang terhubung secara berurutan
- Setiap bagian dapat dirotasi menggunakan slider kontrol di interface
