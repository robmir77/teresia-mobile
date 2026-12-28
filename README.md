# Teresia Mobile

App Expo / React Native per la ricerca prodotto e confronto dei prezzi su mappa.

## Requisiti

- Node.js 22.13+
- Expo SDK 58
- React Native 0.88
- Android Studio per Android; Xcode su macOS per iOS

## Cartografia

- Rendering nativo tramite MapLibre React Native.
- Cartografia vettoriale OpenFreeMap (stile Positron), basata su OpenStreetMap.
- Nessuna API key o account di fatturazione richiesti per l'istanza pubblica OpenFreeMap.
- Attribution MapLibre/OpenMapTiles/OpenStreetMap gestita dal renderer.
- Il servizio pubblico OpenFreeMap è best-effort, senza SLA; per un servizio commerciale con SLA andrà valutata in futuro un'istanza dedicata o un provider contrattualizzato.
- Non usare i tile pubblici standard di OpenStreetMap (`tile.openstreetmap.org`) come fallback.

## Configurazione

Copiare `.env.example` in `.env` e impostare:
- `EXPO_PUBLIC_API_BASE_URL`: URL del backend Teresia.

Non è necessaria alcuna chiave Google Maps.

## Avvio e build nativa

```bash
npm install
npx expo install --fix
npm run typecheck
npm run doctor
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

MapLibre include codice nativo: Expo Go non è supportato. Dopo aver aggiunto o aggiornato la libreria è necessario rigenerare il progetto nativo ed eseguire una nuova build.

## Regole dati

L'app non salva offerte o prezzi promozionali in storage locale. Ogni ricerca chiama il backend; in caso di errore mostra lo stato e non ripropone risultati precedenti.
