import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import type { AppLanguage, LocationPoint } from '../types';

interface LatLngLike {
  lat: (() => number) | number;
  lng: (() => number) | number;
}

interface PlaceInstance {
  displayName?: string | null;
  formattedAddress?: string | null;
  location?: LatLngLike | null;
  fetchFields: (req: { fields: string[] }) => Promise<unknown>;
}

interface PlacePrediction {
  placeId?: string;
  text: { text: string };
  mainText?: { text: string } | null;
  secondaryText?: { text: string } | null;
  toPlace: () => PlaceInstance;
}

interface AutocompleteSuggestionItem {
  placePrediction?: PlacePrediction | null;
}

interface PlacesLibraryApi {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (req: {
      input: string;
      includedRegionCodes?: string[];
      language?: string;
      region?: string;
      sessionToken?: unknown;
    }) => Promise<{ suggestions: AutocompleteSuggestionItem[] }>;
  };
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('429') ||
    msg.toLowerCase().includes('quota')
  );
}

function extractLatLng(loc: LatLngLike | null | undefined): { lat: number; lng: number } | null {
  if (!loc) return null;
  const lat = typeof loc.lat === 'function' ? loc.lat() : loc.lat;
  const lng = typeof loc.lng === 'function' ? loc.lng() : loc.lng;
  if (
    typeof lat !== 'number' ||
    typeof lng !== 'number' ||
    Number.isNaN(lat) ||
    Number.isNaN(lng)
  ) {
    return null;
  }
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

function formatPlaceLabel(place: PlaceInstance, fallbackText: string): string {
  const name = place.displayName?.trim() || '';
  const addr = place.formattedAddress?.trim() || '';
  if (name && addr) {
    if (addr.toLowerCase().includes(name.toLowerCase())) {
      return addr;
    }
    return `${name}, ${addr}`;
  }
  return addr || name || fallbackText;
}

interface NepalPlaceSearchProps {
  id: string;
  lang: AppLanguage;
  value: string;
  placeholder: string;
  hasCoordinates: boolean;
  mapsConfigured: boolean;
  required?: boolean;
  searchNonce?: number;
  searchingLabel: string;
  noResultsLabel: string;
  verifiedLabel: string;
  searchBtnLabel?: string;
  onTextChange: (text: string) => void;
  onPlaceSelected: (point: LocationPoint) => void;
  onClear: () => void;
}

function NepalPlacesAutocompleteInput({
  id,
  lang,
  value,
  placeholder,
  hasCoordinates,
  required = true,
  searchNonce = 0,
  searchingLabel,
  noResultsLabel,
  verifiedLabel,
  searchBtnLabel = 'Search',
  onTextChange,
  onPlaceSelected,
  onClear,
}: Omit<NepalPlaceSearchProps, 'mapsConfigured'>) {
  const placesLib = useMapsLibrary('places') as PlacesLibraryApi | null;

  const sessionTokenRef = useRef<unknown | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [queryActive, setQueryActive] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<AutocompleteSuggestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [resolvingPlace, setResolvingPlace] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [retryCount, setRetryCount] = useState(0);

  const languageCode = lang === 'ne' ? 'ne' : 'en';

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
  }, []);

  // Trigger a live search whenever a parent shortcut sets searchNonce > 0
  useEffect(() => {
    if (searchNonce > 0) {
      lastFetchedKeyRef.current = null;
      setQueryActive(true);
      setDropdownOpen(true);
      setErrorMsg(null);
      inputRef.current?.focus();
    }
  }, [searchNonce]);

  // Close dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const trimmed = value.trim();

  // Debounced Places API (New) AutocompleteSuggestion request restricted to Nepal ('NP')
  useEffect(() => {
    if (!placesLib || !queryActive) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setIsLoading(false);
      setErrorMsg(null);
      return;
    }

    const requestKey = `${trimmed}::${languageCode}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setErrorMsg(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        includedRegionCodes: ['NP'],
        language: languageCode,
        region: 'NP',
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          const valid = (res.suggestions || []).filter((s) => Boolean(s.placePrediction));
          setSuggestions(valid);
          setActiveIndex(valid.length > 0 ? 0 : -1);
          setIsLoading(false);
          setDropdownOpen(true);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setErrorMsg('Google Places quota reached. Use coordinates or GPS.');
          } else {
            setErrorMsg('Could not load Nepal place suggestions.');
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed && lastFetchedKeyRef.current === requestKey) {
        lastFetchedKeyRef.current = null;
        setIsLoading(false);
      }
    };
  }, [placesLib, queryActive, trimmed, languageCode, retryCount]);

  const handleSelectSuggestion = useCallback(
    async (item: AutocompleteSuggestionItem) => {
      if (!item.placePrediction || resolvingPlace) return;
      const prediction = item.placePrediction;
      const place = prediction.toPlace();
      setResolvingPlace(true);
      setErrorMsg(null);

      try {
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const coords = extractLatLng(place.location);
        if (!coords) {
          setErrorMsg('Selected place did not return coordinates. Try a nearby chowk or pin on map.');
          return;
        }
        const label = formatPlaceLabel(place, prediction.text.text);
        setQueryActive(false);
        setDropdownOpen(false);
        setSuggestions([]);
        resetSession();
        onPlaceSelected({
          address: label,
          lat: coords.lat,
          lng: coords.lng,
        });
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setErrorMsg('Google Places quota reached. Enter coordinates or pin on map.');
        } else {
          setErrorMsg('Unable to fetch coordinates for this location.');
        }
      } finally {
        setResolvingPlace(false);
      }
    },
    [onPlaceSelected, resetSession, resolvingPlace]
  );

  const handleTriggerSearch = () => {
    if (trimmed.length < 2) {
      inputRef.current?.focus();
      return;
    }
    setQueryActive(true);
    setDropdownOpen(true);
    setErrorMsg(null);
    const currentKey = `${trimmed}::${languageCode}::${retryCount}`;
    if (lastFetchedKeyRef.current !== currentKey || suggestions.length === 0) {
      lastFetchedKeyRef.current = null;
      setRetryCount((c) => c + 1);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && dropdownOpen && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp' && dropdownOpen && suggestions.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      if (dropdownOpen && suggestions.length > 0) {
        e.preventDefault();
        const targetIdx = activeIndex >= 0 ? activeIndex : 0;
        if (suggestions[targetIdx]) {
          void handleSelectSuggestion(suggestions[targetIdx]);
        }
      } else if (trimmed.length >= 2) {
        e.preventDefault();
        handleTriggerSearch();
      }
    } else if (e.key === 'Escape') {
      setDropdownOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          required={required}
          autoComplete="off"
          role="combobox"
          aria-expanded={dropdownOpen}
          aria-autocomplete="list"
          value={value}
          onChange={(e) => {
            setQueryActive(true);
            setDropdownOpen(true);
            setErrorMsg(null);
            onTextChange(e.target.value);
          }}
          onFocus={() => {
            if (trimmed.length >= 2 && !hasCoordinates) {
              setQueryActive(true);
              setDropdownOpen(true);
            } else if (queryActive && (suggestions.length > 0 || errorMsg)) {
              setDropdownOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full min-h-[44px] pl-10 pr-32 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
        />

        <div className="absolute right-2 flex items-center gap-1">
          {(isLoading || resolvingPlace) && (
            <Loader2 className="w-4 h-4 text-rose-600 animate-spin" />
          )}
          {hasCoordinates && !isLoading && !resolvingPlace && (
            <span
              title={verifiedLabel}
              className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700"
            >
              GPS
            </span>
          )}
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setQueryActive(false);
                setDropdownOpen(false);
                setSuggestions([]);
                setErrorMsg(null);
                resetSession();
                onClear();
                inputRef.current?.focus();
              }}
              aria-label="Clear location"
              className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleTriggerSearch}
            className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {searchBtnLabel}
          </button>
        </div>
      </div>

      {dropdownOpen && queryActive && trimmed.length >= 2 && (
        <div className="absolute z-30 left-0 right-0 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
          {errorMsg ? (
            <div className="px-3.5 py-3 text-xs text-rose-800 bg-rose-50 flex items-center justify-between gap-2">
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => {
                  lastFetchedKeyRef.current = null;
                  setRetryCount((c) => c + 1);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-[11px] font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          ) : isLoading && suggestions.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-600" />
              <span>{searchingLabel}</span>
            </div>
          ) : suggestions.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500">{noResultsLabel}</div>
          ) : (
            <ul role="listbox" className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {suggestions.map((item, idx) => {
                const pred = item.placePrediction;
                if (!pred) return null;
                const main = pred.mainText?.text || pred.text.text;
                const secondary = pred.secondaryText?.text || '';
                const isActive = idx === activeIndex;
                return (
                  <li key={pred.placeId || `${pred.text.text}-${idx}`}>
                    <button
                      type="button"
                      disabled={resolvingPlace}
                      onMouseDown={(ev) => {
                        ev.preventDefault();
                        void handleSelectSuggestion(item);
                      }}
                      className={`w-full px-3.5 py-2.5 text-left flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isActive ? 'bg-rose-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 truncate">
                          {main}
                        </p>
                        {secondary && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {secondary}
                          </p>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function NepalPlaceSearch(props: NepalPlaceSearchProps) {
  if (!props.mapsConfigured) {
    return (
      <div className="relative flex items-center">
        <input
          id={props.id}
          type="text"
          required={props.required ?? true}
          value={props.value}
          onChange={(e) => props.onTextChange(e.target.value)}
          placeholder={props.placeholder}
          className="w-full min-h-[44px] px-3.5 pr-9 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
        />
        {props.value.length > 0 && (
          <button
            type="button"
            onClick={props.onClear}
            aria-label="Clear location"
            className="absolute right-2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  }

  return <NepalPlacesAutocompleteInput {...props} />;
}
