---
name: design-system
description: Hệ thống thiết kế của Ví Khéo – nguyên tắc, design token (màu sáng/tối, chữ, khoảng cách), component, quy trình thiết kế màn hình trên Figma, viết đặc tả màn hình và làm prototype. Dùng khi tạo hoặc sửa màn hình, component, màu sắc; khi thiết kế hoặc đọc file Figma; khi viết đặc tả màn hình trong docs/design/screens; khi làm prototype HTML để test với sinh viên; khi review giao diện trước khi merge.
---

# Skill: Design System & Prototype – Ví Khéo

## 1. Giai đoạn & phụ trách

| Giai đoạn | Sprint | Việc chính |
| :--- | :--- | :--- |
| 2 – Design System & Prototype | Sprint 0 -> 1 | Chốt nguyên tắc, token, component · đặc tả 4 màn hình · prototype `home.html` để test A3 |
| 2 – Design System & Prototype | Đầu Sprint 2, Sprint 3 | Cập nhật đặc tả màn hình của các User Story trong Sprint, **trước** khi PA viết PRD |
| 4 – Vibe Code | Mỗi Pull Request giao diện | Soát giao diện thật trên điện thoại theo checklist mục 8 |

- **Phụ trách chính:** Lê Thị Nhật Vy, Phạm Viết Hưng
- **Review:** Lê Thị Phát, Nguyễn Đức Minh Nghĩa (người code giao diện)

> **Thiết kế gồm 3 phần, mỗi phần là nguồn chuẩn của một thứ** (cập nhật 05/12/2026 – nhóm dùng Figma):
>
> | Nguồn | Là nguồn chuẩn của | Ở đâu |
> | :--- | :--- | :--- |
> | Skill này mục 4.2, 4.3 | Giá trị token (màu sáng/tối, cỡ chữ, khoảng cách), danh sách component | Repo |
> | File Figma | Bố cục, hình ảnh từng màn hình và từng trạng thái, prototype bấm thử | Figma (link ghi ở `docs/design/README.md`) |
> | Đặc tả `docs/design/screens/<ScreenName>.md` | Chữ hiển thị nguyên văn, trạng thái, thao tác, ngoài phạm vi – thứ AI đọc khi viết PRD và code | Repo |
>
> Hai bên lệch nhau -> không tự chọn bên nào, báo cặp UI/UX sửa cho khớp (mục 4.6).

## 2. Khi nào dùng / không dùng

**Dùng khi:** tạo/sửa màn hình, component · chọn màu, cỡ chữ · viết đặc tả màn hình · làm prototype HTML · review giao diện trong Pull Request.

**Không dùng khi:** viết công thức tính tiền, lưu dữ liệu (-> `budget-logic`) · viết yêu cầu, AC (-> `product-requirements`).

**Skill hỗ trợ (chỉ để gợi ý, không ghi đè token ở mục 4.2):**

| Skill | Dùng để |
| :--- | :--- |
| `ui-ux-pro-max` | Tra quy tắc UX/accessibility cho app tài chính mobile, ví dụ: `python .agents/skills/ui-ux-pro-max/scripts/search.py "fintech mobile budget" --domain ux` |

Gợi ý nào muốn dùng -> sửa skill này qua Pull Request (cặp UI/UX duyệt), rồi mới dùng trong code.

## 3. Đầu vào

- `docs/discovery/03-personas.md` – Persona Minh, Persona Vy (dùng một tay, ngại thao tác nhiều)
- `docs/discovery/06-journey-features.md` – User Story trong Sprint
- `docs/requirements/data-analysis.md` – thực thể, enum, mã lỗi (`ERR_…`), trường hợp biên (`EC-xx`), quy tắc (`BR-xx`): mỗi cái cần một trạng thái màn hình thể hiện (mẫu do `product-requirements` mục 4.1 sinh ra)
- `docs/design/screens/` – đặc tả màn hình hiện có
- File Figma của nhóm (link ở `docs/design/README.md`) – frame các màn hình, Variables, component

## 4. Quy trình và nội dung

### 4.1 Nguyên tắc thiết kế

| Nguyên tắc | Quy định đo được | Truy về |
| :--- | :--- | :--- |
| **Ghi nhanh** | Từ màn hình chính đến lúc lưu tối đa **3 thao tác** (`+ Ghi khoản chi` -> gõ số tiền -> `Lưu`; danh mục mặc định `Ăn uống`). Mục tiêu < 5 giây. | HMW1, P2 |
| **Một con số** | Màn hình chính chỉ có 1 số to: *Hôm nay còn được tiêu* (hoặc *Ngân sách tháng còn lại* khi bật chế độ `MONTHLY_ONLY` ở US26). Không biểu đồ trên màn hình chính. | HMW2, P3 |
| **Một tay** | Nút chính, bàn phím số ở nửa dưới màn hình. Vùng chạm tối thiểu **48 x 48 px**. | Persona Minh |
| **Không emoji** | Trạng thái thể hiện bằng màu token và chữ. | Quy tắc chung |
| **Không quảng cáo, không đăng nhập** | Mở app là dùng được ngay. | P2 |

