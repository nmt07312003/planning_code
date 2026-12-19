# Đầu tư (Life Planner)

Chức năng thứ ba của Life Planner, bên cạnh Lịch và Thu chi: theo dõi thị trường chứng khoán Việt Nam, phân tích cổ phiếu, dòng tiền, cảnh báo và giao dịch giả lập bằng vốn ảo. Dữ liệu thị trường miễn phí, có thể trễ; đây là công cụ học tập, không phải khuyến nghị đầu tư.

## Cách mở
- Bấm `BAT_DAU.cmd` ở thư mục gốc, mở <http://localhost:3000> rồi chọn **Đầu tư** (hoặc vào thẳng <http://localhost:3000/investment/>).
- Từ Lịch: nút **Đầu tư** trên thanh đầu. Từ Thu chi: **Chuyển sang Đầu tư** trong menu. Menu của Đầu tư có lối về Lịch, Thu chi và trang chọn chức năng.
- Không cần tài khoản hay API key. Phím tắt: `/` để tìm mã.

## Chạy trong Docker
| Thành phần | Việc |
|---|---|
| `investment` (`Dockerfile.investment`) | Server Node: phục vụ web, API dữ liệu cá nhân, trung chuyển dữ liệu giá và dữ liệu cơ bản/khối ngoại (có cache), chạy cảnh báo nền. Không mở cổng ra ngoài. |
| `web` | Chuyển `/investment/…` sang `investment` (`apps/web/investment-proxy.ts`). Chỉ nhận yêu cầu từ localhost; yêu cầu ghi phải đến từ chính trang Life Planner. |
| `postgres` | Dùng chung với Lịch nhưng tách database riêng `investment`. Lần đầu chạy, server tự tạo database này; database của Lịch không bị thay đổi. |

`docker compose logs --tail=80 investment` xem nhật ký khi Đầu tư báo chưa sẵn sàng.

## Sao lưu và khôi phục
- `SAO_LUU.cmd` và `CAP_NHAT.cmd` xuất database `investment` thành `investment.dump`, cùng thư mục với `database.dump` của Lịch.
- Trang **Sao lưu / khôi phục** trong Đầu tư xuất hoặc nhập file `.json` (watchlist, bộ lọc, tài khoản ảo, nhật ký lệnh). Cảnh báo nằm trong database nên chỉ có trong `investment.dump`.
- Khôi phục cả Life Planner (gồm Đầu tư) từ một bộ sao lưu: bấm `KHOI_PHUC.cmd` ở thư mục gốc.
- Chỉ khôi phục riêng Đầu tư (thay tên thư mục), chạy ở thư mục gốc:
  ```
  docker compose stop investment
  cmd /c "docker compose exec -T postgres pg_restore -U opensunsama -d investment --clean --if-exists < backups\20261215-090000-000\investment.dump"
  docker compose start investment
  ```
- Đang dùng bản Đầu tư chạy riêng (`localhost:8080`)? Ở bản cũ vào **Sao lưu / khôi phục → Tải file sao lưu**, rồi ở Life Planner vào Đầu tư → **Sao lưu / khôi phục → Nhập file**. Cảnh báo cần tạo lại.

## Nguồn dữ liệu
API biểu đồ công khai của VNDirect (`dchart-api.vndirect.com.vn`): giá OHLCV ngày và phút, VN-Index, VN30, HNX, UPCoM.
- Miễn phí, nhưng **không chính thức**: có thể đổi hoặc chặn bất cứ lúc nào.
- Giá đã điều chỉnh theo sự kiện quyền. Có thể trễ vài phút so với bảng giá của công ty chứng khoán.
- Trần/sàn tự tính theo biên độ và bước giá. Tham chiếu UPCoM = bình quân gia quyền giá khớp liên tục phiên trước (tính từ nến 1 phút).
- Giá trị giao dịch = giá điển hình (Cao+Thấp+Đóng)/3 × KL (ước tính).

