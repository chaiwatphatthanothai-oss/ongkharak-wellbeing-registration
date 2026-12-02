export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export const fail = (status, code, message, details) => {
  throw new ApiError(status, code, message, details);
};
export function text(value, label, { required = false, max = 500 } = {}) {
  if (value == null || value === "") {
    if (required) fail(422, "VALIDATION_ERROR", `กรุณาระบุ${label}`);
    return null;
  }
  if (
    typeof value !== "string" ||
    value.trim().length > max ||
    (required && !value.trim())
  )
    fail(422, "VALIDATION_ERROR", `${label}ไม่ถูกต้อง`);
  return value.trim().normalize("NFC");
}
export function integer(v, label, min = 1, max = 2147483647, optional = false) {
  if (optional && (v == null || v === "")) return null;
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > max)
    fail(422, "VALIDATION_ERROR", `${label}ต้องเป็นจำนวนเต็ม ${min}–${max}`);
  return v;
}
export function choice(v, list, label) {
  if (!list.includes(v)) fail(422, "VALIDATION_ERROR", `${label}ไม่ถูกต้อง`);
  return v;
}
export function date(v, label, optional = false) {
  if (optional && !v) return null;
  if (
    typeof v !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
    Number.isNaN(Date.parse(v)) ||
    new Date(v).toISOString().slice(0, 10) !== v
  )
    fail(422, "VALIDATION_ERROR", `${label}ไม่ถูกต้อง`);
  return v;
}
export function instant(v, label, optional = false) {
  if (optional && !v) return null;
  if (
    typeof v !== "string" ||
    !/T.*(Z|[+-]\d\d:\d\d)$/.test(v) ||
    Number.isNaN(Date.parse(v))
  )
    fail(422, "VALIDATION_ERROR", `${label}ต้องมีวันเวลาและเขตเวลา`);
  return new Date(v).toISOString();
}
export function version(row, v) {
  if (row.version !== v)
    fail(
      409,
      "VERSION_CONFLICT",
      "ข้อมูลเปลี่ยนแล้ว กรุณาโหลดข้อมูลล่าสุดก่อนบันทึก",
    );
}
export const reason = (v) => text(v, "เหตุผล", { required: true, max: 1000 });
export const satang = (v, optional = false) =>
  integer(v, "จำนวนเงิน (สตางค์)", 0, 1_000_000_000_000, optional);
