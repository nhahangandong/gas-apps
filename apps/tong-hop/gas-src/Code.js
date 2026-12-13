function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Tổng Hợp Kho")
    .addItem("Chạy đồng bộ & tính báo cáo tháng", "runMonthlySynthesis")
    .addItem("Đồng bộ catalog sang Mua Hàng & Kiểm Hàng", "syncCatalogToSources")
    .addItem("Đồng bộ bảng chiều (Bộ phận & Nhóm CP)", "syncDimensionTables")
    .addItem("Xuất bảng giá CSV cho Excel", "exportAvgPriceCsv")
    .addSeparator()
    .addItem("Xuất báo cáo chi phí (BC_CHI_PHI)", "renderCostReport")
    .addToUi();
}