API dữ liệu công khai của VNDirect (`api-finfo.vndirect.com.vn/v4`), chỉ gọi được qua server Docker:
- Chỉ số cơ bản mới nhất (vốn hóa, P/E, P/B, P/S, ROE, ROA, ROIC, EPS, cổ tức, beta, sở hữu NN…), có ngày của từng chỉ số.
- BCTC theo quý/năm (KQKD, cân đối, lưu chuyển tiền tệ) cho doanh nghiệp, ngân hàng, chứng khoán, bảo hiểm. Số quý là số riêng từng quý (đã kiểm tra: 4 quý cộng lại bằng cả năm). Cột "ngày nguồn ghi nhận" ≈ ngày công bố.
- Khối ngoại và tự doanh: mua, bán, ròng theo ngày (khớp lệnh + thỏa thuận), room NN; tổng toàn thị trường theo sàn.
- Sự kiện quyền: cổ tức tiền/cổ phiếu, phát hành thêm, chốt quyền/họp ĐHCĐ.
- Cache ở server: chỉ số 6 giờ, BCTC 12 giờ, khối ngoại 3 phút trong ngày (12–24 giờ với ngày đã qua), sự kiện 3 giờ. Nguồn lỗi thì dùng tạm bản cũ.
- Mở bằng file `index.html` hoặc chạy tạm không Docker thì các mục này báo "cần chạy Docker", không điền số giả.
- Chưa có: tin tức, mua/bán chủ động, dữ liệu sổ lệnh. TCBS/CafeF chặn bot nên không dùng.

## Cách tải dữ liệu
- Lần đầu: tải khoảng 2 năm giá ngày cho 93 mã và 4 chỉ số (tối đa 6 request song song, tự thử lại khi lỗi mạng).
- Lưu vào bộ nhớ của trình duyệt (IndexedDB). Lần sau mở web hiện ngay, rồi chỉ tải vài phiên mới nhất.
- Nếu nguồn điều chỉnh giá (chia cổ tức, tách cổ phiếu…), web tự phát hiện và tải lại lịch sử của mã đó.
- Tự cập nhật: trong giờ giao dịch khoảng 40 giây/lần; lúc mở cửa và sau 15:05 lấy dữ liệu chốt phiên; tạm dừng khi tab bị ẩn.

## Các trang
- **Tổng quan:** chỉ số, độ rộng, ngành, bản tin phiên, khối ngoại/tự doanh toàn thị trường, sự kiện quyền 3 tuần tới.
- **Bảng giá.**
- **Dòng tiền & Heatmap:** kỳ 1/5/10/20/60 phiên, tuần/tháng/quý/năm đến nay hoặc từ–đến; lọc sàn, ngành. Heatmap tô theo % giá, khối ngoại ròng hoặc tự doanh ròng; diện tích theo giá trị GD, vốn hóa hoặc bằng nhau. Bảng ngành có % trung bình, % theo vốn hóa, tỷ trọng thanh khoản, NN/TD ròng. Khung nhóm nhà đầu tư: tổng theo sàn (kỳ ≤ 60 phiên) và mã mua/bán ròng nhiều nhất.
- **Phân tích cổ phiếu:** chọn mã bất kỳ; nến 15 phút/1 giờ/ngày/tuần/tháng; MA10/20/50/200, EMA20, Bollinger, Fibonacci, trendline và mẫu hình nến tự động; RSI, MACD, MFI, OBV, A/D. Ba nhóm phân tích (kỹ thuật, dòng tiền, cơ bản) có chú thích công thức. Phần dưới: BCTC quý/năm có ngày công bố; bảng chỉ số đặt số của nguồn cạnh số tự tính từ BCTC để đối chiếu (P/E, P/B, ROE, ROA, D/E, EV/EBITDA, FCF, ROS…); so sánh ngành; khối ngoại & tự doanh theo phiên; lịch sự kiện quyền.
- **Bộ lọc:** bốn nhóm tiêu chí (phạm vi, cơ bản, kỹ thuật, dòng tiền), AND/OR, mẫu có sẵn, lưu/xóa bộ lọc, ba kiểu xem kết quả, CSV, thêm vào watchlist, chọn mã để so sánh.
- **So sánh mã:** tối đa 6 mã, giá chuẩn hóa về 100 và bảng chỉ số.
- **Watchlist:** nhiều danh sách, ghi chú, khối ngoại 5 phiên, sự kiện tới, trạng thái cảnh báo.
- **Cảnh báo** (xem dưới) · Paper Trading · Máy tính rủi ro · Sao lưu.
- **Tin tức (News):** tin gắn mã từ VNDirect finfo, giữ nguyên ngôn ngữ gốc; trang Phân tích cổ phiếu có thêm tab News.