### 4.2 Design token

#### Bảng token giao diện sáng (Light Mode – mặc định, khớp `src/theme/colors.ts`)

```css
:root {
  --color-primary:        #4F46E5; /* Nút chính, tab đang chọn */
  --color-on-primary:     #FFFFFF; /* Chữ/icon trên nền --color-primary */
  --color-primary-light:  #EEF2FF; /* Nền thẻ ngân sách */
  --color-success:        #10B981; /* Nền/thanh: an toàn */
  --color-warning:        #F59E0B; /* Nền/thanh: sắp chạm hạn mức */
  --color-danger:         #EF4444; /* Nền/thanh: vượt hạn mức */
  /* Màu CHỮ trạng thái – tương phản >= 4.5:1 trên nền trắng #FFFFFF */
  --color-success-text:   #047857;
  --color-warning-text:   #B45309;
  --color-danger-text:    #DC2626;
  --color-warning-light:  #FFFBEB; /* Nền khung cảnh báo (thêm 21/11) */
  --color-scrim:          rgba(17, 24, 39, 0.45); /* Lớp phủ sau hộp thoại (#111827 độ mờ 45%, thêm 21/11) */
  --color-bg-page:        #F9FAFB;
  --color-bg-card:        #FFFFFF;
  --color-text-primary:   #111827;
  --color-text-secondary: #6B7280;
  --color-border:         #E5E7EB;
  /* Màu danh mục – chỉ dùng trong DonutChart và chấm/icon màu cạnh tên danh mục,
     luôn đi kèm tên + số, không dùng màu làm cách duy nhất để phân biệt */
  --color-cat-an-uong:    #F97316;
  --color-cat-di-chuyen:  #0EA5E9;
  --color-cat-nha-tro:    #8B5CF6;
  --color-cat-hoc-tap:    #14B8A6;
  --color-cat-mua-sam:    #EC4899;
  --color-cat-khac:       #94A3B8;
}
```

Không dùng `--color-warning` làm màu chữ trên nền trắng (tương phản khoảng 2:1). Chữ trạng thái luôn dùng biến `*-text`.

#### Bảng token giao diện tối (Dark Mode – mở khoá US26 AC4, Vy & Hưng duyệt 05/12/2026)

Bộ token tối phục vụ `themeMode = SYSTEM | LIGHT | DARK` (US26), bảo đảm tương phản chữ WCAG AA >= 4.5:1 trên cả nền thẻ `#1F2937` và nền trang `#111827`:

```css
[data-theme="dark"] {
  --color-bg-page:        #111827; /* Nền trang tối */
  --color-bg-card:        #1F2937; /* Nền thẻ, bottom sheet, hộp thoại */
  --color-border:         #374151; /* Đường viền thẻ, ô nhập */
  --color-text-primary:   #F9FAFB; /* Tương phản 14.05:1 trên #1F2937 · 16.98:1 trên #111827 */
  --color-text-secondary: #9CA3AF; /* Tương phản 5.78:1 trên #1F2937 · 6.99:1 trên #111827 */
  --color-primary:        #818CF8; /* Tương phản 4.92:1 (>= 4.5:1) trên #1F2937 · 5.95:1 trên #111827 */
  --color-on-primary:     #111827; /* Chữ/icon trên nền --color-primary #818CF8 (5.95:1) */
  --color-primary-light:  #1E1B4B; /* Nền thẻ ngân sách tối (chữ #F9FAFB đạt 15.30:1) */
  --color-success:        #34D399; /* Nền/thanh: an toàn */
  --color-warning:        #FBBF24; /* Nền/thanh: sắp chạm hạn mức */
  --color-danger:         #F87171; /* Nền/thanh: vượt hạn mức */
  /* Màu CHỮ trạng thái – tương phản >= 4.5:1 trên nền thẻ tối #1F2937 và nền trang #111827 */
  --color-success-text:   #34D399; /* Tương phản 7.64:1 trên #1F2937 · 9.23:1 trên #111827 */
  --color-warning-text:   #FBBF24; /* Tương phản 8.79:1 trên #1F2937 · 8.97:1 trên --color-warning-light */
  --color-danger-text:    #F87171; /* Tương phản 5.31:1 trên #1F2937 · 6.41:1 trên #111827 */
  --color-warning-light:  #451A03; /* Nền khung cảnh báo tối */
  --color-scrim:          rgba(0, 0, 0, 0.65); /* Lớp phủ sau hộp thoại, độ mờ 65% */
  /* Màu danh mục – giữ nguyên mã màu tươi sáng trên thẻ tối (#1F2937 đạt >= 3.47:1 theo WCAG 1.4.11 >= 3:1),
     luôn đi kèm nhãn chữ --color-text-primary */
  --color-cat-an-uong:    #F97316;
  --color-cat-di-chuyen:  #0EA5E9;
  --color-cat-nha-tro:    #8B5CF6;
  --color-cat-hoc-tap:    #14B8A6;
  --color-cat-mua-sam:    #EC4899;
  --color-cat-khac:       #94A3B8;
}
```

#### Bảng chữ (Typography – khớp `src/theme/typography.ts`)

