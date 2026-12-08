import { formatNumber } from "@repo/gas-shared";
import { attachClearButton } from "@repo/ui-kit";

const root = document.querySelector("#app");
if (root) {
  root.innerHTML = `
    <main style="font-family: system-ui, sans-serif; padding: 16px;">
      <h1>Tra cứu BOM Bếp</h1>
      <input id="search-box" type="search" placeholder="Tìm kiếm (Esc để xóa)..." />
      <p>Định mức mẫu: <strong>${formatNumber(1250.5, 1)}</strong></p>
    </main>
  `;
  attachClearButton(document.querySelector("#search-box"));
}
