import { prisma } from "./db";
import type { Lang } from "./i18n";

/** Ghi một dòng nhật ký thay đổi. Không làm hỏng thao tác chính nếu ghi lỗi. */
export async function audit(shipmentId: string, actor: string, action: string, detail = "") {
  try {
    await prisma.auditLog.create({ data: { shipmentId, actor, action, detail: detail.slice(0, 500) } });
  } catch (e) {
    console.error("audit failed", e instanceof Error ? e.message : e);
  }
}

const A: Record<string, [string, string]> = {
  create: ["Tạo lô hàng", "Created the shipment"],
  update: ["Sửa thông tin", "Edited details"],
  duplicate: ["Tạo từ lô", "Duplicated from"],
  step_done: ["Hoàn thành bước", "Completed step"],
  step_undo: ["Bỏ hoàn thành bước", "Reopened step"],
  step_date: ["Đổi ngày hoàn thành bước", "Changed completion date of step"],
  doc_received: ["Đã có chứng từ", "Document received"],
  doc_missing: ["Bỏ đánh dấu chứng từ", "Document unmarked"],
  doc_expiry: ["Đổi ngày hết hạn chứng từ", "Changed document expiry"],
  doc_add: ["Thêm chứng từ", "Added document"],
  doc_remove: ["Xóa chứng từ", "Removed document"],
  file_upload: ["Tải lên file", "Uploaded file(s)"],
  file_delete: ["Xóa file", "Deleted file"],
  pay_add: ["Thêm khoản công nợ", "Added payment item"],
  pay_paid: ["Đánh dấu đã thanh toán", "Marked as paid"],
  pay_unpaid: ["Bỏ đánh dấu thanh toán", "Marked as unpaid"],
  pay_rate: ["Sửa tỷ giá quy đổi VND", "Changed VND conversion rate"],
  pay_delete: ["Xóa khoản công nợ", "Deleted payment item"],
  event_add: ["Thêm sự kiện hành trình", "Added tracking event"],
  event_delete: ["Xóa sự kiện hành trình", "Deleted tracking event"],
  share_add: ["Chia sẻ lô cho", "Shared with"],
  share_remove: ["Ngừng chia sẻ với", "Stopped sharing with"],
  link_on: ["Bật link theo dõi cho khách", "Enabled customer tracking link"],
  link_off: ["Tắt link theo dõi cho khách", "Disabled customer tracking link"],
  restore: ["Khôi phục từ bản sao lưu", "Restored from backup"],
  parties: ["Sửa bên liên quan / thông tin chứng từ", "Edited parties / document details"],
  packages: ["Cập nhật dòng hàng", "Updated cargo lines"],
  containers: ["Cập nhật container", "Updated containers"],
  budget: ["Cập nhật dự toán lãi/lỗ", "Updated P&L budget"],
  lc: ["Cập nhật thông tin L/C", "Updated L/C details"],
  quote_chosen: ["Tạo từ báo giá", "Created from quote"],
};

export const auditLabel = (action: string, lang: Lang) => {
  const a = A[action];
  return a ? (lang === "en" ? a[1] : a[0]) : action;
};