| Vai trò chữ | Cỡ | Độ đậm | Chiều cao dòng |
| :--- | :--- | :--- | :--- |
| Số tiền lớn (`hero`) | 36px | 700 | 44px |
| Tiêu đề màn hình (`screenTitle`) | 20px | 600 | 28px |
| Tiêu đề mục (`sectionTitle`) | 16px | 600 | 24px |
| Nội dung (`body`) | 14px | 400 | 20px |
| Nội dung nhấn mạnh (`bodyStrong`) | 14px | 600 | 20px |
| Chú thích (`caption`) | 12px | 400 | 16px |
| Chú thích nhấn mạnh (`captionStrong`) | 12px | 600 | 16px |

Hai token `bodyStrong` và `captionStrong` (Vy & Hưng duyệt 05/12/2026) dùng cho nhãn nút, chip đang chọn và giá trị nhấn mạnh để không phải viết cứng `fontWeight: '600'` trong màn hình hay component.

Font: `'Inter', 'Roboto', sans-serif` (đủ dấu tiếng Việt; trên Android MVP ánh xạ qua `'sans-serif'`). Lề trang 16px · padding thẻ 16px · bo góc thẻ 16px · bo góc nút/ô nhập 12px · bóng `0 1px 3px rgba(0,0,0,0.08)`.

**Định dạng tiền:** `35.000đ`. Khoản chi `−35.000đ` màu `--color-danger-text`; khoản thu `+35.000đ` màu `--color-success-text`.

### 4.2b Bề mặt nâng cao (Gradient, Độ nổi, Nền pha màu – Modern Fintech)

Mở rộng từ mục 4.2 cho các bề mặt nổi, thẻ Hero và nút bấm chính (`src/theme/surfaces.ts`, `src/theme/spacing.ts`, `src/theme/typography.ts`):

1. **Chữ số thẳng cột:** Mọi token chữ số (`hero`, `screenTitle`, `sectionTitle`, `body`, `bodyStrong`, `caption`, `captionStrong`) dùng `fontVariant: ['tabular-nums']` để số tiền không giật ngang khi nhập hay cập nhật.
2. **Bo góc mở rộng (`radius`):** `hero: 22`, `button: 14`, `badge: 12`, `tabBar: 22` (giữ nguyên `control: 12`, `card: 16`, `logo: 28`, `pill: 999`).
3. **Thang độ nổi (`elevation`):**
   - `sm` (thẻ danh sách, chip, phím số, SegmentedControl): `shadowColor: #0F172A`, `height: 2`, `opacity: 0.06`, `radius: 6`, `elevation: 2`.
   - `md` (TabBar, thẻ tổng quan ví/mục tiêu, icon trang chào mừng): `shadowColor: #0F172A`, `height: 6`, `opacity: 0.10`, `radius: 14`, `elevation: 5`.
   - `lg` (Snackbar, logo Splash, hộp nổi): `shadowColor: #0F172A`, `height: 12`, `opacity: 0.16`, `radius: 24`, `elevation: 9`.
   - `glow(color)` (Hero Card, nút `primary`/`danger`, `Fab`): `shadowColor: color`, `height: 8`, `opacity: 0.34`, `radius: 16`, `elevation: 8`.
4. **Dải màu Gradient (`surfaces.ts`) – mọi stop đều đạt WCAG AA >= 4.5:1 với chữ đặt trên nó:**

| Token | Light Mode | Dark Mode | Chữ đặt trên |
| :--- | :--- | :--- | :--- |
| `heroSafe` | `#4F46E5 -> #4338CA -> #6D28D9` | `#3730A3 -> #4F46E5 -> #5B21B6` | `#FFFFFF` (`onHero`) |
| `heroWarning` | `#B45309 -> #C2410C -> #9A3412` | `#92400E -> #B45309 -> #9A3412` | `#FFFFFF` (`onHero`) |
| `heroDanger` | `#DC2626 -> #BE123C -> #9F1239` | `#B91C1C -> #9F1239 -> #881337` | `#FFFFFF` (`onHero`) |
| `primaryBtn` / `fab` | `#4F46E5 -> #4338CA` / `#4F46E5 -> #6D28D9` | `#818CF8 -> #A5B4FC` | `onPrimary` |
| `dangerBtn` | `#DC2626 -> #BE123C` | `#F87171 -> #FB7185` | `onPrimary` |
| `splash` | `#4F46E5 -> #4338CA -> #6D28D9` | `#3730A3 -> #4F46E5 -> #5B21B6` | `onHero` |

5. **Nền pha màu nhẹ (`categoryTints`):** Dùng độ mờ `14%` (Light) / `20%` (Dark) của 6 màu danh mục (`#F97316`, `#0EA5E9`, `#8B5CF6`, `#14B8A6`, `#EC4899`, `#94A3B8`) cùng `primary` và `success` cho huy hiệu icon bo góc `12px` trong `TransactionItem`, `QuickCategoryChip`, báo cáo và quản lý danh mục.

### 4.3 Component

