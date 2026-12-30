import type { CapacitorConfig } from '@capacitor/cli';

// Atenção: o appId identifica o app no Android/iOS. Trocar depois de instalado
// faz o celular tratar como outro app (os dados não migram).
const config: CapacitorConfig = {
  appId: 'com.auctoritas.app',
  appName: 'Auctoritas',
  webDir: 'dist',
  android: {
    // Deixa o WebView inspecionável via chrome://inspect nas builds de teste.
    webContentsDebuggingEnabled: true,
  },
  plugins: {
    // Requisições HTTP pelo lado nativo: baixar extensões (catálogo e URL de
    // desenvolvimento na rede local) sem bloqueios de CORS/conteúdo misto.
    CapacitorHttp: { enabled: true },
  },
};

export default config;
