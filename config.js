/* Panel ayarları. Yalnız bu dosyayı değiştirmek yeterli. */
window.PANEL_CONFIG = {
  version: '1.0.0',

  /* Spotify Developer uygulamasının Client ID'si. Gizli değildir.
     Client secret buraya ya da başka bir dosyaya ASLA konmaz (PKCE akışı secret istemez). */
  spotifyClientId: '',

  /* Geliştirici panelindeki Redirect URI ile birebir aynı olmalı.
     Boş bırakılırsa sayfanın kendi adresi kullanılır (https://sozcelyk.github.io/). */
  spotifyRedirectUri: '',

  /* Spotify'da cihaz listesinde görünecek oynatıcı adı. */
  playerName: 'T10F Panel'
};