### Luyện tập, danh mục thật, phòng thí nghiệm (V3–V6)
Chỉ dùng để học và ghi chép: không có trang nào đặt lệnh thật.
- **Market replay (V3):** tua lại lịch sử từng phiên, lệnh khớp ở giá mở phiên sau, tôn trọng T+2, có chế độ ẩn mã/ngày.
- **Trade plans (V3):** kế hoạch vào/ra lệnh, tính khối lượng theo mức rủi ro; nút "Paper trade it" điền sẵn phiếu lệnh ảo và gắn nhãn *plan* cho lệnh.
- **Trading journal (V3):** nhập lệnh từ paper/replay/danh mục thật, gắn cảm xúc và lỗi, thống kê theo setup.
- **Real portfolio (V4):** ghi nạp/rút, mua/bán, cổ tức, phí; lợi suất TWR so với VN-Index và XIRR; gợi ý cổ tức từ lịch sự kiện; nhập CSV của công ty chứng khoán; tab *Finance link* đối chiếu với Thu chi để không tính trùng.
- **Scenarios & Backtest (V5):** ghi dự báo có xác suất rồi chấm Brier so với tỷ lệ nền; backtest 5 chiến lược với phí, T+2, stop-loss, chia trong mẫu/ngoài mẫu, tối ưu tham số và kiểm tra trên cả ngành.
- **Performance, System review, Broker connection (V6):** so sánh paper/replay/thật/backtest; tự rút ra điểm mạnh yếu từ nhật ký và kế hoạch; trang ghi chú nghiên cứu kết nối công ty chứng khoán (chưa kết nối).

## Cảnh báo
- Điều kiện: giá vượt lên/xuống; % tăng/giảm trong phiên; KL ≥ N × TB20; RSI/MFI cắt mức; giá cắt MA; MA nhanh cắt MA chậm; khối ngoại mua/bán ròng N phiên liên tiếp; ngành tăng/giảm trung bình ≥ X%; sự kiện quyền sắp tới; có BCTC quý mới.
- Server Docker kiểm tra mỗi phút trong giờ giao dịch, 10 phút ngoài giờ, kể cả khi đã đóng web. Chỉ báo dùng chung công thức với trang phân tích (`js/indicators.js`).
- Mỗi lần kích hoạt lưu: điều kiện, thời điểm, dữ liệu lúc đó, nguồn, ngày dữ liệu, trạng thái đã đọc (bảng `alerts`, `alert_events`; thông báo giữ 180 ngày).
- Không gửi trùng: mỗi điều kiện tối đa một thông báo cho mỗi phiên (hoặc mỗi sự kiện, mỗi kỳ BCTC). Cảnh báo giá/chỉ báo chỉ gửi trong 9:00–15:10 khi đã có nến hôm nay.
- Web hiện chuông có số chưa đọc và thông báo nổi; có thể bật thông báo của trình duyệt.
- Cảnh báo **không bao giờ** tự đặt lệnh, kể cả lệnh giả lập.

## Paper Trading
- Vốn ảo tự cấp. Reset sẽ lưu tài khoản cũ thành phiên bản lưu trữ.
- Sổ cái chỉ lưu lệnh và lần khớp. Tiền, cổ phiếu, giá vốn, lãi/lỗ đều tính lại từ đó, nên số dư không bao giờ lệch.
- Lệnh LO, lô 100, bước giá, biên độ, phí 0,15%/chiều, thuế bán 0,1%, thanh toán T+2 (~13:00).
- Giá vốn bình quân gia quyền, gồm phí mua.
- Khớp theo nến phút thật **sau** thời điểm đặt. Tối đa 20% KL mỗi nến, chia chung giữa các lệnh cùng mã. Mỗi nến chỉ xét một lần, không khớp lặp. Không có dữ liệu sổ lệnh, nên đây chỉ là ước lượng.
- Lịch phiên lấy theo các phiên VN-Index thật, nên tự bỏ qua ngày lễ và Tết. Lệnh rơi vào ngày nghỉ được chuyển sang phiên kế tiếp. Hết phiên (sau 15:10), phần chưa khớp hết hiệu lực.
- Tắt web không sao: lần mở sau, lệnh vẫn được xét khớp theo nến phút của đúng phiên đó.
- Đường vốn và các chỉ số hiệu suất (tỷ lệ thắng, profit factor, MDD, Sharpe) tính lại từ lịch sử khớp lệnh và giá đóng cửa từng phiên, có so với VN-Index.
- Mọi thời gian hiển thị theo giờ Việt Nam.