Các component nền tảng và R1 MVP (cặp UI/UX Lê Thị Nhật Vy, Phạm Viết Hưng đã duyệt và đối chiếu code ngày 05/12/2026):

| Component | Mô tả | Dùng ở |
| :--- | :--- | :--- |
| `DailyAllowanceCard` | Nhãn "Hôm nay còn được tiêu" (hoặc "Ngân sách tháng còn lại" ở chế độ `MONTHLY_ONLY` của US26) + số Hero + dòng tóm tắt khoản cố định đang dành sẵn ("Đang dành sẵn `<số tiền>` cho `<n>` khoản cố định", US09b) + thanh % ngân sách tháng. Màu theo trạng thái (bảng dưới). | Home (`US02`, `US03`, `US09b`, `US21`, `US26`) |
| `QuickCategoryChip` | Lưới 3 x 2 (mở rộng danh mục tự tạo 2 cấp và danh mục thu ở US23): Ăn uống · Di chuyển · Nhà trọ & Điện nước · Học tập & Tài liệu · Mua sắm & Sinh hoạt · Khác. | AddExpense, Edit (`US01`, `US07`, `US23`) |
| `TransactionItem` | Icon danh mục · ghi chú + giờ · số tiền. **Bấm** để mở `EditTransactionSheet` (US06) – khớp `HomeScreen.md` mục 3 (đổi từ "bấm giữ" ngày 26/11/2026). | Home, History, chi tiết danh mục |
| `NumericKeypad` | Phím 0–9, `000`, xoá lùi (nhấn giữ xoá lùi để về 0); mỗi phím cao >= 48px. | AddExpense, Budget, các sheet nhập tiền |
| `ProgressBar` | Thanh % ngân sách tháng hoặc hạn mức danh mục đã dùng. | Home, Budget, CategoryBudget, Goal |
| `EmptyState` | 1 câu hướng dẫn + 1 nút hành động (tuỳ chọn). | Mọi màn hình |
| `Snackbar` | Thông báo ngắn ở đáy màn hình, tự ẩn sau **8 giây**; tối đa 1 nút hành động (ví dụ "Hoàn tác"). Không che nút chính. *(Thêm 20/11 – Vy & Hưng đã duyệt 05/12/2026)* | Sau khi lưu, xoá, gộp danh mục |
| `ConfirmDialog` | Hộp xác nhận **chỉ** cho thao tác không hoàn tác được hoặc có hệ quả cần cảnh báo. Nút ghi đúng hành động ("Xoá khoản này" / "Giữ lại"), không dùng "Có/Không"; không chọn sẵn nút xoá. *(Thêm 20/11 – Vy & Hưng đã duyệt 05/12/2026)* | Xoá giao dịch, định kỳ, mục tiêu, nhóm chia tiền |
| `DonutChart` | Biểu đồ tròn rỗng giữa; mỗi danh mục một màu `--color-cat-*`; tổng chi ở tâm (cỡ tiêu đề mục); luôn đi kèm danh sách tên + % + số tiền bên dưới. *(Thêm 20/11 – Vy & Hưng đã duyệt 05/12/2026)* | Report (`US04`, `US25`) |
| `DateNavigator` | Hàng `‹  Thứ Năm, 19/11  ›`: mũi tên lùi/tiến 1 ngày, bấm vào chữ để mở lịch chọn ngày; không tiến quá hôm nay. *(Thêm 20/11 – Vy & Hưng đã duyệt 05/12/2026)* | History (`US08`) |
| `ToggleRow` | Một hàng cài đặt: nhãn + dòng mô tả + công tắc; bấm cả hàng là bật/tắt; cao >= 56px. *(Thêm 20/11 – Vy & Hưng đã duyệt 05/12/2026)* | Settings, Budget, các form/sheet |
| `Button` | Biến thể: `primary` (nền `--color-primary`, chữ `--color-on-primary`, cao >= 48px, rộng 100%) · `secondary` · `text` · `danger` · `dangerText`; trạng thái default / pressed / disabled. *(Thêm 21/11 – Vy & Hưng đã duyệt 05/12/2026)* | Mọi màn hình |
| `TopBar` | `title` · `back-title` · `sheet` (tiêu đề + nút X); vùng bấm nút 48 x 48. *(Thêm 21/11 – Vy & Hưng đã duyệt 05/12/2026)* | Mọi màn hình |
| `TabBar` + `Fab` | 3 tab Trang chủ (`home`) · Ngân sách (`wallet`) · Báo cáo (`report`) kèm icon 24 x 24; nút nổi "+ Ghi khoản chi". *(Thêm 21/11, bổ sung icon tab 05/12/2026)* | Home, Budget, Report |
| `SegmentedControl` | Thanh chọn phân đoạn (Chi/Thu, Tuần này/Tháng này, Chia đều/Số cụ thể/Phần trăm…). *(Thêm 21/11 – Vy & Hưng đã duyệt 05/12/2026)* | AddExpense, Report, SharedExpenseSheet |
| `AmountInput` | Ô số tiền cỡ Hero; `expense` / `income`; `empty` / `filled` / `error`. *(Thêm 21/11 – Vy & Hưng đã duyệt 05/12/2026)* | AddExpense, Budget, Edit, các sheet nhập tiền |
| `NoteInput` | Ô ghi chú một dòng; bộ đếm "x/100" hiện từ 80 ký tự. *(Thêm 21/11 – Vy & Hưng đã duyệt 05/12/2026)* | AddExpense, Edit, ContributeSheet, SharedExpenseSheet |
| `BottomSheet` | Khung nền màn nhập, sửa; chạm lớp phủ hoặc đóng để thoát. *(Thêm 21/11 – Vy & Hưng đã duyệt 05/12/2026)* | AddExpense, Edit |
| `Icon` | Bộ **20 icon** nét 2px trên lưới 24 x 24 (dựng bằng `View` trong `src/components/Icon.tsx`, không emoji): 6 danh mục (`an_uong`, `di_chuyen`, `nha_tro`, `hoc_tap`, `mua_sam`, `khac`) + `wallet`, `home`, `report`, `close`, `plus`, `backspace`, `back`, `settings`, `chevronLeft`, `chevronRight`, `bolt`, `target`, `lock`, `warning`. *(Thêm 21/11, bổ sung `home`/`report` ngày 05/12/2026)* | Mọi màn hình |

