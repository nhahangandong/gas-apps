function fetchReportPeriodData() {
  runMonthlySynthesis();
  runExpensePurchaseSynthesis();
}

function onOpen() {
  const ui = SpreadsheetApp.getUi();

  const dataSyncMenu = ui
    .createMenu("Đồng bộ dữ liệu")
    .addItem("Lấy dữ liệu báo cáo kỳ", "fetchReportPeriodData")
    .addItem(
      "Đồng bộ catalog sang Mua Hàng & Kiểm Hàng",
      "syncCatalogToSources",
    )
    .addItem("Đồng bộ bảng chiều (Bộ phận & Nhóm CP)", "syncDimensionTables")
    .addItem("Xuất bảng giá CSV cho Excel", "exportAvgPriceCsv");

  const reportMenu = ui
    .createMenu("Báo cáo")
    .addItem("Tổng hợp nhóm CP (BC_TONG_HOP_CP)", "runCombinedCostGroupReport")
    .addSeparator()
    .addItem("Chi phí theo kho (BC_CHI_PHI)", "renderCostReport")
    .addItem("Chi phí tổng hợp (Kho + Mua ngoài)", "renderCombinedCostReport");

  ui.createMenu("Tổng Hợp Kho")
    .addSubMenu(dataSyncMenu)
    .addSubMenu(reportMenu)
    .addToUi();
}
