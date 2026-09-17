// Rider system types and utilities

export type RiderStatus = 'offline' | 'available' | 'busy' | 'on_trip';

export type DeliveryStatus = 
  | 'searching_rider'
  | 'offered'
  | 'assigned'
  | 'en_route_to_store'
  | 'at_store'
  | 'en_route_to_customer'
  | 'delivered'
  | 'cancelled';

export interface RiderProfile {
  actor_id: string;
  current_lat: number | null;
  current_lng: number | null;
  is_available: boolean;
  vehicle_type: string | null;
  rating: number;
  last_location_update: string | null;
  created_at: string;
  // Joined fields
  display_name?: string;
  phone?: string;
  avatar_url?: string;
}

export interface Delivery {
  id: string;
  order_id: number;
  rider_id: string | null;
  route_stops: RouteStop[];
  status: DeliveryStatus;
  offered_at: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  rider?: RiderProfile;
  order?: {
    id: number;
    grand_total: number;
    delivery_fee: number;
    customer_name: string;
    customer_phone: string;
    delivery_address: string;
    tracking_token: string;
  };
}

export interface RouteStop {
  type: 'pickup' | 'dropoff';
  store_id?: number;
  lat: number;
  lng: number;
  name: string;
  sequence: number;
}

export interface RiderLocationUpdate {
  rider_id: string;
  lat: number;
  lng: number;
  timestamp: string;
  heading?: number;
  speed?: number;
}

export interface DeliveryStatusUpdate {
  delivery_id: string;
  status: DeliveryStatus;
  rider_lat?: number;
  rider_lng?: number;
  timestamp: string;
}

// Status display helpers
export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  searching_rider: 'Looking for rider...',
  offered: 'Offer pending',
  assigned: 'Rider assigned',
  en_route_to_store: 'On the way to store',
  at_store: 'At store, picking up',
  en_route_to_customer: 'On the way to you',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const DELIVERY_STATUS_COLORS: Record<DeliveryStatus, string> = {
  searching_rider: 'text-amber-600 bg-amber-50',
  offered: 'text-yellow-600 bg-yellow-50',
  assigned: 'text-blue-600 bg-blue-50',
  en_route_to_store: 'text-indigo-600 bg-indigo-50',
  at_store: 'text-purple-600 bg-purple-50',
  en_route_to_customer: 'text-primary bg-primary/10',
  delivered: 'text-green-600 bg-green-50',
  cancelled: 'text-red-600 bg-red-50',
};

export const DELIVERY_STATUS_ICONS: Record<DeliveryStatus, string> = {
  searching_rider: '🔍',
  offered: '📨',
  assigned: '🛵',
  en_route_to_store: '🏪',
  at_store: '📦',
  en_route_to_customer: '🚚',
  delivered: '✅',
  cancelled: '❌',
};

export function getDeliveryStatusLabel(status: DeliveryStatus): string {
  return DELIVERY_STATUS_LABELS[status] ?? status;
}

export function getDeliveryStatusColor(status: DeliveryStatus): string {
  return DELIVERY_STATUS_COLORS[status] ?? 'text-gray-600 bg-gray-50';
}

export function getDeliveryStatusIcon(status: DeliveryStatus): string {
  return DELIVERY_STATUS_ICONS[status] ?? '📍';
}

export function isDeliveryActive(status: DeliveryStatus): boolean {
  return !['delivered', 'cancelled', 'searching_rider'].includes(status);
}

export function isDeliveryComplete(status: DeliveryStatus): boolean {
  return status === 'delivered';
}

export function getDeliveryProgress(status: DeliveryStatus): number {
  const progressMap: Record<DeliveryStatus, number> = {
    searching_rider: 0,
    offered: 5,
    assigned: 10,
    en_route_to_store: 25,
    at_store: 40,
    en_route_to_customer: 70,
    delivered: 100,
    cancelled: 0,
  };
  return progressMap[status] ?? 0;
}