Component mở rộng R1/R2/R3 từ bộ 161 khung Figma và các User Story R2 đã triển khai trong `src/components/` (cặp UI/UX Lê Thị Nhật Vy, Phạm Viết Hưng đã duyệt ngày 05/12/2026). Danh sách khung dùng chúng: `docs/design/screen-inventory.md`.

| Component | Mô tả | Dùng ở | Lớp |
| :--- | :--- | :--- | :-: |
| `TextField` | Nhãn + ô nhập + dòng gợi ý; trạng thái default / focus (viền `--color-primary`) / error (viền và chữ gợi ý `--color-danger-text`). Ô cao >= 48px | Mọi form | R1 |
| `ListRow` | Một hàng danh sách: nhãn + chevron phải; cả hàng là vùng bấm, cao >= 48px | Settings, Budget, danh sách chọn | R1 |
| `ProgressDots` | Chấm chỉ bước onboarding; chấm hiện tại màu `--color-primary` | Onboarding (`US03`) | R1 |
| `CalendarSheet` | Sheet lịch tháng để chọn ngày; mỗi ô ngày >= 48 x 48 px, khoá ngày ngoài phạm vi cho phép | History (`US08`), ghi chi ngày khác (`US22a`), hạn mục tiêu/vay nợ | R1 |
| `NotificationCard` | Mô phỏng thông báo hệ điều hành: tên app + tiêu đề + nội dung (trên Figma) | Nhắc ghi chép 21:00 (`US05`) | R1 |
| `Badge` | Nhãn nhỏ góc trên phải khung: "Sau MVP", "R3 · Sau MVP" – chỉ dùng trên Figma để phân lớp, **không** đưa vào app | Khung R2, R3 | — |
| `WalletIcon`, `WalletCard`, `WalletTypeChip` | Icon, thẻ số dư và chip chọn loại ví (tiền mặt, ngân hàng, ví điện tử); chip cao theo nội dung, chữ xuống dòng (chờ triển khai ở `US13a`/`US13b`) | `WalletListScreen` (`US13a`, `US13b`) | R2 |
| `RecurringItem` | Khoản định kỳ: tên + chu kỳ + ngày tới hạn + số tiền; tên và dòng phụ cắt "…" sau 1 dòng | `RecurringListScreen` (`US09a`) | R2 |
| `ConfirmRecurringSheet` | Sheet liệt kê các kỳ định kỳ đến hạn/quá hạn (`PENDING`, BR-55) với nút "Xác nhận ghi" / "Bỏ qua kỳ này" và cho sửa số tiền trước khi ghi; xuất kèm thẻ nhắc `PendingRecurringCard` ("Có `<n>` khoản định kỳ cần xác nhận") | `HomeScreen`, `RecurringListScreen` (`US09a`) | R2 |
| `CategoryBudgetRow` | Danh mục + thanh % hạn mức danh mục + số còn lại; màu theo trạng thái như `DailyAllowanceCard` | `CategoryBudgetScreen` (`US14`) | R2 |
| `CategoryBudgetSheet` | Sheet đặt, sửa hoặc bỏ hạn mức tháng của một danh mục chi cấp 1, kèm ngưỡng cảnh báo % và công tắc chuyển phần dư sang tháng sau | `CategoryBudgetScreen` (`US14`) | R2 |
| `CategoryHideDialog` | Hộp thoại báo danh mục đã có giao dịch không thể xoá (BR-41) và đề nghị ẩn khỏi màn nhập (dựng trên `ConfirmDialog`) | `CategoryManageScreen` (`US23`) | R2 |
| `CategoryMergeDialog` | Hộp thoại chọn danh mục đích cùng loại để gộp giao dịch và hạn mức (BR-42, EC-22), cho phép hoàn tác trong 24 giờ | `CategoryManageScreen` (`US23`) | R2 |
| `AmountSplitRow` | Một dòng nhập phần tiền khi chia khoản chi ra nhiều danh mục hoặc nhiều người (trên Figma; trong code tích hợp trong `SplitCategoriesSheet` và `SharedExpenseSheet`) | Ghi chi nâng cao, chia tiền (`US22b`, `US15`) | R2 |
| `SplitCategoriesSheet` | Sheet chia một khoản chi vào 2–6 danh mục (tổng các phần khớp khoản cha theo BR-14); xuất kèm `OptionChip` (chip mở chọn ngày, chia danh mục, gắn nhãn) và `SplitSummary` (thẻ tóm tắt "Đã chia k danh mục") | `AddExpenseScreen`, `EditTransactionSheet` (`US22b`, `US23`) | R2 |
| `FrequencyPicker` | Chọn chu kỳ: hằng ngày / hằng tuần / hằng tháng | `RecurringFormScreen` (`US09a`) | R2 |
| `StatusChip` | Chip trạng thái chữ + nền nhạt (đang chạy, đạt, quá hạn, đã trả…); không dùng màu làm tín hiệu duy nhất | Mục tiêu (`US11`), vay nợ (`US12`) | R2 |
| `MemberAvatar` | Vòng tròn chữ cái đầu tên; xếp chồng tối đa 2, lệch −12px | Chia tiền nhóm (`US15`), sổ chung (`US17c`) | R2, R3 |
| `GoalCard` | Tên mục tiêu + thanh tiến độ + số đã góp / mục tiêu + hạn | `GoalListScreen` (`US11`) | R2 |
| `ContributeSheet` | Sheet góp thêm vào hoặc rút tiền từ mục tiêu tiết kiệm (trần 999.999.999đ, chặn rút vượt số đã góp theo BR-60) | `GoalDetailScreen` (`US11`) | R2 |
| `DebtCard` | Người + "Mình nợ" / "Nợ mình" + số còn lại + hạn; không làm đổi hạn mức ngày (BR-72, BR-73) | `DebtListScreen` (`US12`) | R2 |
| `DebtPaymentSheet` | Sheet ghi nhận trả một phần hoặc trả hết khoản vay mượn, chặn nhập vượt số còn nợ (BR-71) | `DebtDetailScreen` (`US12`) | R2 |
| `DebtForgiveDialog` | Hộp xác nhận xoá phần nợ còn lại (BR-75); chiều "Nợ mình" (`OWED_TO_ME`) có công tắc ghi phần còn lại vào khoản chi danh mục Khác | `DebtDetailScreen` (`US12`) | R2 |
| `BalanceRow` | Số dư giữa 2 người trong nhóm, kèm nút "Thanh toán" cao 48px | `SplitGroupDetailScreen`, `SettleUpScreen` (`US15`) | R2 |
| `SharedExpenseSheet` | Sheet ghi khoản chi chung nhóm phòng trọ theo 3 cách chia (chia đều, số cụ thể, phần trăm) và tuỳ chọn ghi phần của mình vào chi tiêu cá nhân | `SplitGroupDetailScreen` (`US15`) | R2 |
| `SettlementSheet` | Sheet xác nhận hoặc chỉnh số tiền thanh toán một phần/toàn bộ theo gợi ý bù trừ rồi ghi `Settlement` | `SettleUpScreen`, `SplitGroupDetailScreen` (`US15`) | R2 |
| `TagChip` | Nhãn tự đặt dạng `#tên`, bấm để chọn hoặc lọc | `HistoryScreen`, `TagPickerSheet` (`US24`) | R2 |
| `TagPickerSheet` | Sheet tìm kiếm, tạo mới và gắn tối đa 5 nhãn `#tên` cho một giao dịch | `AddExpenseScreen`, `EditTransactionSheet`, `HistoryScreen` (`US24`) | R2 |
| `StreakCard` | Số ngày ghi chép liên tiếp, tính tới hôm qua nếu hôm nay chưa ghi (BR-125) | `HomeScreen` (`US16`) | R2 |
| `AdminNavItem` | Mục điều hướng trang quản trị: icon 20px + nhãn, cao 44px; `state=default` / `active` (nền `--color-primary-light`, chữ và nét icon `--color-primary`); icon đổi bằng `AdminIcon/*` | Trang quản trị web (`US18a–d`) | R3 |
| `AdminSidebar` | Thanh bên rộng 256px: logo, 9 `AdminNavItem` (Tổng quan, Người dùng, Góp ý, Thông báo, Danh mục hệ thống, Cấu hình app, Yêu cầu dữ liệu, Nhật ký kiểm toán, Phân quyền), ô quản trị viên đang đăng nhập ở đáy | Trang quản trị web (`US18a–d`) | R3 |
| `AdminTopBar` | Thanh trên cao 72px: tiêu đề + đường dẫn; nhãn "R3 · Sau MVP", nút tìm kiếm và thông báo 48 x 48 | Trang quản trị web (`US18a–d`) | R3 |
| `MetricCard` | Thẻ chỉ số gộp: nhãn + số + dòng ghi chú. Chỉ hiện chỉ số của nhóm >= 10 thiết bị (BR-115, BR-130); số trên Figma là minh hoạ | Bảng điều khiển quản trị (`US18b`) | R3 |

