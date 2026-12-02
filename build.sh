#!/usr/bin/env bash
# Membangun assets/app.css (Tailwind + font lokal) dan menyalin index.html ke 404.html.
# Jalankan setiap selesai mengubah index.html (terutama jika menambah class Tailwind baru):
#   npm i -D tailwindcss@3 && bash build.sh
set -euo pipefail
cd "$(dirname "$0")"
npx tailwindcss@3 -c tailwind.config.js -i src/input.css -o assets/.tw.css --minify
cat src/fonts.css assets/.tw.css > assets/app.css
rm -f assets/.tw.css
cp index.html 404.html
echo "OK: assets/app.css $(wc -c < assets/app.css) bytes, 404.html disalin dari index.html"
