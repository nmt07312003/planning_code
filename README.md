# Life Planner

Web lập kế hoạch cá nhân: lịch, công việc, thư viện việc, lộ trình, tập trung, thống kê, giữ chuỗi và khu vườn **Dành cho nbteaa**.

Repo chỉ có mã nguồn sạch. Mỗi người chạy app trên máy riêng và giữ dữ liệu riêng trong Docker volumes.

## Ba chức năng

Mở <http://localhost:3000> rồi chọn một trong ba chức năng. Mỗi chức năng là một ứng dụng riêng trong repo, chạy chung một lần `BAT_DAU.cmd`:

| Chức năng | Địa chỉ | Mã nguồn | Dữ liệu |
| --- | --- | --- | --- |
| **Lịch**: công việc, lộ trình, tập trung, giữ chuỗi, khu vườn | `/app/…` | `apps/web`, `apps/api` | PostgreSQL, database `opensunsama`; volume `api_secrets` cho ảnh/tệp |
| **Thu chi**: thu nhập, chi tiêu, ngân sách, tiết kiệm | `/finance/` | `apps/finance` | volume `finance_data` |
| **Đầu tư**: thị trường, dòng tiền, phân tích cổ phiếu, cảnh báo, giao dịch giả lập | `/investment/` | `apps/investment` | PostgreSQL, database `investment` |

Thanh đầu của mỗi chức năng có nút chuyển sang hai chức năng còn lại.

## Lịch tuần và bảng công việc

- Lịch Tổng quan hiển thị **06:00–24:00**; khung Thư viện việc nằm cạnh lịch trên máy tính và máy tính bảng để kéo hoạt động vào giờ trống. Đầu ngày và cột giờ được ghim khi cuộn; thống kê gọn, chi tiết Giữ chuỗi mở bằng nút ở đầu trang.
- Các việc cùng giờ được xếp cạnh nhau. Ngày nhiều việc song song tự nới rộng; kéo ngang để xem các ngày còn lại.
- Bấm **“việc song song”** dưới đầu ngày để xem đầy đủ tên, giờ, mở chi tiết hoặc xóa việc.
- Bảng công việc mặc định **Một tuần**, từ Thứ Hai đến Chủ Nhật. Mũi tên đổi trọn tuần; chọn **Một ngày** để xem riêng ngày đã chọn. Các cột có màu pastel và tiến độ hoàn thành.

## Tập trung, thống kê và hành trình

- **Tập trung** mở danh sách việc của hôm nay. Chọn ngày khác để xem kế hoạch ngày đó, chọn một việc rồi bấm bắt đầu ở bộ đếm. Bên dưới là từng phiên tập trung và thời gian thực sự làm trong ngày.
- **Thống kê** có chọn 14 ngày qua, một tuần hoặc 7 ngày từ ngày chọn. Mẫu Thư viện được tính khi đã thêm vào một ngày. Bấm ô thời gian hoặc một ngày trên biểu đồ để mở Tập trung.
- **Hành trình 30 ngày**: bấm Thêm hành trình, nhập tên/ngày rồi chọn **Tạo & bắt đầu**. Hành trình được lưu và hiển thị ngay tại Thống kê; có sửa, xóa và check ngày độc lập với công việc.
- **Thư viện việc** hiện danh sách và tìm kiếm trước. Nút Thêm hoạt động mở form tạo mẫu riêng.

## Nhìn lại & giải trình, khôi phục chuỗi

- Mục riêng **Nhìn lại & giải trình** gom công việc chưa hoàn thành/hoàn thành muộn, ngày chưa đạt mục tiêu chuỗi và bước Lộ trình quá ngày dự kiến. Chỉ tính **sau khi ngày kết thúc**, theo múi giờ của bạn.
- Bảng công việc có liên kết giải trình trên ngày đã qua. Trong Lộ trình, mở bước và đặt **Ngày dự kiến hoàn thành**, rồi Lưu & đóng; bước chưa đặt ngày không bị tính trễ.
- Ghi lý do theo từng mục hoặc dùng cùng một lý do cho các mục của cả ngày. Lịch sử đã ghi nhận được lưu riêng, giữ lại khi việc gốc chuyển ngày hoặc bị xóa.
- Với mục Giữ chuỗi, sau khi ghi lý do có thể chọn **Khôi phục chuỗi cho ngày này**. Ngày khôi phục có dấu riêng và nối lại chuỗi; công việc, thời gian thực tế và số việc hoàn thành không bị thay đổi. Sửa giải trình và bỏ chọn để gỡ lần khôi phục đó.
- Mặc định xem 30 ngày gần nhất; chọn ngày để xem lịch sử xa hơn. Nhật ký lưu tối đa 1000 mục và không tự xóa mục cũ.

