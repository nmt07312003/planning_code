# Cập nhật Life Planner qua GitHub

Repo: https://github.com/nmt07312003/planning_code

Repo chỉ chứa mã nguồn. Dữ liệu công việc, hành trình, cây, ảnh và tệp của mỗi người vẫn nằm trong Docker volumes trên máy của người đó.

## Người đã dùng bộ ZIP cũ

1. Trong thư mục cũ, giữ lại `.env` nếu có và `docker-compose.yml`. Không xóa Docker volumes.
2. Tải code mới bằng **Code → Download ZIP**, giải nén vào một thư mục tạm.
3. Chép code và các file `.cmd`/`.ps1` mới vào **thư mục đang dùng trước đây**. Giữ nguyên `.env` và `docker-compose.yml` cũ khi được hỏi ghi đè.
4. Mở Docker Desktop. Đóng trang web trong lúc cập nhật.
5. Bấm **CAP_NHAT.cmd**. Script kiểm tra các volume hiện có, sao lưu database cùng ảnh/tệp và khóa đăng nhập vào `backups`, rồi build API/web mới.
6. Khi hoàn tất, mở http://localhost:3000 và nhấn Ctrl+F5.

Thư mục giải nén từ ZIP chưa có lịch sử Git, nên CAP_NHAT.cmd sẽ build code đã chép vào. Lần cập nhật tiếp theo, tải ZIP mới rồi làm lại bước 3–5.

Nếu script báo không tìm thấy bản cài cũ hoặc volume không khớp, dừng tại đó và kiểm tra tên project/config. Không chạy BAT_DAU.cmd trong một thư mục mới để cố lấy lại dữ liệu.

## Dùng Git để nhận code tự động

Sau khi chuyển bản cài sang một Git checkout có cấu hình khớp với bản cũ, CAP_NHAT.cmd sẽ sao lưu, chạy `git pull --ff-only`, kiểm tra lại volume rồi build.

Máy dùng bộ ZIP lần đầu nên dùng các bước ở trên trước; không cần cài Git để cập nhật bằng ZIP.

## Cài mới trên máy chưa có dữ liệu

Tải ZIP hoặc `git clone https://github.com/nmt07312003/planning_code.git`, mở Docker Desktop rồi chạy **BAT_DAU.cmd**.

## Các file thao tác

- **BAT_DAU.cmd:** mở hoặc dựng app từ code đang có.
- **TAM_DUNG.cmd:** tạm dừng, giữ dữ liệu.
- **SAO_LUU.cmd:** sao lưu database cùng ảnh/tệp/khóa vào `backups`.
- **CAP_NHAT.cmd:** sao lưu rồi cập nhật code và build; giữ các volume cũ.

Sao lưu có file `COMPLETE.txt` mới là bộ đã hoàn tất. Giữ cả `database.dump`, `api-secrets` và các file cấu hình trong cùng bộ; chỉ file database là chưa đủ để khôi phục ảnh/tệp và khóa đăng nhập. Không đưa thư mục sao lưu lên GitHub hoặc gửi công khai.

Không dùng `docker compose down -v`, xóa volume hoặc đổi mật khẩu database trong lúc cập nhật. Script tự dừng nếu phát hiện đổi tên project, volume dữ liệu hoặc image PostgreSQL. Nó không tự nâng cấp phiên bản PostgreSQL hay tự khôi phục database sau một bản cập nhật lỗi; bộ sao lưu được giữ để phục hồi khi cần.

Tham khảo: [Compose up giữ mounted volumes](https://docs.docker.com/reference/cli/docker/compose/up/), [tên project Compose](https://docs.docker.com/compose/how-tos/project-name/).
