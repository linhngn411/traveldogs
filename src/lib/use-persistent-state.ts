import { useCallback, useEffect, useState } from "react";

/** Đọc một giá trị chuỗi hợp lệ đã lưu trong localStorage (an toàn khi SSR / bị chặn storage). */
export function readStoredChoice<T extends string>(
  key: string,
  allowed: readonly T[]
): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : null;
  } catch {
    return null;
  }
}

export function writeStoredChoice(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* bỏ qua */
  }
}

/**
 * State lưu lại lựa chọn của người dùng vào localStorage.
 * Giá trị mặc định dùng cho lần render đầu (tránh lệch hydration), sau đó nạp giá trị đã lưu.
 */
export function usePersistentChoice<T extends string>(
  key: string,
  defaultValue: T,
  allowed: readonly T[]
): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(defaultValue);

  useEffect(() => {
    const stored = readStoredChoice(key, allowed);
    if (stored) setValue(stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      setValue((prev) => {
        const resolved =
          typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        writeStoredChoice(key, resolved);
        return resolved;
      });
    },
    [key]
  );

  return [value, set];
}