## Dùng ảnh và tệp đính kèm

- **Lộ trình → Tài liệu tham khảo của lộ trình:** lưu đề bài, kế hoạch, tài liệu dùng chung cho cả dự án. Có thể kéo thả nhiều tệp và tìm theo tên.
- **Mở một thẻ trong Lộ trình:** thêm ảnh minh họa, đề bài hoặc kết quả của riêng bước đó trong ghi chú, rồi bấm **Lưu & đóng**. Có thể dán ảnh bằng Ctrl+V.
- **Mở một Công việc → Tài liệu của công việc:** thêm các tệp cần dùng khi thực hiện việc đó. Tệp trong ghi chú cũng mở xem được sau khi lưu.
- Bấm tên hoặc hình thu nhỏ để xem ảnh, PDF, video và văn bản ngay trong web. Ảnh/PDF có phóng to; Word, Excel, PowerPoint và ZIP tải về để mở bằng ứng dụng phù hợp.
- Tệp của bản chạy riêng được lưu trong volume `api_secrets`, cùng vùng sao lưu ảnh/tệp hiện có; không cần cấu hình S3. Khi cập nhật hãy giữ volume này.

## Mở lần đầu

1. Mở Docker Desktop.
2. Chọn **Code → Download ZIP**, giải nén toàn bộ.
3. Bấm **BAT_DAU.cmd**, chờ build xong rồi mở <http://localhost:3000>.
4. Bấm **TAM_DUNG.cmd** khi muốn tạm dừng; dữ liệu được giữ lại.

## Đang dùng bản cũ và muốn cập nhật

**Ba bước, xem [CACH-CAP-NHAT.txt](CACH-CAP-NHAT.txt):** tải ZIP mới, giải nén vào một thư mục cố định (không phải Downloads hay Desktop, vì `backups` sẽ nằm trong đó), bấm **CAP_NHAT.cmd** trong thư mục vừa giải nén.

Script tìm bản Life Planner hiện có, kể cả khi container đang dừng. Nếu bạn giải nén ra thư mục mới, nó tự chép `.env` và `docker-compose.override.yml` (nếu có) từ thư mục cũ sang, không ghi đè file đã có, rồi ghi nhớ đúng tên project vào `.env`. Chép đè vào thư mục đang dùng vẫn được như trước. Nếu đã sửa trực tiếp `docker-compose.yml`, đưa phần sửa sang bản mới; script sẽ dừng khi chỗ lưu dữ liệu không khớp. Lỡ bấm **BAT_DAU.cmd** trong thư mục mới thì nó dừng lại và nhắc dùng CAP_NHAT.cmd, không tạo bản cài trống.

Script chỉ tiếp tục khi xác định được bản cài và đối chiếu đúng các volume, kết nối database và khóa đã cấu hình. Nếu có nhiều bản cài mà bạn chưa chọn project trong `.env`, nó sẽ dừng. Sau đó script sao lưu database cùng ảnh/tệp/khóa trước khi build. Với Git checkout sạch, nó tự chạy `git pull --ff-only` trước khi build.

Xem từng bước trong **[GITHUB-CAP-NHAT.md](GITHUB-CAP-NHAT.md)**. Máy đã dùng bộ ZIP cũ không cần cài Git để cập nhật bằng ZIP.

| File | Chức năng |
| --- | --- |
| `BAT_DAU.cmd` | Dựng/mở app từ code đang có |
| `TAM_DUNG.cmd` | Tạm dừng, giữ dữ liệu |
| `CAP_NHAT.cmd` | Sao lưu rồi cập nhật và build |
| `SAO_LUU.cmd` | Sao lưu database, ảnh/tệp, khóa đăng nhập, dữ liệu Thu chi và Đầu tư |
| `KHOI_PHUC.cmd` | Đưa Lịch, Thu chi, Đầu tư, ảnh/tệp và khóa về đúng lúc của một bộ sao lưu |

Các bản sao lưu nằm trong `backups/`, được loại khỏi Git và Docker build context. Không xóa volume hoặc chạy `docker compose down -v` khi cập nhật.

### Khôi phục từ bản sao lưu

