# Teresia Mobile

App Expo / React Native per la ricerca prodotto e confronto dei prezzi su mappa.

## Requisiti

- Node.js 22.13+
- Expo SDK 58
- Android Studio per Android; Xcode su macOS per iOS

## Configurazione

Copiare `.env.example` in `.env` e impostare:
- `EXPO_PUBLIC_API_BASE_URL`: URL del backend Teresia.
- `GOOGLE_MAPS_ANDROID_API_KEY`: chiave Google Maps Android con restrizioni per package/firma.

## Avvio

```bash
npm install
npx expo install --fix
npm run start
```

## Regole dati

L'app non salva offerte o prezzi promozionali in storage locale. Ogni ricerca chiama il backend; in caso di errore mostra lo stato e non ripropone risultati precedenti.