Bảng dữ liệu trang quản trị (`DataTable`) hiện dựng bằng auto layout trong từng khung, chưa tách component: hàng cao 52px, cột cố định, chữ cắt "…" sau 1 dòng, cột trạng thái dùng chip chữ + nền nhạt. Tách thành component khi PO nâng US18.

Trạng thái màu của `DailyAllowanceCard` (điều kiện tính ở `budget-logic` mục 4.2):

| Trạng thái | Mã | Màu số Hero | Dòng phụ |
| :--- | :--- | :--- | :--- |
| An toàn | `SAFE` | `--color-success-text` | — |
| Sắp chạm | `WARNING` | `--color-warning-text` | "Sắp chạm hạn mức hôm nay" |
| Vượt | `OVER` | `--color-danger-text` | "Đã vượt 15.000đ" |
| Hết ngân sách tháng | `OUT_OF_BUDGET` | `--color-danger-text` | "Đã dùng hết ngân sách tháng" (hoặc "Đã vượt ngân sách tháng `<số tiền>`" khi vượt quỹ tháng theo Q17, US21) |
| Chưa đặt ngân sách | `NO_BUDGET` | — | Lời mời + gợi ý ngân sách tháng trước (nếu có, US21) + nút "Đặt ngân sách tháng" |

### 4.4 Thiết kế trên Figma (làm trước khi viết đặc tả)

