import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import MapView, { Callout, Marker, Region } from 'react-native-maps';
import * as Location from 'expo-location';

type Store = {
  id: string;
  retailerName: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceMeters?: number | null;
};

type MapOffer = {
  store: Store;
  product?: { name?: string; brand?: string | null; packageQuantity?: number | null; packageUnit?: string | null };
  price?: { amount?: number; currency?: string; unitAmount?: number | null; unit?: string | null };
  source: { id: string; name: string; url?: string | null };
  checkedAt: string;
  comparisonStatus: 'comparable' | 'conditional' | 'not_comparable' | 'unknown';
};

type SearchResponse = {
  requestId: string;
  checkedAt: string;
  query: { text: string };
  results: MapOffer[];
  sources: Array<{ sourceId: string; name: string; status: string }>;
  completeness: 'complete' | 'partial' | 'unavailable';
};

const MILAN: Region = {
  latitude: 45.4642,
  longitude: 9.19,
  latitudeDelta: 0.075,
  longitudeDelta: 0.075,
};

const API_BASE_URL = String(process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

export default function App() {
  const [query, setQuery] = useState('');
  const [radiusKm, setRadiusKm] = useState(5);
  const [region, setRegion] = useState<Region>(MILAN);
  const [results, setResults] = useState<MapOffer[]>([]);
  const [selected, setSelected] = useState<MapOffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('Cerca un prodotto per confrontare i prezzi nei supermercati vicini.');
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [completeness, setCompleteness] = useState<SearchResponse['completeness'] | null>(null);

  const markerResults = useMemo(() => results.filter((item) =>
    Number.isFinite(item.store.latitude) && Number.isFinite(item.store.longitude)
  ), [results]);

  async function useMyLocation() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setMessage('Posizione non autorizzata. Puoi comunque cercare nell’area di Milano o spostare la mappa.');
        return;
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setRegion({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        latitudeDelta: 0.045,
        longitudeDelta: 0.045,
      });
      setMessage('Area di ricerca aggiornata. Cerca un prodotto.');
    } catch {
      setMessage('Non è stato possibile rilevare la posizione. Puoi spostare la mappa manualmente.');
    }
  }

  async function search() {
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 2) {
      setMessage('Inserisci almeno due caratteri per cercare un prodotto.');
      return;
    }
    if (!API_BASE_URL) {
      setMessage('Backend non configurato: imposta EXPO_PUBLIC_API_BASE_URL nell’ambiente di build.');
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    setSelected(null);
    setResults([]);
    setCheckedAt(null);
    setCompleteness(null);
    setMessage('Interrogazione live delle fonti in corso…');

    const params = new URLSearchParams({
      query: normalizedQuery,
      lat: String(region.latitude),
      lon: String(region.longitude),
      radiusKm: String(radiusKm),
      sort: 'price',
      limit: '50',
    });

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/offers/map?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setMessage(body?.message ?? `Ricerca non disponibile (HTTP ${response.status}).`);
        return;
      }
      const data = body as SearchResponse;
      setResults(Array.isArray(data.results) ? data.results : []);
      setCheckedAt(data.checkedAt ?? null);
      setCompleteness(data.completeness ?? 'unavailable');
      setMessage(data.results?.length
        ? `${data.results.length} risultati ricevuti dalle fonti interrogate.`
        : 'Nessun prezzo verificabile per questa ricerca e area.');
    } catch {
      setMessage('Backend non raggiungibile. Verifica la connessione e riprova.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.logo}><Text style={styles.logoText}>T</Text></View>
          <View>
            <Text style={styles.brand}>teresia</Text>
            <Text style={styles.tagline}>Il navigatore dei prezzi</Text>
          </View>
        </View>
        <Pressable onPress={useMyLocation} style={styles.locationButton}>
          <Text style={styles.locationButtonText}>◎ La mia posizione</Text>
        </Pressable>
      </View>

      <View style={styles.searchPanel}>
        <View style={styles.searchInputWrap}>
          <Text style={styles.searchIcon}>⌕</Text>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            returnKeyType="search"
            placeholder="Cerca un prodotto, una marca…"
            placeholderTextColor="#8A929D"
            style={styles.searchInput}
            accessibilityLabel="Cerca un prodotto"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} accessibilityLabel="Cancella ricerca">
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>
        <Pressable onPress={search} disabled={loading} style={[styles.searchButton, loading && styles.disabled]}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.searchButtonText}>Cerca prezzi</Text>}
        </Pressable>
      </View>

      <View style={styles.mapContainer}>
        <MapView
          style={StyleSheet.absoluteFill}
          region={region}
          onRegionChangeComplete={setRegion}
          showsUserLocation={false}
          showsMyLocationButton={false}
          toolbarEnabled={false}
        >
          {markerResults.map((item) => (
            <Marker
              key={`${item.source.id}-${item.store.id}`}
              coordinate={{ latitude: item.store.latitude, longitude: item.store.longitude }}
              onPress={() => setSelected(item)}
            >
              <View style={[styles.priceMarker, selected?.store.id === item.store.id && styles.selectedMarker]}>
                <Text style={styles.priceMarkerText}>
                  {typeof item.price?.amount === 'number' ? `€${item.price.amount.toFixed(2)}` : 'Prezzo n/d'}
                </Text>
              </View>
              <Callout onPress={() => setSelected(item)}>
                <View style={styles.callout}>
                  <Text style={styles.calloutTitle}>{item.store.retailerName}</Text>
                  <Text>{item.store.name}</Text>
                  <Text>{item.store.address}</Text>
                </View>
              </Callout>
            </Marker>
          ))}
        </MapView>
        {markerResults.length === 0 && (
          <View style={styles.mapHint}>
            <Text style={styles.mapHintTitle}>Trova il prezzo migliore</Text>
            <Text style={styles.mapHintText}>Cerca un prodotto per visualizzare i prezzi verificati sulla mappa.</Text>
          </View>
        )}
        <View style={styles.mapFooter}>
          <Text style={styles.mapFooterText}>Raggio</Text>
          {[2, 5, 10, 20].map((value) => (
            <Pressable key={value} onPress={() => setRadiusKm(value)} style={[styles.radiusOption, radiusKm === value && styles.radiusSelected]}>
              <Text style={[styles.radiusText, radiusKm === value && styles.radiusSelectedText]}>{value} km</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={styles.resultsPanel}>
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>Prezzi nei dintorni</Text>
          <Text style={styles.liveLabel}>LIVE</Text>
        </View>
        {loading ? (
          <View style={styles.statusRow}><ActivityIndicator color="#147A52" /><Text style={styles.statusText}>{message}</Text></View>
        ) : selected ? (
          <View>
            <Text style={styles.storeName}>{selected.store.retailerName} · {selected.store.name}</Text>
            <Text style={styles.storeAddress}>{selected.store.address}</Text>
            <Text style={styles.selectedPrice}>
              {typeof selected.price?.amount === 'number' ? `€ ${selected.price.amount.toFixed(2)}` : 'Prezzo non disponibile'}
            </Text>
            <Text style={styles.sourceText}>Fonte: {selected.source.name} · verificato {new Date(selected.checkedAt).toLocaleString()}</Text>
          </View>
        ) : (
          <Text style={styles.statusText}>{message}</Text>
        )}
        {checkedAt && (
          <Text style={styles.sourceText}>
            Verifica: {new Date(checkedAt).toLocaleString()} · copertura: {completeness ?? 'n/d'}
          </Text>
        )}
        {results.length > 0 && (
          <View style={styles.resultList}>
            {results.slice(0, 3).map((item) => (
              <Pressable key={`${item.source.id}-${item.store.id}`} onPress={() => setSelected(item)} style={styles.resultItem}>
                <View style={styles.resultCopy}>
                  <Text style={styles.storeName}>{item.store.retailerName}</Text>
                  <Text style={styles.storeAddress}>{item.store.name} · {item.store.address}</Text>
                </View>
                <Text style={styles.resultPrice}>
                  {typeof item.price?.amount === 'number' ? `€ ${item.price.amount.toFixed(2)}` : '—'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      <Text style={styles.footer}>I prezzi vengono richiesti al backend a ogni ricerca. Nessuna offerta è salvata sul dispositivo.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F6F8F7', paddingTop: Platform.OS === 'android' ? 28 : 54 },
  header: { paddingHorizontal: 18, paddingBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#137A50', alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#FFFFFF', fontSize: 25, fontWeight: '800' },
  brand: { color: '#173B2C', fontSize: 24, fontWeight: '800', letterSpacing: -0.8 },
  tagline: { color: '#758178', fontSize: 11, marginTop: -2 },
  locationButton: { backgroundColor: '#E8F2EC', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  locationButtonText: { color: '#176341', fontWeight: '700', fontSize: 11 },
  searchPanel: { paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', gap: 8 },
  searchInputWrap: { flex: 1, minHeight: 48, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E1E8E3', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  searchIcon: { fontSize: 25, color: '#758178', marginRight: 7 },
  searchInput: { flex: 1, color: '#1D2D24', fontSize: 14, paddingVertical: 10 },
  clearText: { fontSize: 23, color: '#87938B', paddingHorizontal: 5 },
  searchButton: { backgroundColor: '#137A50', minWidth: 104, borderRadius: 14, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 13 },
  disabled: { opacity: 0.65 },
  searchButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  mapContainer: { flex: 1, minHeight: 240, marginHorizontal: 10, borderRadius: 22, overflow: 'hidden', backgroundColor: '#E8EFEB' },
  mapHint: { position: 'absolute', top: '36%', alignSelf: 'center', maxWidth: 250, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center' },
  mapHintTitle: { fontWeight: '800', color: '#173B2C', fontSize: 15 },
  mapHintText: { color: '#66736B', fontSize: 12, textAlign: 'center', marginTop: 5, lineHeight: 17 },
  mapFooter: { position: 'absolute', bottom: 10, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 13, paddingHorizontal: 9, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  mapFooterText: { color: '#45554B', fontSize: 10, fontWeight: '800', marginRight: 2 },
  radiusOption: { borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: '#EEF2EF' },
  radiusSelected: { backgroundColor: '#137A50' },
  radiusText: { color: '#536158', fontSize: 10, fontWeight: '700' },
  radiusSelectedText: { color: '#FFFFFF' },
  priceMarker: { backgroundColor: '#147A52', borderRadius: 16, borderWidth: 2, borderColor: '#FFFFFF', paddingHorizontal: 9, paddingVertical: 6, elevation: 3 },
  selectedMarker: { backgroundColor: '#D68B17' },
  priceMarkerText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12 },
  callout: { minWidth: 150, gap: 3, padding: 3 },
  calloutTitle: { fontWeight: '800', color: '#173B2C' },
  resultsPanel: { backgroundColor: '#FFFFFF', marginTop: 10, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 12, borderTopLeftRadius: 22, borderTopRightRadius: 22, minHeight: 130 },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  resultsTitle: { color: '#20382B', fontSize: 15, fontWeight: '800' },
  liveLabel: { color: '#137A50', backgroundColor: '#E7F4EC', fontSize: 10, fontWeight: '900', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 9 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  statusText: { color: '#69766E', fontSize: 12, lineHeight: 18 },
  storeName: { color: '#24392D', fontSize: 13, fontWeight: '800' },
  storeAddress: { color: '#77837B', fontSize: 11, marginTop: 3 },
  selectedPrice: { color: '#137A50', fontWeight: '900', fontSize: 24, marginTop: 5 },
  sourceText: { color: '#8A948E', fontSize: 9, marginTop: 5 },
  resultList: { marginTop: 8 },
  resultItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E8ECE9', paddingVertical: 8 },
  resultCopy: { flex: 1, paddingRight: 10 },
  resultPrice: { color: '#137A50', fontWeight: '900', fontSize: 16 },
  footer: { textAlign: 'center', color: '#8A948E', fontSize: 9, paddingHorizontal: 14, paddingVertical: 6 },
});
