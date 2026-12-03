# Life Planner

Web lập kế hoạch cá nhân: lịch, công việc, thư viện việc, lộ trình, tập trung, thống kê, giữ chuỗi và khu vườn **Dành cho nbteaa**.

Repo chỉ có mã nguồn sạch. Mỗi người chạy app trên máy riêng và giữ dữ liệu riêng trong Docker volumes.

## Mở lần đầu

1. Mở Docker Desktop.
2. Chọn **Code → Download ZIP**, giải nén toàn bộ.
3. Bấm **BAT_DAU.cmd**, chờ build xong rồi mở <http://localhost:3000>.
4. Bấm **TAM_DUNG.cmd** khi muốn tạm dừng; dữ liệu được giữ lại.

## Đang dùng bản cũ và muốn cập nhật

**Giữ nguyên `.env`, tên project và các volume Docker đang dùng.**

Tải ZIP mới, chép code vào thư mục cũ, giữ lại `.env` và `docker-compose.yml` cũ, rồi chạy **CAP_NHAT.cmd**. Script sao lưu database cùng ảnh/tệp/khóa trước khi build. Với Git checkout sạch, nó tự chạy `git pull --ff-only` trước khi build.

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

Tên đầy đủ thường có tiền tố project `life-planner-friend_`. Script cập nhật sẽ dừng nếu không tìm thấy bản cài cũ hoặc nếu cấu hình trỏ sang volume khác.

## Hướng dẫn và mã nguồn

- [Cách dùng đầy đủ](HUONG-DAN-MO-WEB.txt)
- [Mã nguồn gốc và tài liệu upstream](README-UPSTREAM.md)
- [Giấy phép MIT](LICENSE)

Ứng dụng dùng Bun, React/Vite và Hono, với PostgreSQL và Redis khi self-host. Lệnh Docker được đóng gói sẵn cho người dùng Windows; các nền tảng khác có thể chạy `docker compose up -d --build` tại thư mục repo.
