# Cập nhật Life Planner qua GitHub

Repo: https://github.com/nmt07312003/planning_code

Repo chỉ chứa mã nguồn. Dữ liệu công việc, hành trình, cây, ảnh và tệp của mỗi người vẫn nằm trong Docker volumes trên máy của người đó. Dữ liệu Thu chi nằm riêng trong volume `finance_data`, hoặc thư mục dữ liệu đã được cấu hình trước đó; bộ cập nhật kiểm tra và giữ đúng chỗ lưu này.

## Người đã dùng bộ ZIP cũ

1. Trong thư mục đang dùng, giữ lại `.env`, `docker-compose.override.yml` (nếu có) và `backups/`. Nếu đã sửa trực tiếp `docker-compose.yml`, sao chép riêng bản cũ để đối chiếu cấu hình. Không xóa Docker volumes hay container cũ; dùng `TAM_DUNG.cmd` hoặc Stop nếu muốn dừng app.
2. Tải code mới bằng **Code → Download ZIP**, giải nén toàn bộ.
3. Chép toàn bộ nội dung bên trong thư mục ZIP đã giải nén vào thư mục đang dùng, chọn ghi đè mã nguồn. Dùng `docker-compose.yml` mới để thêm module Thu chi; giữ `.env` và cấu hình override cũ. Nếu có tùy chỉnh trực tiếp Compose, đưa các tùy chỉnh cần thiết sang bản mới trước khi cập nhật; script sẽ dừng khi chỗ lưu dữ liệu không khớp. Giữ đủ `CAP_NHAT.ps1` và `planner-installation.ps1` cùng các file còn lại, không chạy riêng một file trong ZIP chưa giải nén.
4. Mở Docker Desktop. Đóng trang web trong lúc cập nhật.
5. Bấm **CAP_NHAT.cmd**. Script tìm bản Life Planner cũ (kể cả đã Stop), xác định đúng project và đối chiếu các volume/kết nối database. Nó thêm `COMPOSE_PROJECT_NAME` vào `.env` khi chưa có để các lần mở/dừng sau vẫn dùng đúng project cũ. Sau đó nó sao lưu database cùng ảnh/tệp, khóa đăng nhập, dữ liệu Thu chi và Đầu tư đang có vào `backups`, rồi build API/web/Thu chi/Đầu tư mới.
6. Khi hoàn tất, mở http://localhost:3000 và nhấn Ctrl+F5.

Thư mục giải nén từ ZIP chưa có lịch sử Git, nên CAP_NHAT.cmd sẽ build code đã chép vào. Lần cập nhật tiếp theo, tải ZIP mới rồi làm lại bước 3–5.

Ví dụ: bản cũ dùng project `open-sunsama`, nhưng ZIP mới nằm ở `D:\source_code\planning_code-main`. Nếu đó là bản Life Planner duy nhất trên máy, script sẽ nhận diện `open-sunsama`, giữ volume `open-sunsama_postgres_data` và `open-sunsama_api_secrets`. Máy người khác vẫn dùng project riêng của họ.

Nếu có nhiều bản Life Planner, đặt `COMPOSE_PROJECT_NAME=tên-project-muốn-dùng` trong `.env` để chọn. Script sẽ không tự đoán khi nhiều bản cài cùng tồn tại.

Nếu script báo không tìm thấy bản cài cũ, volume không khớp hoặc cấu hình database/khóa thay đổi, dừng tại đó. Các container cũ phải còn tồn tại để tự nhận diện; nếu đã xóa container nhưng vẫn giữ volume, cần kiểm tra cấu hình riêng. Không chạy BAT_DAU.cmd trong một thư mục mới để cố lấy lại dữ liệu.

## Dùng Git để nhận code tự động

Sau khi chuyển bản cài sang một Git checkout có cấu hình khớp với bản cũ, CAP_NHAT.cmd sẽ sao lưu, chạy `git pull --ff-only`, kiểm tra lại volume rồi build.

Máy dùng bộ ZIP lần đầu nên dùng các bước ở trên trước; không cần cài Git để cập nhật bằng ZIP.

## Cài mới trên máy chưa có dữ liệu

Tải ZIP hoặc `git clone https://github.com/nmt07312003/planning_code.git`, mở Docker Desktop rồi chạy **BAT_DAU.cmd**.

## Các file thao tác

- **BAT_DAU.cmd:** mở hoặc dựng app từ code đang có.
- **TAM_DUNG.cmd:** tạm dừng, giữ dữ liệu.
- **SAO_LUU.cmd:** sao lưu database cùng ảnh/tệp/khóa, dữ liệu Thu chi và Đầu tư vào `backups`.
- **CAP_NHAT.cmd:** sao lưu rồi cập nhật code và build; giữ các volume cũ.

Sao lưu có file `COMPLETE.txt` mới là bộ đã hoàn tất. Giữ cả `database.dump`, `investment.dump` (khi đã dùng Đầu tư), `api-secrets` và các file cấu hình trong cùng bộ; chỉ file database là chưa đủ để khôi phục ảnh/tệp và khóa đăng nhập. Không đưa thư mục sao lưu lên GitHub hoặc gửi công khai.

Không dùng `docker compose down -v`, xóa volume hoặc đổi mật khẩu database trong lúc cập nhật. Script tự dừng nếu phát hiện đổi tên project, volume dữ liệu hoặc image PostgreSQL. Nó không tự nâng cấp phiên bản PostgreSQL hay tự khôi phục database sau một bản cập nhật lỗi; bộ sao lưu được giữ để phục hồi khi cần.

Tham khảo: [Compose up giữ mounted volumes](https://docs.docker.com/reference/cli/docker/compose/up/), [tên project Compose](https://docs.docker.com/compose/how-tos/project-name/).