0. **Lập danh mục màn hình** `docs/design/screen-inventory.md` từ `templates/screen-inventory.md`: đi qua `data-analysis.md` (thực thể, BR, EC, mã lỗi) và Backlog, mỗi thứ cần ít nhất một khung; ghi User Story của từng nhóm màn. Kế hoạch dựng file Figma ghi ở `docs/design/figma-plan.md` (mẫu `templates/figma-plan.md`).
1. **Cấu trúc file Figma** (một file cho cả nhóm):

   | Trang Figma | Nội dung |
   | :--- | :--- |
   | `00 Cover` | Tên dự án, link repo, bảng trạng thái các màn hình |
   | `01 Tokens` | Figma Variables, Text styles – **giá trị chép đúng mục 4.2** |
   | `02 Components` | Component ở mục 4.3, đặt đúng tên, đủ biến thể |
   | `03 Screens` | Mỗi màn hình một Section, mỗi trạng thái một frame, khung 360 x 800 |
   | `04 Prototype` | Luồng bấm thử để test với sinh viên và demo |
   | `_Archive` | Bản demo, bản cũ – không sửa, không xoá |

   Chi tiết (Variables, danh sách frame, lịch): `docs/design/figma-plan.md`.

2. **Đặt tên frame tiếng Anh**, trùng tên đặc tả: `HomeScreen / SAFE`, `HomeScreen / NO_BUDGET`, `AddExpenseScreen / Error`.
3. **Chỉ dùng Variables và component của file**, không tô màu tay, không gõ cỡ chữ tay.
4. **Thứ tự làm một màn hình:** màn đã có đặc tả -> vẽ frame theo đặc tả; màn mới -> vẽ frame rồi viết đặc tả. Sau đó ghi link frame ở dòng "Figma" của đặc tả -> cặp UI/UX duyệt cả hai -> đặt trạng thái `Xong` -> PA viết PRD.
5. **Khi AI có kết nối Figma:** AI được đọc frame để viết nháp đặc tả, đối chiếu đặc tả với Figma, hoặc so code với Figma. **AI không sửa file Figma** nếu người dùng không yêu cầu rõ.
6. **Không có kết nối Figma:** chụp frame (PNG) dán vào Pull Request để review.

### 4.4a Viết đặc tả màn hình

1. Mỗi màn hình một file `docs/design/screens/<ScreenName>.md` từ mẫu `templates/screen-spec.md`.
2. Liệt kê bố cục từ trên xuống, chỉ dùng component ở mục 4.3. Cần component mới -> thêm vào mục 4.3 trước.
3. Ghi đủ các trạng thái: có dữ liệu · trống · lỗi · (nếu có) theo `SAFE/WARNING/...`.
4. Số liệu trong đặc tả là dữ liệu minh hoạ, ghi rõ điều này.
5. Đặt trạng thái `Xong` khi cặp UI/UX đồng ý -> PA dùng file này để viết PRD.

### 4.5 Làm prototype

Chọn một trong hai, ghi link vào đặc tả màn hình:

- **Prototype Figma** (trang `04 Prototype`) – mặc định khi test bố cục, luồng bấm.
- **Prototype HTML** – khi cần chạy được không cần tài khoản Figma hoặc cần tính số thật. Yêu cầu:

1. Một file HTML tĩnh `docs/design/prototype/<english-name>.html`, nhúng sẵn token ở mục 4.2, chạy được khi mở trực tiếp trên điện thoại.
2. Rộng 360px không vỡ, không cần mạng (không tải font/thư viện ngoài; thiếu Inter thì dùng Roboto/sans-serif của máy).
3. Ghi đường dẫn prototype vào đặc tả màn hình. Kết quả test với SV ghi bằng skill `user-research`.

