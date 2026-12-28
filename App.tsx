import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { colors } from './src/theme/tokens';
import { ActionButton, BrandMark, ChoiceChip, InlineStatus, StatusTag, StoreResultCard } from './src/components/ui';

type Store = {
  id: string;
  retailerName: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceMeters?: number | null;
  distanceType?: 'straight_line' | 'route' | null;
  imageUrl?: string | null;
  municipality?: string | null;
};

type MapOffer = {
  store: Store;
  distanceMeters?: number | null;
  distanceType?: 'straight_line' | 'route' | null;
  product?: { name?: string; brand?: string | null; packageQuantity?: number | null; packageUnit?: string | null };
  price?: { amount?: number; currency?: string; unitAmount?: number | null; unit?: string | null };
  source: { id: string; name: string; url?: string | null };
  checkedAt: string;
  comparisonStatus: 'comparable' | 'conditional' | 'not_comparable' | 'unknown';
};

type NearbyStoresResponse = { items: Store[] };
type StoreDetailResponse = { store: Store; phone?: string | null; website?: string | null };

type SearchResponse = {
  requestId: string;
  checkedAt: string;
  query: { text: string };
  results: MapOffer[];
  sources: Array<{ sourceId: string; name: string; status: string }>;
  completeness: 'complete' | 'partial' | 'unavailable';
};

type MapRegion = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };

const MAP_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const MILAN: MapRegion = {
  latitude: 45.4642,
  longitude: 9.19,
  latitudeDelta: 0.075,
  longitudeDelta: 0.075,
};

const API_BASE_URL = String(process.env.EXPO_PUBLIC_API_BASE_URL ?? '').replace(/\/$/, '');

type SearchSort = 'price' | 'unitPrice' | 'distance';

function distanceBetweenMeters(from: { latitude: number; longitude: number }, to: { latitude: number; longitude: number }): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const earthRadiusMeters = 6371000;
  const deltaLatitude = radians(to.latitude - from.latitude);
  const deltaLongitude = radians(to.longitude - from.longitude);
  const a = Math.sin(deltaLatitude / 2) ** 2 + Math.cos(radians(from.latitude)) * Math.cos(radians(to.latitude)) * Math.sin(deltaLongitude / 2) ** 2;
  return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistance(meters: number): string {
  if (meters < 1000) return Math.round(meters / 10) * 10 + ' m';
  return (meters / 1000).toLocaleString('it-IT', { maximumFractionDigits: 1 }) + ' km';
}

function formatMoney(amount: number, currency = 'EUR'): string {
  try {
    return new Intl.NumberFormat('it-IT', { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return amount.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ' + currency;
  }
}

function formatPackageQuantity(quantity?: number | null, unit?: string | null): string | null {
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 || !unit) return null;
  return quantity.toLocaleString('it-IT', { maximumFractionDigits: 3 }) + ' ' + unit;
}

function formatUnitPrice(amount?: number | null, unit?: string | null, currency = 'EUR'): string | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || !unit) return null;
  return formatMoney(amount, currency) + ' ' + unit.replace(/^€\s*/, '');
}

function StoreAvatar({ name, imageUrl, size = 44 }: { name: string; imageUrl?: string | null; size?: number }) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials = name.trim().slice(0, 1).toLocaleUpperCase('it-IT') || 'S';
  return (
    <View style={[styles.storeAvatar, { width: size, height: size, borderRadius: size * 0.28 }]}>
      {imageUrl && !imageFailed ? (
        <Image source={{ uri: imageUrl }} style={{ width: size, height: size, borderRadius: size * 0.28 }} resizeMode='contain' onError={() => setImageFailed(true)} accessibilityLabel={'Immagine ' + name} />
      ) : (
        <Text style={[styles.storeAvatarInitial, { fontSize: size * 0.48 }]}>{initials}</Text>
      )}
    </View>
  );
}

