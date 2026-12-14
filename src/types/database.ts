export type SystemRole = "admin" | "user";

export type TripRole = "owner" | "editor" | "viewer";

export type PlaceCategory =
  | "travel"
  | "food"
  | "coffee"
  | "photo"
  | "hotel"
  | "shop"
  | "night"
  | "other";

export type ActivityType = PlaceCategory | "sleep";

export type ExpenseCategory = PlaceCategory | "ticket";

export type ItemStatus = "planned" | "done" | "skipped";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  system_role: SystemRole;
  is_active: boolean;
  avatar_url: string | null;
  created_at?: string;
}

export interface Trip {
  id: string;
  name: string;
  emoji: string;
  thumbnail?: string | null;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  budget_vnd: number;
  sync_version?: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface TripMember {
  trip_id: string;
  user_id: string;
  role: TripRole;
  joined_at: string;
  profile?: Profile;
}

export interface TripInvite {
  id: string;
  trip_id: string;
  role: "editor" | "viewer";
  expires_at: string;
  max_uses: number | null;
  uses_count: number;
  revoked_at: string | null;
  created_at: string;
}

export interface SavedPlace {
  id: string;
  trip_id: string;
  google_place_id: string | null;
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  google_maps_uri: string | null;
  category: PlaceCategory;
  note: string | null;
  saved_by: string | null;
  created_at: string;
}

export interface TripDay {
  id: string;
  trip_id: string;
  day_index: number;
  label: string;
  date: string | null;
}

export interface ItineraryItem {
  id: string;
  trip_id: string;
  day_id: string;
  place_id: string | null;
  title: string;
  type: ActivityType;
  start_time: string | null;
  sort_order: number;
  transport: string | null;
  estimated_cost_vnd: number;
  pre_book: boolean;
  status: ItemStatus;
  note: string | null;
  thumbnail_attachment_id?: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

export type ExpensePaymentSource = "fund" | "personal";

export interface FundContribution {
  id: string;
  trip_id: string;
  user_id: string;
  amount_vnd: number;
  note: string | null;
  contributed_at: string;
  created_by: string;
  created_at: string;
}

export interface ExpenseSplit {
  expense_id: string;
  user_id: string;
  share_vnd: number;
  is_settled: boolean;
}

export interface Expense {
  id: string;
  trip_id: string;
  itinerary_item_id: string | null;
  place_id: string | null;
  title: string;
  amount_vnd: number;
  category: ExpenseCategory;
  payment_source: ExpensePaymentSource;
  paid_by: string;
  split_type: "equal" | "custom";
  spent_at: string;
  note: string | null;
  created_by: string;
  created_at: string;
  splits?: ExpenseSplit[];
}

export interface Attachment {
  id: string;
  trip_id: string;
  expense_id: string | null;
  itinerary_item_id: string | null;
  kind: "receipt" | "photo" | "link";
  storage_path: string | null;
  external_url: string | null;
  mime_type: string | null;
  file_size: number | null;
  caption: string | null;
  uploaded_by: string | null;
  created_at: string;
  // Trạng thái upload tạm thời ở phía trình duyệt (chưa hoàn tất trên server)
  local_preview_url?: string | null;
  upload_status?: "queued" | "uploading" | "finalizing" | "error";
  upload_progress?: number;
  upload_error?: string;
}

export interface TripWorkspaceData {
  trip: Trip;
  myRole: TripRole;
  mySystemRole: SystemRole;
  currentUserId: string;
  members: TripMember[];
  days: TripDay[];
  items: ItineraryItem[];
  places: SavedPlace[];
  expenses: Expense[];
  fundContributions: FundContribution[];
  attachments: Attachment[];
}

export interface GooglePlaceCandidate {
  googlePlaceId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  googleMapsUri: string | null;
  category: PlaceCategory;
  distanceKm?: number;
}