Bấm **KHOI_PHUC.cmd** trong thư mục Life Planner đang chạy. Script liệt kê các bộ sao lưu hoàn chỉnh (có `COMPLETE.txt`), mới nhất ở trên; nhấn Enter để chọn bộ mới nhất hoặc gõ số của bộ khác, rồi gõ `Y` để xác nhận.

- Trước khi khôi phục, nó tự sao lưu dữ liệu hiện tại thành một bộ mới có `BEFORE_RESTORE.txt`. Bộ này không hiện trong danh sách mặc định; muốn hoàn tác thì chạy `KHOI_PHUC.cmd -Backup <tên thư mục đó>`.
- Mỗi database được khôi phục vào một bản tạm trước, xong mới thay vào. Nếu lỗi giữa chừng, database cũ được giữ nguyên và app được mở lại.
- Ảnh, tệp, khóa đăng nhập và dữ liệu Thu chi được thay bằng đúng nội dung trong bộ sao lưu. Phần nào bộ sao lưu không có (ví dụ chưa dùng Đầu tư) thì giữ nguyên.
- Chỉ chạy được trong thư mục mà bản cài đang chạy, và chỉ khi máy có đúng một bản Life Planner.

## Dữ liệu nằm ở đâu?

- `postgres_data`: công việc, lộ trình, hành trình 30 ngày, giữ chuỗi, kế hoạch vườn. Database riêng `investment` trong cùng volume giữ watchlist, bộ lọc, tài khoản giao dịch giả lập và cảnh báo của Đầu tư.
- `api_secrets`: khóa đăng nhập, ảnh cây và tệp đính kèm của Lộ trình.
- `redis_data`: dữ liệu Redis của app.

Tên đầy đủ thường có tiền tố project `life-planner-friend_` hoặc `open-sunsama_`. Script cập nhật nhận diện tên thực tế của bản cũ, không gán cùng một tên cho mọi máy. Nó sẽ dừng nếu không tìm thấy bản cài cũ hoặc nếu cấu hình trỏ sang volume khác.

Để chỉ kiểm tra nhận diện mà không sao lưu, ghi `.env`, dừng hay mở app, chạy:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\CAP_NHAT.ps1 -CheckOnly
```

Kiểm tra logic bộ cập nhật, không gọi Docker thật:

```powershell
powershell -NoProfile -File .\tests\update-helper.tests.ps1
```

## Duy trì chuỗi và hành trình

- Trong **Giữ chuỗi**, bấm **Duy trì tiếp** để lên lịch thêm sau đợt đã có. Mỗi đợt chọn tối đa 90 ngày; số ngày của chuỗi vẫn tiếp tục trên cùng hoạt động/nhóm, giữ lịch sử và ngày nghỉ. Lên lịch không tự cộng ngày hoàn thành.
- Nút thùng rác trên thẻ gỡ chuỗi khỏi theo dõi và có **Hoàn tác**. Công việc và lịch sử được giữ; có thể bật lại trong Thư viện việc hoặc phần quản lý nhóm.
- Trong **Thống kê → Hành trình mỗi ngày**, bấm **Gia hạn hành trình** để thêm ngày vào hành trình hiện tại, giữ ngày bắt đầu và dấu check. Mỗi lần thêm tối đa 365 ngày, tổng tối đa 3650 ngày; lịch chia từng trang 30 ngày.
- Trong **Nhìn lại & giải trình**, mục đã xóa nằm ở tab **Đã xóa**, không tự xuất hiện lại. Bấm **Khôi phục mục** để đưa lại vào danh sách. Việc gốc, kết quả hoàn thành và ngày đã khôi phục chuỗi vẫn được giữ.

## Hướng dẫn và mã nguồn

- [Cách dùng đầy đủ](HUONG-DAN-MO-WEB.txt)
- [Mã nguồn gốc và tài liệu upstream](README-UPSTREAM.md)
- [Giấy phép MIT](LICENSE)

Bộ đọc PDF dùng PDF.js của Mozilla, theo [giấy phép Apache 2.0](apps/web/public/third-party/pdfjs-LICENSE.txt).

Ứng dụng dùng Bun, React/Vite và Hono, với PostgreSQL và Redis khi self-host. Lệnh Docker được đóng gói sẵn cho người dùng Windows; các nền tảng khác có thể chạy `docker compose up -d --build` tại thư mục repo.

### Lịch, Thu chi và Đầu tư trong cùng Life Planner

Mở `http://localhost:3000` rồi chọn **Lịch**, **Thu chi** hoặc **Đầu tư**. Trên thanh đầu của các màn Lịch có nút **Chuyển sang Thu chi** và **Đầu tư**; trong Thu chi có nút **Chuyển sang Lịch** và **Chuyển sang Đầu tư**; menu của Đầu tư có Lịch và Thu chi. Thu chi chạy ở `/finance/`, Đầu tư ở `/investment/`; `BAT_DAU.cmd` bật cả ba phần. Dữ liệu lịch vẫn ở PostgreSQL, dữ liệu thu chi được lưu riêng trong volume `finance_data`. Không chép dữ liệu tài chính vào Git.

