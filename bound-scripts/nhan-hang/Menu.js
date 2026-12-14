const PO_MENU_CONFIG = {
  menuTitle: "Tạo đơn đặt hàng",
};

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  const subOrder = ui
    .createMenu("1. Đặt Hàng")
    .addItem("Lập phiếu Đặt Hàng...", "menuNhapThamSoDatHang");

  const subReceive = ui
    .createMenu("2. Giao Nhận")
    .addItem("Lập phiếu Giao Nhận...", "menuNhapThamSoGiaoNhan");

  ui.createMenu(PO_MENU_CONFIG.menuTitle)
    .addSubMenu(subOrder)
    .addSubMenu(subReceive)
    .addToUi();
}

function menuNhapThamSoDatHang() {
  promptAndRunMode_("ORDER");
}

function menuNhapThamSoGiaoNhan() {
  promptAndRunMode_("RECEIVE");
}

function promptAndRunMode_(modeKey) {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const label = modeKey === "ORDER" ? "1. Đặt Hàng" : "2. Giao Nhận";

  const datePrompt = ui.prompt(
    `${PO_MENU_CONFIG.menuTitle} — ${label}`,
    "Nhập Ngày (YYYY-MM-DD hoặc DD/MM/YYYY):",
    ui.ButtonSet.OK_CANCEL,
  );
  if (datePrompt.getSelectedButton() !== ui.Button.OK) return;
  const dateInput = String(datePrompt.getResponseText() || "").trim();
  if (!dateInput) {
    ui.alert("Vui lòng nhập Ngày.");
    return;
  }

  const vendorPrompt = ui.prompt(
    `${PO_MENU_CONFIG.menuTitle} — ${label}`,
    "Nhập Ma_NCC hoặc Tên nhà cung cấp:",
    ui.ButtonSet.OK_CANCEL,
  );
  if (vendorPrompt.getSelectedButton() !== ui.Button.OK) return;
  const vendorInput = String(vendorPrompt.getResponseText() || "").trim();
  if (!vendorInput) {
    ui.alert("Vui lòng nhập Ma_NCC hoặc Tên nhà cung cấp.");
    return;
  }

  const res = taoPhieuNhapHangDong(dateInput, vendorInput, modeKey);
  ss.toast(
    `Đã xuất ${label} (${res.count} dòng) vào tab "${PO_CONFIG.targetSheetName}".`,
    PO_MENU_CONFIG.menuTitle,
    5,
  );
}