## Dữ liệu cá nhân
Watchlist, bộ lọc, tài khoản ảo, nhật ký lệnh.
- Lưu trong database `investment`, bảng `kv` (mỗi khóa là một JSON).
  - Trình duyệt giữ một bản làm việc để thao tác tức thì, sửa gì thì 0,8 giây sau tự đẩy lên database.
  - Mất kết nối: dữ liệu giữ lại trong trình duyệt và tự gửi lại. Đổi trình duyệt hay xóa dữ liệu duyệt web: mở lại là dữ liệu tự về.
  - Mỗi lần sửa, bản cũ được cất vào bảng `kv_history` (50 bản gần nhất mỗi khóa, tối đa 90 ngày).
- Thanh trên cùng có nhãn **DB**: xanh là đã lưu, vàng là đang chờ, đỏ là lỗi.
- Trang **Sao lưu / khôi phục**: xuất hoặc nhập file `.json`, đồng bộ ngay, xem tình trạng lưu trữ.

## Cấu trúc mã
- `index.html`, `css/app.css`: giao diện. Mọi đường dẫn đều tương đối, nên web chạy được ở `/investment/` lẫn khi chạy riêng.
- `js/core.js`: namespace, event bus, lưu trữ, định dạng số/ngày.
- `js/market.js`: quy tắc thị trường (bước giá, biên độ, lịch phiên, T+2, ảnh chụp giá).
- `js/data.js`: gọi API (giới hạn song song, chống gọi trùng, thử lại), cache IndexedDB, đồng bộ tăng dần.
- `js/fund.js`: dữ liệu cơ bản, khối ngoại/tự doanh, sự kiện (qua server) và các phép tính TTM, tăng trưởng, ROE, D/E, EV/EBITDA, FCF.
- `js/indicators.js`: chỉ báo kỹ thuật, A/D, %B, mẫu hình nến, Fibonacci, trendline. Server dùng lại file này cho cảnh báo.
- `js/ui.js`: bảng, biểu đồ, các thành phần giao diện.
- `js/practice.js` (replay, plans, journal), `js/portfolio.js` (danh mục thật), `js/lab.js` (news, scenarios, backtest), `js/advanced.js` (performance, system review, broker).
- `js/pages-*.js`, `js/paper.js`: các trang. `js/app.js`: điều hướng, tìm mã, lịch đồng bộ.
- `server/server.js`: web server, API `/api/kv` (dữ liệu cá nhân), `/api/market/history` (proxy giá có cache), `/api/news` (tin tức), `/api/health`; tự tạo database khi chưa có.
- `server/finfo.js`: `/api/fund/ratios`, `/api/fund/statements`, `/api/flow/investors`, `/api/flow/market`, `/api/events` (chỉ GET, có cache).
- `server/alerts.js`: bộ máy cảnh báo và API `/api/alerts…`.
- Ngoài thư mục này: `Dockerfile.investment`, dịch vụ `investment` trong `docker-compose.yml`, `apps/web/investment-proxy.ts`, `tests/investment-proxy.test.ts`.

## Kiểm tra trước khi cập nhật

Chạy từ thư mục gốc của bản Git trong PowerShell. Lệnh thứ hai dùng Impeccable đã cài trên máy lập trình để rà giao diện đang sửa. Có thể truyền `-Impeccable` kèm đường dẫn đến trình chạy nếu cài ở vị trí khác. Người dùng tải ZIP và chạy Docker không cần cài công cụ này.

```powershell
node --test tests/investment-blueprint.test.mjs tests/investment-localization.test.mjs
./tests/investment-ui.ps1
```

- Xem giao diện ở chiều rộng 390 và 1440 px. Kiểm tra tìm mã, lọc sàn, chuyển tab, bảng giá cuộn riêng, nhập CSV, Replay, Scenarios và Backtest bằng hồ sơ thử.
- Khi nhập CSV, các dòng cùng tài khoản, ngày, loại, mã, khối lượng và giá có thể là lệnh trùng. Nếu thực sự có hai lần khớp giống nhau, thêm thủ công lần thứ hai sau khi đối chiếu sao kê.
- Scenarios cần ba xác suất do người dùng nhập, tổng 100%. Kết quả chờ đủ phiên có giá đóng cửa. Backtest định giá vị thế còn mở theo giá cuối kỳ và chỉ dùng giao dịch đã đóng để tính tỷ lệ thắng.
