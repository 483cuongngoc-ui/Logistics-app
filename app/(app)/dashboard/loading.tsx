// Hiện ngay khi chuyển trang, trong lúc máy chủ chuẩn bị dữ liệu.
export default function Loading() {
  return (
    <div className="skel-wrap" aria-busy="true" aria-live="polite">
      <div className="skel skel-title" />
      <div className="skel-row">
        <div className="skel skel-card" />
        <div className="skel skel-card" />
        <div className="skel skel-card" />
      </div>
      <div className="skel skel-block" />
      <div className="skel skel-line" />
      <div className="skel skel-line short" />
    </div>
  );
}