### 4.6 Giữ Figma, token và đặc tả khớp nhau

| Thay đổi | Phải sửa cùng lúc |
| :--- | :--- |
| Giá trị token | Skill này mục 4.2 (Pull Request) **và** Variables trên Figma – cùng ngày |
| Component mới | Skill này mục 4.3 **và** trang `02 Components` |
| Bố cục, trạng thái một màn hình | Frame trên Figma **và** đặc tả `.md` (mục 1, 2) |
| Chữ hiển thị | Đặc tả `.md` mục 4 **và** chữ trên frame |

Khi đối chiếu cả file Figma với đặc tả (AI đọc Figma hoặc người review), ghi kết quả vào `docs/design/figma-gap-report.md` theo `templates/figma-gap-report.md`: mỗi chỗ lệch có đề xuất và người chốt, không tự chọn bên.

Đặc tả ghi ngày đối chiếu Figma gần nhất ở dòng "Figma". Code luôn lấy chữ từ đặc tả, lấy token từ `src/theme/` (chép từ mục 4.2), lấy bố cục từ frame Figma.

## 5. Đầu ra

| File | Mẫu | Duyệt |
| :--- | :--- | :--- |
| `docs/design/screen-inventory.md` (danh mục màn hình, phân công) | `templates/screen-inventory.md` | PO + cặp UI/UX |
| `docs/design/figma-plan.md` (kế hoạch dựng Figma) | `templates/figma-plan.md` | Cặp UI/UX |
| `docs/design/screens/<ScreenName>.md` | `templates/screen-spec.md` | Cặp UI/UX + 1 người cặp giao diện |
| Frame Figma `<ScreenName> / <Trạng thái>` (link trong đặc tả) | — | Cặp UI/UX |
| Prototype Figma hoặc `docs/design/prototype/<english-name>.html` | — | Cặp UI/UX |
| `docs/design/figma-gap-report.md` (đối chiếu Figma <-> đặc tả) | `templates/figma-gap-report.md` | Cặp UI/UX, PO cho câu cần chốt |
| Nhận xét review giao diện trong Pull Request | `templates/ui-review.md` | — |

## 6. Khi viết plan

**Ràng buộc (chép vào Global Constraints):**
- Chỉ dùng token trong `src/theme/` (chép từ `design-system` mục 4.2); không viết cứng mã màu, `px` cỡ chữ, font, `fontWeight` trong `src/screens/` và `src/components/`.
- Chỉ dùng component ở `design-system` mục 4.3; component mới phải được thêm vào skill trước.
- Mọi vùng bấm >= 48 x 48 px; màn hình rộng 360px không vỡ, không cuộn ngang.
- Tiền hiển thị qua hàm `formatMoney` dạng `35.000đ`; chi `−`, thu `+`.
- Mọi chữ trên giao diện bằng tiếng Việt có dấu, không emoji.
- Mỗi màn hình có trạng thái trống (`EmptyState`) và trạng thái lỗi.
- Bố cục theo frame Figma ghi trong đặc tả; chữ hiển thị theo đặc tả `.md` mục 4. Hai bên lệch -> dừng, hỏi cặp UI/UX.

**Task bắt buộc:**
- Task cuối của plan giao diện: soát theo `templates/ui-review.md`, chụp ảnh trên điện thoại thật gắn vào Pull Request.

**Lệnh kiểm tra:**
- `grep -rnE "#[0-9A-Fa-f]{6}" src/screens src/components` -> không có kết quả

## 7. Quy tắc bắt buộc

1. Chỉ dùng token ở mục 4.2; không tự thêm màu, font, gradient, hiệu ứng.
2. Không thêm màn hình, tab, tính năng nếu không có User Story.
3. Không đặt biểu đồ trên `HomeScreen`.
4. Gợi ý từ `ui-ux-pro-max` không được dùng thẳng vào code khi chưa sửa skill này.
5. Mọi chữ trên giao diện bằng tiếng Việt có dấu; mọi vùng bấm >= 48 x 48 px.
6. Trên Figma chỉ dùng Variables và component của file; không tô màu, gõ cỡ chữ tay.
7. AI chỉ đọc file Figma; không sửa Figma khi người dùng chưa yêu cầu rõ.

## 8. Checklist tự kiểm

- [ ] Đặc tả màn hình đủ các trạng thái (có dữ liệu, trống, lỗi), mỗi trạng thái có frame Figma
- [ ] Mỗi mã lỗi `ERR_…` và trường hợp biên `EC-xx` R1 của `data-analysis.md` có trạng thái màn hình trong `screen-inventory.md`
- [ ] Dòng đầu file có `**Skill:** design-system (mục …)`
- [ ] Đặc tả và frame Figma khớp nhau; Variables Figma khớp mục 4.2
- [ ] Màu (cả sáng và tối), cỡ chữ, độ đậm, bo góc đúng token
- [ ] Ghi một khoản chi <= 3 thao tác, < 5 giây
- [ ] Chạy trên điện thoại thật, rộng 360px không vỡ
- [ ] Số tiền đúng định dạng `35.000đ`
