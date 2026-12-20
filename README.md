# Araç Paneli (T10F)

Araç tarayıcısı için tek sayfalık, koyu, dokunmatik panel: **WhatsApp Web** kısayolu, **Spotify Lite** oynatıcısı ve **Cihaz testi**.
Düz HTML/CSS/JS; derleme yok. Veri toplamaz, sunucuya bir şey göndermez.

- `index.html` · `app.css` · `app.js` · `config.js` (tek ayar dosyası)
- `test/run.js` · yerel uçtan uca test (`node test/run.js`, Playwright gerekir)

## Yeni kısayol eklemek
`index.html` içinde bir `<a class="tile">` bloğunu kopyala, `href`, başlık ve ikonu değiştir. Kutular ekrana göre kendiliğinden dizilir.

## Spotify kurulumu
1. developer.spotify.com → Create app → Web API ve Web Playback SDK seçili.
2. Redirect URI: sayfanın tam adresi (ör. `https://sozcelyk.github.io/`), sonunda `/` ile.
3. Client ID'yi `config.js` içindeki `spotifyClientId` alanına yaz. Client secret hiçbir dosyaya konmaz (PKCE).
4. Premium hesap gerekir.

## İndirme testi

Cihaz testi ekranında iki bağlantı var: `indir/deneme.txt` ve `indir/t10f-deneme.apk`. Araç tarayıcısının dosya indirip indiremediğini ve APK kurulumuna izin verip vermediğini gösterir. APK hiçbir izin istemez, açılınca yalnız "APK kuruldu ve açıldı" yazar (paket `com.selmanozcelik.t10fdeneme`). Kaynağı `test/apk/`, yeniden derlemek için `test/apk/build.sh`.

## Geri alma
Önceki sürüme dönmek için `git revert <commit>` ve push. Yayını tamamen kapatmak için depo ayarlarından Pages'i kapat ya da depoyu sil.