Trong Thu chi, **Tổng quan** hiển thị tổng thu nhập và tổng chi, có bộ lọc tháng và biểu đồ cột theo tháng/lũy kế. Tiết kiệm được theo dõi riêng khi bạn ghi khoản thực tế. **Tiết kiệm tháng** chứa mục tiêu tháng và Nhật ký tích lũy. **Mục tiêu lớn** có trang riêng. Tổng tích lũy chỉ tính các khoản đã ghi vào Nhật ký, không tự lấy thu trừ chi. Xóa mục tiêu lớn giữ lại khoản tích lũy ở tiết kiệm chung.

**Lịch chi tiêu** tô màu theo mức chi trong tháng. Bấm một ngày để xem, thêm hoặc sửa khoản chi; có thể lọc cá nhân, thiết yếu - gia đình và khoản chi lớn. Ngày chưa ghi được để trống. Nếu thực sự không chi, bấm **Xác nhận ngày này không chi**; thêm khoản chi vào ngày đó sẽ tự bỏ xác nhận.

**Báo cáo & phân tích** gồm biểu đồ cột theo tuần, tổng chi và trung bình trên 7 ngày, xu hướng thu/chi theo tháng (3, 6 hoặc 12 tháng), cùng nhận xét từ số đã ghi. Bấm cột tuần để mở đúng ngày và nhóm chi trên lịch. Bộ lọc ngày/nhóm chi được giữ trong URL để tải lại hoặc quay lại. Tháng chưa có dữ liệu được để trống; khoản chưa điền số tiền có nhắc riêng.

Trong **Ngân sách**, đặt hạn mức cho tất cả chi tiêu, cả nhóm **Chi tiêu cá nhân**, cả nhóm **Chi tiêu thiết yếu - gia đình**, hoặc từng hoạt động riêng trong tháng. Hạn mức nhóm tính mọi khoản chi thuộc nhóm, kể cả hoạt động mới và khoản nhập trực tiếp. Báo cáo nhắc khi đã dùng ít nhất 80% hạn mức hoặc chi vượt ngân sách. Các hạn mức được theo dõi riêng, không cộng chồng. So sánh tháng hiện tại dùng cùng khoảng ngày của tháng trước. Phần thu nhập còn lại sau chi được tách khỏi số tiền đã tiết kiệm.

### Đầu tư

**Đầu tư** dùng dữ liệu công khai miễn phí của VNDirect (giá, chỉ số, BCTC, khối ngoại/tự doanh, sự kiện quyền), có thể trễ vài phút và không phải khuyến nghị đầu tư. Gồm Tổng quan thị trường, Bảng giá, Dòng tiền & Heatmap, Phân tích cổ phiếu, Bộ lọc, So sánh mã, Watchlist, Cảnh báo, Paper Trading (vốn ảo) và Máy tính rủi ro. Cảnh báo được server kiểm tra cả khi đã đóng web và không bao giờ tự đặt lệnh. Xem chi tiết trong [apps/investment/README.md](apps/investment/README.md).

Lần đầu mở, Đầu tư tự tạo database `investment` trong PostgreSQL đang có; database của Lịch không bị thay đổi. Trình duyệt tải khoảng 2 năm giá cho danh sách mã theo dõi, nên lần đầu mất khoảng một phút.

`CAP_NHAT.cmd`/`SAO_LUU.cmd` sao lưu dữ liệu Đầu tư thành `investment.dump` trong cùng thư mục sao lưu. `CAP_NHAT.cmd`/`SAO_LUU.cmd` sao lưu cả dữ liệu Thu chi nếu đã cài module này và kiểm tra chỗ lưu không thay đổi khi cập nhật. Với bản Thu chi chạy riêng có dữ liệu, sao lưu và chuyển đúng thư mục dữ liệu trước khi bật phần tích hợp; không nhập lại từng khoản hay chạy hai máy chủ cùng ghi vào một thư mục.
