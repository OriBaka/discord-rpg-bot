# Diễn tập Nguyệt Đăng trước phát hành

## Mở bảng thử

Admin bot trong `ADMIN_IDS` dùng:

```text
%event admin demo
```

Hoặc `/event` với `args: admin demo`. Không cần tạo nhân vật hay đặt lịch mùa thật.
Bảng đầu có thể hiện công khai theo cơ chế reply của lệnh hiện tại; mọi phản hồi
nút là riêng tư. Chỉ admin đã mở phiên được dùng nút, và mỗi lần bấm đều kiểm tra
lại `ADMIN_IDS`. Quyền Administrator/Manage Server của Discord không thay thế
quyền admin bot.

## Bảo đảm cách ly

- Mỗi admin có một SQLite `:memory:` độc lập, chỉ có nhân vật giả tối thiểu và
  schema seasonal. Dùng chung logic nhiệm vụ, currency debit/claim, khóa lịch,
  khóa claim và phase với event thật.
- Không sao chép nhân vật, inventory hay số dư thật vào phiên; không gọi hunt,
  fish hoặc lệnh gameplay thật. Nút mô phỏng chỉ gọi record trên service RAM.
- Không ghi production seasonal tables; không cấp item/claim/title thật,
  không equip vào hồ sơ thật, không chỉnh lịch mùa thật và không đăng ký kênh.
- Không gọi scheduler, không gửi bất kỳ bản tin event nào. Skin/hồ sơ xem thử
  dùng cùng renderer ngoại hình và cùng ảnh với production, nhưng dữ liệu
  appearance và class/vũ khí đều là giả.
- Tối đa 20 phiên cùng process; mỗi admin một phiên, mở phiên mới hủy phiên cũ.
  Hết hạn cứng sau **30 phút giờ thật**, không gia hạn khi bấm nút. DB hết hạn
  được dọn mỗi phút hoặc ngay ở lần thao tác kế tiếp. Restart/shutdown làm mất
  toàn bộ phiên. Không export/import hoặc chuyển quà thử sang tài khoản thật.
- Custom ID `seasonDemo:` riêng, không đi qua handler `season:` production.
  Nút phiên đã hủy/hết hạn/restart sẽ bị từ chối.

## Checklist trên Discord

1. Mở demo: thấy banner **DIỄN TẬP — KHÔNG PHẢI EVENT THẬT** và phase announced.
   Thử Nhận xu: bị từ chối vì chưa mở.
2. Bấm **Mở hoạt động thử**. Nhận xu ngay: bị từ chối do thiếu hai mục tiêu.
3. Bấm **Mô phỏng 2 mục**: đủ hunt + fishing. Bấm lại không vượt cap.
4. **Nhận xu thử**: +20 xu giả. Bấm lại: không nhận lần hai trong ngày.
5. **Dẫn Đăng Hồ thử**: chọn qua bốn cảnh. Mở hoặc chọn ba lượt đầu chưa tăng
   xu; lượt cuối mới +20 xu giả và một đèn tế. Bấm nút cũ không tăng lần hai.
   Bấm Dẫn Đăng Hồ lại xem đoạn kết, không nhận thêm. Thử nhánh khác ở ngày sau.
6. Vào **Shop thử** → **Xem fox**: xem ảnh, giá, điều kiện và nút xác nhận.
   Chưa đủ ba đèn thì xác nhận thất bại, không trừ xu.
7. **Qua 1 ngày giả** rồi lặp bước 3–5. Ba ngày đủ ba đèn, không cần liên tiếp.
   Tiếp tục daily đến tổng cộng mười ngày, không cần thắp sau lần thứ ba:
   có 260 xu giả, đủ toàn bộ năm quà thử.
8. Xem trước và xác nhận từng quà. Bộ sưu tập thử tăng, xu giảm đúng giá;
   nút xác nhận cũ không đổi trùng quà. Không xem quà thử là quà thật.
9. Bấm **Trưng bày ...** trong bộ sưu tập, xem **Hồ sơ thử**. Với skin đã trang bị,
   nút **Đổi class THỬ** lần lượt xem kiếm, trượng, cung. Kiểm tra ảnh tải được,
   danh hiệu/khung/Đăng Hồ xuất hiện đúng. **Cất đồ thử** bỏ các hiệu ứng thử.
10. Thử **Tạm dừng thử**: kiếm xu và đổi quà đều bị chặn. **Tiếp tục thử** giữ
    lịch giả gốc. Đồng hồ giả không tự chạy theo thời gian thật.
11. **Chỉ đổi quà thử**: không làm daily/ritual được, vẫn đổi bằng xu giả còn dư.
    Có thể tạo phiên mới nếu đã tiêu hết xu.
12. **Đóng mùa thử**: nút shop/confirm cũ bị chặn, bộ sưu tập và trưng bày thử vẫn
    xem được. Nút mở active không quay lui đồng hồ hay mở lại mùa đã đóng.
13. Nhờ tài khoản khác bấm bảng: bị từ chối. Thử bỏ quyền ADMIN_IDS khỏi chủ phiên:
    nút cũng bị từ chối. **Kết thúc phiên**: mọi nút của phiên cũ vô hiệu.

Các nút điều khiển thử cố ý vẫn có mặt để kiểm tra hành vi bị từ chối.
Đây không phải UI production ẩn/hiện nút theo phase. Mốc giờ trong ảnh xem trước
thuộc đồng hồ giả; đừng dùng chúng làm lịch công bố thật.

## Chưa được xác minh bởi demo

Demo kiểm tra UI Discord và luật seasonal với dữ liệu cách ly, **không thay thế**:
- Smoke test token/quyền gửi thật, emoji/font/render của từng Discord client.
- Giao nhận bản tin thật, retry mạng và restart Railway đang gửi.
- Kiểm tra gameplay hook thật; các hook có test tự động riêng.
- Hiệu năng nhiều người chơi đồng thời hoặc chiến lược vận hành nhiều replica.

Chỉ đặt lịch production sau khi đã chọn ngày và duyệt checklist. Lịch đã tạo
không có giao diện hủy/dời; tuyệt đối không dùng schedule thật chỉ để diễn tập.
Nguyệt Đăng vẫn không có lịch seed mặc định.


### Kiểm tra thêm cho chuyến Rừng Sương

- Đang ở cảnh hai, đóng bảng rồi mở lại Dẫn Đăng Hồ: vẫn ở cảnh hai.
- Các lựa chọn thay lời dẫn và có ba kết thúc, nhưng tất cả thưởng bằng nhau.
- Thử nút cảnh trước hoặc bấm liên tiếp: chỉ tiến một bước, không nhảy cảnh.
- Tạm dừng giữa chuyến: không chọn tiếp được; resume cùng ngày tiếp tục được.
- Qua ngày giả khi chưa xong: chuyến cũ không dùng được; cần daily ngày mới.
- Chuyển exchange/closed khi còn cảnh cuối: không thể hoàn thành/nhận xu.
- Bảng thử không đưa lệnh văn bản production cho lựa chọn trong RAM.

Lưu ý: demo vẫn mất tiến độ khi restart. Tính lưu chuyến đi qua restart của
production được kiểm tra tự động với DB file; không dùng demo RAM để chứng
minh độ bền volume Railway.
