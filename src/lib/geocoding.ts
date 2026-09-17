import { supabase } from "@/integrations/supabase/client";

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_TOKEN || 
  'VITE_MAPBOX_TOKEN_REMOVED';

const MAPBOX_GEOCODING_API = 'https://api.mapbox.com/geocoding/v5/mapbox.places';

export interface GeocodeResult {
  lat: number;
  lng: number;
  place_name: string;
  confidence: number;
}

/**
 * Geocode a delivery address to lat/lng using Mapbox.
 * Falls back to Lusaka center if geocoding fails.
 */
export async function geocodeAddress(address: string): Promise<GeocodeResult> {
  const defaultLocation = { lat: -15.3875, lng: 28.3228, place_name: "Lusaka, Zambia", confidence: 0 };

  if (!address.trim()) {
    return defaultLocation;
  }

  try {
    // Bias towards Zambia
    const url = `${MAPBOX_GEOCODING_API}/${encodeURIComponent(address)}.json?` +
      `access_token=${MAPBOX_TOKEN}&` +
      `country=zm&` +
      `limit=1&` +
      `types=place,address,poi`;

    const response = await fetch(url);
    
    if (!response.ok) {
      console.warn("[geocodeAddress] Mapbox API error:", response.status);
      return defaultLocation;
    }

    const data = await response.json();
    
    if (!data.features || data.features.length === 0) {
      console.warn("[geocodeAddress] No results for:", address);
      return defaultLocation;
    }

    const feature = data.features[0];
    const [lng, lat] = feature.center;
    const confidence = feature.relevance / 1.0; // 0-1

    return {
      lat,
      lng,
      place_name: feature.place_name,
      confidence,
    };
  } catch (error) {
    console.error("[geocodeAddress] Error:", error);
    return defaultLocation;
  }
}

/**
 * Reverse geocode lat/lng to address.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const url = `${MAPBOX_GEOCODING_API}/${lng},${lat}.json?` +
      `access_token=${MAPBOX_TOKEN}&` +
      `limit=1&` +
      `types=address`;

    const response = await fetch(url);
    
    if (!response.ok) {
      return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    }

    const data = await response.json();
    
    if (!data.features || data.features.length === 0) {
      return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    }

    return data.features[0].place_name;
  } catch (error) {
    console.error("[reverseGeocode] Error:", error);
    return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  }
}

/**
 * Get user's current location via browser Geolocation API.
 */
export function getCurrentLocation(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation not supported"));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => {
        reject(error);
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 300000, // 5 minutes
      }
    );
  });
}

/**
 * Check if an address is within delivery coverage area.
 * For now, just checks if it's in Zambia (rough bounding box).
 */
export function isInDeliveryArea(lat: number, lng: number): boolean {
  // Zambia bounding box (rough)
  const ZAMBIA_BOUNDS = {
    minLat: -18.1,
    maxLat: -8.2,
    minLng: 22.0,
    maxLng: 33.8,
  };

  return lat >= ZAMBIA_BOUNDS.minLat && 
         lat <= ZAMBIA_BOUNDS.maxLat && 
         lng >= ZAMBIA_BOUNDS.minLng && 
         lng <= ZAMBIA_BOUNDS.maxLng;
}