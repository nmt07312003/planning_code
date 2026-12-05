# Life Planner

Web lập kế hoạch cá nhân: lịch, công việc, thư viện việc, lộ trình, tập trung, thống kê, giữ chuỗi và khu vườn **Dành cho nbteaa**.

Repo chỉ có mã nguồn sạch. Mỗi người chạy app trên máy riêng và giữ dữ liệu riêng trong Docker volumes.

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

**Giữ nguyên `.env`, tên project và các volume Docker đang dùng.**

Tải ZIP mới, giữ lại `.env` và `docker-compose.yml` cũ nếu có, rồi chạy **CAP_NHAT.cmd**. Có thể chép code vào thư mục cũ hoặc giải nén sang thư mục mới: script sẽ tìm bản Life Planner hiện có, kể cả khi container đang dừng, và ghi nhớ đúng tên project vào `.env`.

Script chỉ tiếp tục khi xác định được bản cài và đối chiếu đúng các volume, kết nối database và khóa đã cấu hình. Nếu có nhiều bản cài mà bạn chưa chọn project trong `.env`, nó sẽ dừng. Sau đó script sao lưu database cùng ảnh/tệp/khóa trước khi build. Với Git checkout sạch, nó tự chạy `git pull --ff-only` trước khi build.

Xem từng bước trong **[GITHUB-CAP-NHAT.md](GITHUB-CAP-NHAT.md)**. Máy đã dùng bộ ZIP cũ không cần cài Git để cập nhật bằng ZIP.

| File | Chức năng |
| --- | --- |
| `BAT_DAU.cmd` | Dựng/mở app từ code đang có |
| `TAM_DUNG.cmd` | Tạm dừng, giữ dữ liệu |
| `CAP_NHAT.cmd` | Sao lưu rồi cập nhật và build |
| `SAO_LUU.cmd` | Sao lưu database, ảnh/tệp và khóa đăng nhập |

Các bản sao lưu nằm trong `backups/`, được loại khỏi Git và Docker build context. Không xóa volume hoặc chạy `docker compose down -v` khi cập nhật.

## Dữ liệu nằm ở đâu?

- `postgres_data`: công việc, lộ trình, hành trình 30 ngày, giữ chuỗi, kế hoạch vườn.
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

## Hướng dẫn và mã nguồn

- [Cách dùng đầy đủ](HUONG-DAN-MO-WEB.txt)
- [Mã nguồn gốc và tài liệu upstream](README-UPSTREAM.md)
- [Giấy phép MIT](LICENSE)

Bộ đọc PDF dùng PDF.js của Mozilla, theo [giấy phép Apache 2.0](apps/web/public/third-party/pdfjs-LICENSE.txt).

Ứng dụng dùng Bun, React/Vite và Hono, với PostgreSQL và Redis khi self-host. Lệnh Docker được đóng gói sẵn cho người dùng Windows; các nền tảng khác có thể chạy `docker compose up -d --build` tại thư mục repo.
