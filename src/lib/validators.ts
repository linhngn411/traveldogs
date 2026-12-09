import { z } from "zod";

export const placeCategories = [
  "travel",
  "food",
  "coffee",
  "photo",
  "hotel",
  "shop",
  "night",
  "other",
] as const;

export const activityTypes = [...placeCategories, "sleep"] as const;
export const expenseCategories = [...placeCategories, "ticket"] as const;

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Tên đăng nhập từ 3 ký tự trở lên")
  .max(40, "Tên đăng nhập tối đa 40 ký tự")
  .regex(
    /^[a-z0-9._-]+$/,
    "Tên đăng nhập chỉ gồm chữ thường, số và dấu . _ -"
  );

export const passwordSchema = z
  .string()
  .min(6, "Mật khẩu ít nhất 6 ký tự")
  .max(128, "Mật khẩu quá dài");

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Vui lòng nhập tên đăng nhập").max(60),
  password: z.string().min(1, "Vui lòng nhập mật khẩu").max(128),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, "Nhập mật khẩu hiện tại"),
  new_password: passwordSchema,
});

export const adminCreateUserSchema = z.object({
  username: usernameSchema,
  display_name: z.string().trim().min(1, "Vui lòng nhập tên hiển thị").max(80),
  password: passwordSchema,
  projects: z
    .array(
      z.object({
        trip_id: z.string().uuid(),
        role: z.enum(["owner", "editor", "viewer"]),
      })
    )
    .default([]),
});

export const adminUpdateUserSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  password: passwordSchema.optional(),
  is_active: z.boolean().optional(),
  projects: z
    .array(
      z.object({
        trip_id: z.string().uuid(),
        role: z.enum(["owner", "editor", "viewer"]),
      })
    )
    .optional(),
});

export const registerViaInviteSchema = z.object({
  token: z.string().trim().min(10).max(200),
  username: usernameSchema,
  display_name: z.string().trim().min(1, "Vui lòng nhập tên hiển thị").max(80),
  password: passwordSchema,
});

export const createTripSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên chuyến đi").max(120),
  emoji: z.string().trim().min(1).max(24).default("trees"),
  thumbnail: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  start_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
  budget_vnd: z.coerce.number().int().min(0).max(10_000_000_000).default(0),
});

export const createInviteSchema = z.object({
  role: z.enum(["editor", "viewer"]).default("editor"),
  expires_in_days: z.coerce.number().int().min(1).max(30).default(7),
  max_uses: z.coerce.number().int().min(1).max(100).optional().nullable(),
});

export const savePlaceSchema = z.object({
  google_place_id: z.string().trim().max(255).optional().nullable(),
  name: z.string().trim().min(1, "Thiếu tên địa điểm").max(200),
  address: z.string().trim().max(400).optional().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  google_maps_uri: z.string().url().optional().nullable().or(z.literal("")),
  category: z.enum(placeCategories).default("other"),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const createItineraryItemSchema = z.object({
  day_id: z.string().uuid(),
  place_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(1, "Vui lòng nhập tên hoạt động").max(200),
  type: z.enum(activityTypes).default("other"),
  start_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional()
    .nullable()
    .or(z.literal("")),
  transport: z.string().trim().max(120).optional().nullable(),
  estimated_cost_vnd: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  pre_book: z.boolean().default(false),
  status: z.enum(["planned", "done", "skipped"]).default("planned"),
  note: z.string().trim().max(2000).optional().nullable(),
});

export const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "Vui lòng nhập tên khoản chi").max(200),
  amount_vnd: z.coerce.number().int().min(1, "Số tiền phải lớn hơn 0").max(1_000_000_000),
  category: z.enum(expenseCategories).default("food"),
  paid_by: z.string().uuid(),
  place_id: z.string().uuid().optional().nullable(),
  itinerary_item_id: z.string().uuid().optional().nullable(),
  split_type: z.enum(["equal", "custom"]).default("equal"),
  participant_ids: z.array(z.string().uuid()).min(1, "Chọn ít nhất 1 người chia tiền"),
  custom_splits: z
    .array(
      z.object({
        user_id: z.string().uuid(),
        share_vnd: z.coerce.number().int().min(0),
      })
    )
    .optional(),
  note: z.string().trim().max(1000).optional().nullable(),
});

export const placesSearchSchema = z.object({
  query: z.string().trim().min(2).max(120),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});