export default function App() {
  const [query, setQuery] = useState('');
  const [radiusKm, setRadiusKm] = useState(5);
  const [region, setRegion] = useState<MapRegion>(MILAN);
  const [cameraRevision, setCameraRevision] = useState(0);
  const [mapError, setMapError] = useState(false);
  const [userLocation, setUserLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [sortMode, setSortMode] = useState<SearchSort>('price');
  const [results, setResults] = useState<MapOffer[]>([]);
  const [nearbyStores, setNearbyStores] = useState<Store[]>([]);
  const [catalogMode, setCatalogMode] = useState(false);
  const [selectedRetailerName, setSelectedRetailerName] = useState<string | null>(null);
  const [selectedCatalogStore, setSelectedCatalogStore] = useState<Store | null>(null);
  const [selectedCatalogDetail, setSelectedCatalogDetail] = useState<StoreDetailResponse | null>(null);
  const [selected, setSelected] = useState<MapOffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestId = useRef(0);
  const [message, setMessage] = useState('Cerca un prodotto per confrontare i prezzi nei supermercati vicini.');
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [completeness, setCompleteness] = useState<SearchResponse['completeness'] | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorRequestId, setErrorRequestId] = useState<string | null>(null);

  const searchOrigin = userLocation ?? { latitude: region.latitude, longitude: region.longitude };
  const resultsWithDistance = useMemo(() => results.map((item) => ({
    ...item,
    calculatedDistanceMeters: typeof item.distanceMeters === 'number' ? item.distanceMeters
      : typeof item.store.distanceMeters === 'number' ? item.store.distanceMeters : distanceBetweenMeters(searchOrigin, item.store),
    calculatedDistanceType: item.distanceType ?? item.store.distanceType ?? 'straight_line',
  })), [results, searchOrigin.latitude, searchOrigin.longitude]);
  const retailerOptions = useMemo(() => Array.from(new Set(nearbyStores.map((store) => store.retailerName))).sort((a, b) => a.localeCompare(b, 'it')), [nearbyStores]);
  const catalogStoresWithDistance = useMemo(() => nearbyStores
    .filter((store) => selectedRetailerName === null || store.retailerName === selectedRetailerName)
    .map((store) => ({
      ...store,
      calculatedDistanceMeters: typeof store.distanceMeters === 'number' ? store.distanceMeters : distanceBetweenMeters(searchOrigin, store),
    })).sort((a, b) => a.calculatedDistanceMeters - b.calculatedDistanceMeters), [nearbyStores, searchOrigin.latitude, searchOrigin.longitude, selectedRetailerName]);
  const unitPriceReference = resultsWithDistance.find((item) =>
    item.comparisonStatus === 'comparable'
    && typeof item.price?.unitAmount === 'number'
    && typeof item.price?.unit === 'string'
  );
  const sortedResults = useMemo(() => [...resultsWithDistance].sort((a, b) => {
    if (sortMode === 'distance') return a.calculatedDistanceMeters - b.calculatedDistanceMeters;
    if (sortMode === 'unitPrice' && unitPriceReference?.price) {
      const isComparableA = a.comparisonStatus === 'comparable'
        && a.price?.unit === unitPriceReference.price.unit
        && (a.price?.currency ?? 'EUR') === (unitPriceReference.price.currency ?? 'EUR')
        && typeof a.price?.unitAmount === 'number';
      const isComparableB = b.comparisonStatus === 'comparable'
        && b.price?.unit === unitPriceReference.price.unit
        && (b.price?.currency ?? 'EUR') === (unitPriceReference.price.currency ?? 'EUR')
        && typeof b.price?.unitAmount === 'number';
      if (isComparableA !== isComparableB) return isComparableA ? -1 : 1;
      if (isComparableA && isComparableB) {
        const unitDifference = (a.price?.unitAmount ?? Number.POSITIVE_INFINITY) - (b.price?.unitAmount ?? Number.POSITIVE_INFINITY);
        if (unitDifference !== 0) return unitDifference;
      }
    }
    const priceA = typeof a.price?.amount === 'number' ? a.price.amount : Number.POSITIVE_INFINITY;
    const priceB = typeof b.price?.amount === 'number' ? b.price.amount : Number.POSITIVE_INFINITY;
    return priceA - priceB;
  }), [resultsWithDistance, sortMode, unitPriceReference]);
  const markerResults = useMemo(() => sortedResults.filter((item) =>
    Number.isFinite(item.store.latitude) && Number.isFinite(item.store.longitude)
  ), [sortedResults]);

  async function useMyLocation() {
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        setMessage('Posizione non autorizzata. Puoi comunque cercare nell’area di Milano o spostare la mappa.');
        return;
      }
      const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setUserLocation({ latitude: current.coords.latitude, longitude: current.coords.longitude });
      setRegion({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
        latitudeDelta: 0.045,
        longitudeDelta: 0.045,
      });
      setCameraRevision((revision) => revision + 1);
      setMessage('Posizione rilevata. La distanza dei supermercati sarà calcolata da qui. Cerca un prodotto.');
    } catch {
      setMessage('Non è stato possibile rilevare la posizione. Puoi spostare la mappa manualmente.');
    }
  }

  function filterCatalogByRetailer(retailerName: string | null) {
    detailRequestId.current += 1;
    setDetailLoading(false);
    setSelectedCatalogStore(null);
    setSelectedCatalogDetail(null);
    setSelectedRetailerName(retailerName);
  }

  async function selectCatalogStore(store: Store) {
    const requestId = ++detailRequestId.current;
    setSelectedCatalogStore(store);
    setSelectedCatalogDetail(null);
    if (!API_BASE_URL) return;
    setDetailLoading(true);
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/stores/${encodeURIComponent(store.id)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) return;
      const detail = await response.json() as StoreDetailResponse;
      if (requestId === detailRequestId.current && detail.store?.id === store.id) setSelectedCatalogDetail(detail);
    } catch {
      // The summary remains usable when optional detail data is unavailable.
    } finally {
      if (requestId === detailRequestId.current) setDetailLoading(false);
    }
  }

  async function searchNearbyStores() {
    if (!API_BASE_URL) {
      setErrorCode('API_NOT_CONFIGURED');
      setErrorRequestId(null);
      setMessage('Backend non configurato: imposta EXPO_PUBLIC_API_BASE_URL nell’ambiente di build.');
      return;
    }
    Keyboard.dismiss();
    setLoading(true);
    setErrorCode(null);
    setErrorRequestId(null);
    setCatalogMode(true);
    setSelectedRetailerName(null);
    setSelected(null);
    detailRequestId.current += 1;
    setDetailLoading(false);
    setSelectedCatalogStore(null);
    setSelectedCatalogDetail(null);
    setResults([]);
    setNearbyStores([]);
    setCheckedAt(null);
    setCompleteness(null);
    setSortMode('distance');
    setMessage('Ricerca dei punti vendita verificati in corso…');
    const params = new URLSearchParams({
      lat: String(searchOrigin.latitude),
      lon: String(searchOrigin.longitude),
      radiusKm: String(radiusKm),
      limit: '50',
    });
    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/stores/nearby?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setErrorCode(typeof body?.code === 'string' ? body.code : `HTTP_${response.status}`);
        setErrorRequestId(typeof body?.requestId === 'string' ? body.requestId : null);
        setMessage(body?.message ?? `Catalogo non disponibile (HTTP ${response.status}).`);
        return;
      }
      const data = body as NearbyStoresResponse;
      const stores = Array.isArray(data.items) ? data.items : [];
      setNearbyStores(stores);
      setMessage(stores.length
        ? `${stores.length} punti vendita verificati nel raggio selezionato.`
        : `Nessun punto vendita verificato entro ${radiusKm} km. Il catalogo è in fase di popolamento.`);
    } catch {
      setErrorCode('NETWORK_ERROR');
      setErrorRequestId(null);
      setMessage('Backend non raggiungibile. Verifica la connessione e riprova.');
    } finally {
      setLoading(false);
    }
  }

  async function search() {
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 2) {
      setErrorCode('INVALID_QUERY');
      setErrorRequestId(null);
      setMessage('Inserisci almeno due caratteri per cercare un prodotto.');
      return;
    }
    if (!API_BASE_URL) {
      setErrorCode('API_NOT_CONFIGURED');
      setErrorRequestId(null);
      setMessage('Backend non configurato: imposta EXPO_PUBLIC_API_BASE_URL nell’ambiente di build.');
      return;
    }

    Keyboard.dismiss();
    setLoading(true);
    setErrorCode(null);
    setErrorRequestId(null);
    setCatalogMode(false);
    setSelectedCatalogStore(null);
    setNearbyStores([]);
    setSelected(null);
    setResults([]);
    setCheckedAt(null);
    setCompleteness(null);
    setMessage('Interrogazione live delle fonti in corso…');

    const params = new URLSearchParams({
      query: normalizedQuery,
      lat: String(searchOrigin.latitude),
      lon: String(searchOrigin.longitude),
      radiusKm: String(radiusKm),
      sort: sortMode,
      limit: '50',
    });

    try {
      const response = await fetch(`${API_BASE_URL}/api/v1/offers/map?${params.toString()}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        setErrorCode(typeof body?.code === 'string' ? body.code : `HTTP_${response.status}`);
        setErrorRequestId(typeof body?.requestId === 'string' ? body.requestId : null);
        setMessage(body?.message ?? `Ricerca non disponibile (HTTP ${response.status}).`);
        return;
      }
      setErrorCode(null);
      setErrorRequestId(null);
      const data = body as SearchResponse;
      setResults(Array.isArray(data.results) ? data.results : []);
      setCheckedAt(data.checkedAt ?? null);
      setCompleteness(data.completeness ?? 'unavailable');
      setMessage(data.results?.length
        ? `${data.results.length} risultati ricevuti dalle fonti interrogate.`
        : 'Nessun prezzo verificabile per questa ricerca e area.');
    } catch {
      setErrorCode('NETWORK_ERROR');
      setErrorRequestId(null);
      setMessage('Backend non raggiungibile. Verifica la connessione e riprova.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Open the demo on the verified store map; price search remains user-initiated.
    if (API_BASE_URL) void searchNearbyStores();
  }, []);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <BrandMark size={44} />
          <View>
            <Text style={styles.brand}>teresia</Text>
            <Text style={styles.tagline}>Il navigatore dei prezzi</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Usa la mia posizione" onPress={useMyLocation} style={styles.locationButton}>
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
            placeholderTextColor={colors.placeholder}
            maxLength={160}
            autoCorrect={false}
            style={styles.searchInput}
            accessibilityLabel="Cerca un prodotto"
            accessibilityHint="Inserisci almeno due caratteri e avvia Cerca prezzi"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} accessibilityLabel="Cancella ricerca">
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.searchActions}>
          <ActionButton label="Cerca prezzi" onPress={search} loading={loading && !catalogMode} disabled={loading} style={styles.searchButton} />
          <ActionButton label="Negozi" variant="secondary" onPress={searchNearbyStores} loading={loading && catalogMode} disabled={loading} style={styles.catalogButton} />
        </View>
      </View>

      <View style={styles.mapContainer}>
        <Map
          style={StyleSheet.absoluteFill}
          mapStyle={MAP_STYLE_URL}
          onRegionDidChange={(event) => {
            const [longitude, latitude] = event.nativeEvent.center;
            setRegion((current) => ({ ...current, latitude, longitude }));
          }}
          onDidFinishLoadingMap={() => setMapError(false)}
          onDidFailLoadingMap={() => setMapError(true)}
        >
          <Camera
            key={cameraRevision}
            initialViewState={{ center: [region.longitude, region.latitude], zoom: 12 }}
          />
          {userLocation ? (
            <Marker
              id="teresia-user-location"
              lngLat={[userLocation.longitude, userLocation.latitude]}
              anchor="center"
            >
              <View style={styles.userLocationMarker} />
            </Marker>
          ) : null}
          {!catalogMode && markerResults.map((item) => (
            <Marker
              key={`${item.source.id}-${item.store.id}`}
              id={`${item.source.id}-${item.store.id}`}
              lngLat={[item.store.longitude, item.store.latitude]}
              onPress={() => setSelected(item)}
              anchor="bottom"
            >
              <View style={[styles.priceMarker, selected?.store.id === item.store.id && styles.selectedMarker]}>
                <Text style={styles.priceMarkerText}>
                  {typeof item.price?.amount === 'number' ? `€${item.price.amount.toFixed(2)}` : 'Prezzo n/d'}
                </Text>
              </View>
            </Marker>
          ))}
          {catalogMode && catalogStoresWithDistance.map((item) => (
            <Marker
              key={item.id}
              id={item.id}
              lngLat={[item.longitude, item.latitude]}
              onPress={() => selectCatalogStore(item)}
              anchor="bottom"
            >
              <View style={styles.storeMarker}><Text style={styles.storeMarkerText}>{item.retailerName}</Text></View>
            </Marker>
          ))}
        </Map>
        {mapError ? (
          <View pointerEvents="none" style={styles.mapError}>
            <Text style={styles.mapErrorText}>Cartografia temporaneamente non disponibile. Puoi continuare a consultare l’elenco dei risultati.</Text>
          </View>
        ) : null}
        {(!catalogMode && markerResults.length === 0) || (catalogMode && catalogStoresWithDistance.length === 0) ? (
          <View style={styles.mapHint}>
            <Text style={styles.mapHintTitle}>{catalogMode ? 'Catalogo in preparazione' : 'Trova il prezzo migliore'}</Text>
            <Text style={styles.mapHintText}>{catalogMode ? message : 'Cerca un prodotto per visualizzare i prezzi verificati sulla mappa.'}</Text>
          </View>
        ) : null}
        <View style={styles.mapFooter}>
          <Text style={styles.mapFooterText}>Raggio</Text>
          {[2, 5, 10, 20].map((value) => (
            <Pressable key={value} accessibilityRole="button" accessibilityLabel={`Raggio di ricerca ${value} chilometri`} accessibilityState={{ selected: radiusKm === value }} onPress={() => setRadiusKm(value)} style={[styles.radiusOption, radiusKm === value && styles.radiusSelected]}>
              <Text style={[styles.radiusText, radiusKm === value && styles.radiusSelectedText]}>{value} km</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView style={styles.resultsPanel} contentContainerStyle={styles.resultsContent} keyboardShouldPersistTaps="handled">
        <View style={styles.resultsHeader}>
          <Text style={styles.resultsTitle}>{catalogMode ? 'Supermercati nei dintorni' : 'Prezzi nei dintorni'}</Text>
          <StatusTag label={catalogMode ? 'CATALOGO' : checkedAt ? 'LIVE' : 'NON DISPONIBILE'} tone={catalogMode || checkedAt ? 'green' : 'orange'} />
        </View>
        <View style={styles.sortRow}>
          <Text style={styles.sortCaption}>Ordina per</Text>
          {!catalogMode && <ChoiceChip label="Prezzo" active={sortMode === 'price'} onPress={() => setSortMode('price')} />}
          <ChoiceChip label="Distanza" active={sortMode === 'distance'} onPress={() => setSortMode('distance')} />
        </View>
        {catalogMode && retailerOptions.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.retailerFilterRow}>
            <ChoiceChip label="Tutte" active={selectedRetailerName === null} onPress={() => filterCatalogByRetailer(null)} />
            {retailerOptions.map((retailer) => (
              <ChoiceChip key={retailer} label={retailer} active={selectedRetailerName === retailer} onPress={() => filterCatalogByRetailer(retailer)} />
            ))}
          </ScrollView>
        ) : null}
        {loading ? (
          <InlineStatus message={message} busy />
        ) : catalogMode && selectedCatalogStore ? (
          <View style={styles.selectedStoreRow}>
            <StoreAvatar name={selectedCatalogStore.retailerName} imageUrl={selectedCatalogStore.imageUrl} size={54} />
            <View style={styles.selectedStoreCopy}>
              <Text style={styles.storeName}>{selectedCatalogStore.retailerName} · {selectedCatalogStore.name}</Text>
              <Text style={styles.storeAddress}>{selectedCatalogStore.address}</Text>
              <Text style={styles.distanceText}>{formatDistance(catalogStoresWithDistance.find((item) => item.id === selectedCatalogStore.id)?.calculatedDistanceMeters ?? distanceBetweenMeters(searchOrigin, selectedCatalogStore))} in linea d’aria</Text>
              {detailLoading && <Text style={styles.sourceText}>Caricamento dettagli…</Text>}
              {selectedCatalogDetail?.store.id === selectedCatalogStore.id && selectedCatalogDetail.phone ? <Text style={styles.storeAddress}>Telefono: {selectedCatalogDetail.phone}</Text> : null}
              {selectedCatalogDetail?.store.id === selectedCatalogStore.id && selectedCatalogDetail.website ? <Text style={styles.storeAddress}>Sito: {selectedCatalogDetail.website}</Text> : null}
            </View>
          </View>
        ) : selected ? (
          <View>
            <View style={styles.selectedStoreRow}>
              <StoreAvatar name={selected.store.retailerName} imageUrl={selected.store.imageUrl} size={54} />
              <View style={styles.selectedStoreCopy}>
                <Text style={styles.storeName}>{selected.store.retailerName} · {selected.store.name}</Text>
                <Text style={styles.storeAddress}>{selected.store.address}</Text>
                <Text style={styles.distanceText}>{formatDistance(resultsWithDistance.find((item) => item.store.id === selected.store.id)?.calculatedDistanceMeters ?? distanceBetweenMeters(searchOrigin, selected.store))} {(selected.distanceType ?? selected.store.distanceType) === 'route' ? 'su percorso' : userLocation ? 'in linea d’aria da te' : 'in linea d’aria dal centro mappa'}</Text>
              </View>
            </View>
            <Text style={styles.sourceText}>Prezzo confezione</Text>
            <Text style={styles.selectedPrice}>
              {typeof selected.price?.amount === 'number' ? formatMoney(selected.price.amount, selected.price.currency) : 'Prezzo non disponibile'}
            </Text>
            {formatPackageQuantity(selected.product?.packageQuantity, selected.product?.packageUnit) ? (
              <Text style={styles.sourceText}>Confezione: {formatPackageQuantity(selected.product?.packageQuantity, selected.product?.packageUnit)}</Text>
            ) : null}
            {formatUnitPrice(selected.price?.unitAmount, selected.price?.unit, selected.price?.currency) ? (
              <Text style={styles.unitPriceText}>Prezzo unitario: {formatUnitPrice(selected.price?.unitAmount, selected.price?.unit, selected.price?.currency)}</Text>
            ) : (
              <Text style={styles.sourceText}>Prezzo unitario non disponibile: quantità o unità non dichiarata o non supportata.</Text>
            )}
            <Text style={styles.sourceText}>Fonte: {selected.source.name} · verificato {new Date(selected.checkedAt).toLocaleString()}</Text>
          </View>
        ) : (
          <InlineStatus message={message} tone={errorCode === 'NO_AUTHORIZED_LIVE_SOURCES' ? 'warning' : errorCode ? 'error' : 'info'} />
        )}
        {errorCode ? (
          <Text style={styles.sourceText}>
            {errorCode}{errorRequestId ? ` · Riferimento ${errorRequestId}` : ''}
          </Text>
        ) : null}
        {checkedAt && (
          <Text style={styles.sourceText}>
            Verifica: {new Date(checkedAt).toLocaleString()} · copertura: {completeness ?? 'n/d'}
          </Text>
        )}
        {catalogMode && !selectedCatalogStore && nearbyStores.length > 0 && (
          <View style={styles.resultList}>
            {catalogStoresWithDistance.slice(0, 5).map((item) => (
              <StoreResultCard
                key={item.id}
                leading={<StoreAvatar name={item.retailerName} imageUrl={item.imageUrl} size={42} />}
                title={item.retailerName + ' · ' + item.name}
                subtitle={item.address}
                meta={formatDistance(item.calculatedDistanceMeters) + ' in linea d’aria'}
                onPress={() => selectCatalogStore(item)}
              />
            ))}
          </View>
        )}
        {!catalogMode && results.length > 0 && (
          <View style={styles.resultList}>
            {sortedResults.slice(0, 5).map((item) => (
              <StoreResultCard
                key={item.source.id + '-' + item.store.id}
                leading={<StoreAvatar name={item.store.retailerName} imageUrl={item.store.imageUrl} size={42} />}
                title={item.store.retailerName}
                subtitle={item.store.name + ' · ' + item.store.address}
                meta={[formatDistance(item.calculatedDistanceMeters) + (item.calculatedDistanceType === 'route' ? ' su percorso' : userLocation ? ' in linea d’aria da te' : ' in linea d’aria dal centro mappa'), formatPackageQuantity(item.product?.packageQuantity, item.product?.packageUnit) ? 'Confezione ' + formatPackageQuantity(item.product?.packageQuantity, item.product?.packageUnit) : null, formatUnitPrice(item.price?.unitAmount, item.price?.unit, item.price?.currency) ? 'Unitario ' + formatUnitPrice(item.price?.unitAmount, item.price?.unit, item.price?.currency) : null].filter(Boolean).join(' · ')}
                price={typeof item.price?.amount === 'number' ? formatMoney(item.price.amount, item.price.currency) : '—'}
                selected={selected?.source.id === item.source.id && selected?.store.id === item.store.id}
                onPress={() => setSelected(item)}
              />
            ))}
          </View>
        )}
      </ScrollView>
      <Text style={styles.footer}>I prezzi vengono richiesti al backend a ogni ricerca. Nessuna offerta è salvata sul dispositivo.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingTop: Platform.OS === 'android' ? 28 : 54 },
  header: { paddingHorizontal: 20, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brand: { color: colors.navy, fontSize: 25, fontWeight: '900', letterSpacing: -0.9 },
  tagline: { color: colors.muted, fontSize: 11, marginTop: -2 },
  locationButton: { backgroundColor: colors.greenSoft, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18 },
  locationButtonText: { color: colors.greenDark, fontWeight: '700', fontSize: 11 },
  searchPanel: { paddingHorizontal: 16, paddingBottom: 12, gap: 8 },
  searchInputWrap: { width: '100%', minHeight: 48, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  searchIcon: { fontSize: 25, color: colors.muted, marginRight: 7 },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 10 },
  clearText: { fontSize: 23, color: colors.muted, paddingHorizontal: 5 },
  searchActions: { flexDirection: 'row', gap: 8 },
  searchButton: { flex: 1 },
  disabled: { opacity: 0.65 },
  catalogButton: { flex: 1, paddingHorizontal: 10 },
  mapContainer: { flex: 1, minHeight: 240, marginHorizontal: 10, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.mapSurface },
  mapHint: { position: 'absolute', top: '36%', alignSelf: 'center', maxWidth: 250, padding: 14, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.94)', alignItems: 'center' },
  mapError: { position: 'absolute', top: 10, left: 10, right: 10, padding: 9, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.95)' },
  mapErrorText: { color: colors.textSecondary, fontSize: 10, textAlign: 'center' },
  userLocationMarker: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#2878E5', borderWidth: 4, borderColor: colors.white, elevation: 4 },
  mapHintTitle: { fontWeight: '800', color: colors.navy, fontSize: 15 },
  mapHintText: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 5, lineHeight: 17 },
  mapFooter: { position: 'absolute', bottom: 10, left: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 13, paddingHorizontal: 9, paddingVertical: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  mapFooterText: { color: colors.textSecondary, fontSize: 10, fontWeight: '800', marginRight: 2 },
  radiusOption: { borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: colors.surfaceSoft },
  radiusSelected: { backgroundColor: colors.green },
  radiusText: { color: colors.textSecondary, fontSize: 10, fontWeight: '700' },
  radiusSelectedText: { color: colors.white },
  storeMarker: { backgroundColor: colors.white, borderRadius: 12, borderWidth: 2, borderColor: colors.green, paddingHorizontal: 8, paddingVertical: 5, elevation: 3 },
  storeMarkerText: { color: colors.greenDark, fontWeight: '900', fontSize: 10 },
  priceMarker: { backgroundColor: colors.green, borderRadius: 16, borderWidth: 2, borderColor: colors.white, paddingHorizontal: 9, paddingVertical: 6, elevation: 3 },
  selectedMarker: { backgroundColor: colors.orange },
  priceMarkerText: { color: colors.white, fontWeight: '900', fontSize: 12 },
  callout: { minWidth: 150, gap: 3, padding: 3 },
  calloutTitle: { fontWeight: '800', color: colors.navy },
  resultsPanel: { flexGrow: 0, maxHeight: 300, backgroundColor: colors.white, marginTop: 10, paddingHorizontal: 18, paddingTop: 13, borderTopLeftRadius: 26, borderTopRightRadius: 26, minHeight: 130 },
  resultsContent: { paddingBottom: 12 },
  resultsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  resultsTitle: { color: colors.navy, fontSize: 15, fontWeight: '800' },
  sortRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 },
  retailerFilterRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingBottom: 8 },
  sortCaption: { color: colors.muted, fontSize: 10, fontWeight: '700', marginRight: 2 },
  sortOption: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.surfaceSoft },
  sortOptionActive: { backgroundColor: colors.green },
  sortOptionText: { color: colors.textSecondary, fontSize: 10, fontWeight: '700' },
  sortOptionTextActive: { color: colors.white },
  storeAvatar: { backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  storeAvatarInitial: { color: colors.greenDark, fontWeight: '900' },
  selectedStoreRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  selectedStoreCopy: { flex: 1 },
  distanceText: { color: colors.green, fontSize: 10, fontWeight: '800', marginTop: 3 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  statusText: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  storeName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  storeAddress: { color: colors.muted, fontSize: 11, marginTop: 3 },
  selectedPrice: { color: colors.green, fontWeight: '900', fontSize: 24, marginTop: 5 },
  unitPriceText: { color: colors.navy, fontSize: 14, fontWeight: '800', marginTop: 3 },
  sourceText: { color: colors.subtle, fontSize: 9, marginTop: 5 },
  resultList: { marginTop: 8 },
  resultItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingVertical: 8 },
  resultCopy: { flex: 1, paddingRight: 10 },
  resultPrice: { color: colors.green, fontWeight: '900', fontSize: 16 },
  footer: { textAlign: 'center', color: colors.subtle, fontSize: 9, paddingHorizontal: 14, paddingVertical: 6 },
});
