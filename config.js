/* Panel ayarları. Yalnız bu dosyayı değiştirmek yeterli. */
window.PANEL_CONFIG = {
  version: '1.0.1',

  /* Spotify Developer uygulamasının Client ID'si. Gizli değildir.
     Client secret buraya ya da başka bir dosyaya ASLA konmaz (PKCE akışı secret istemez). */
  spotifyClientId: '5f46e38cb8af4f8eb42e7a0bf31ac738',

  /* Geliştirici panelindeki Redirect URI ile birebir aynı olmalı.
     Boş bırakılırsa sayfanın kendi adresi kullanılır (https://sozcelyk.github.io/). */
  spotifyRedirectUri: '',

  /* Spotify'da cihaz listesinde görünecek oynatıcı adı. */
  playerName: 'T10F Panel'
};
